import { expect, test } from '@playwright/test'
import { corsFor, reply, signedInAs, stubApi } from './helpers'

const SETTINGS = { maintenance_mode: false, otp_ttl_seconds: 300, max_upload_size_mb: 10, updated_by: null, updated_at: null }
const OVERVIEW = { total_students: 0, total_advisors: 0, total_companies: 0, completion_rate: 0 }

test('shows no role picker for an account with one role', async ({ page }) => {
  signedInAs(page, 'admin')
  await stubApi(page, { '/statistics/overview': OVERVIEW, '/admin/settings': SETTINGS, '/system/status': { maintenance_mode: false } })
  await page.goto('/dashboard')

  await expect(page.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible()
  await expect(page.getByLabel('สลับบทบาท')).toHaveCount(0)
})

test('switches role through the server, with the CSRF header', async ({ page, context }) => {
  await context.addCookies([{ name: 'cwie_csrf', value: 'csrf-value', url: 'http://localhost:8000' }])
  signedInAs(page, 'admin', ['admin', 'staff'])
  await stubApi(page, {
    '/statistics/overview': OVERVIEW,
    '/system/status': { maintenance_mode: false },
    '/auth/switch-role': { success: true, switched: true, active_role: 'staff', roles: ['admin', 'staff'] },
  })
  await page.goto('/dashboard')

  const picker = page.getByLabel('สลับบทบาท')
  await expect(picker.locator('option')).toHaveText(['ผู้ดูแลระบบ', 'เจ้าหน้าที่ภาควิชา'])
  const request = page.waitForRequest((candidate) => candidate.url().endsWith('/auth/switch-role'))
  await picker.selectOption('staff')

  const sent = await request
  expect(sent.method()).toBe('POST')
  expect(sent.postDataJSON()).toEqual({ role: 'staff' })
  expect(sent.headers()['x-csrf-token']).toBe('csrf-value')
  expect(sent.headers()['authorization']).toBeUndefined()
})

test('a 401 while signed in opens the session-expired popup, and sign-in-again goes to login', async ({ page }) => {
  signedInAs(page, 'admin')
  await stubApi(page, {
    '/statistics/overview': OVERVIEW,
    '/system/status': { maintenance_mode: false },
    '/admin/settings': reply({ detail: 'Invalid or expired token' }, 401),
  })
  await page.goto('/dashboard?tab=system-config')

  const popup = page.getByRole('dialog')
  await expect(popup).toContainText('เซสชันหมดอายุ')
  await expect(popup).toContainText('งานร่างยังอยู่')
  await page.keyboard.press('Escape')
  await expect(popup).toBeVisible()

  await popup.getByRole('button', { name: 'เข้าสู่ระบบอีกครั้ง' }).click()
  await page.waitForURL('**/login?redirect=**')
})

test('a 401 on the sign-in check itself is not an expiry', async ({ page }) => {
  await stubApi(page, { '/public/otp-policy': { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 60 } })
  await page.goto('/login')

  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the SSO button asks the API with cookies, so the sign-in stays tied to this browser', async ({ page }) => {
  await stubApi(page, { '/auth/sso/authorize': { enabled: true, authorization_url: 'http://localhost:3100/?sso-started' } })
  await page.context().addCookies([{ name: 'probe', value: '1', domain: 'localhost', path: '/' }])
  await page.goto('/login')
  const asked = page.waitForRequest(/\/auth\/sso\/authorize/)
  await page.getByRole('button', { name: /ICIT Account/ }).click()
  expect((await (await asked).allHeaders()).cookie).toContain('probe=1')
})

// R3 / R23 item 23: no home page before the registration is approved.
for (const status of ['not_registered', 'rejected', 'pending', null]) {
  test(`a ${status ?? 'no-roster'} student is sent to the registration side`, async ({ page }) => {
    await stubApi(page, {
      '/auth/me': {
        user: { email: 's@email.kmutnb.ac.th', role: 'student', active_role: 'student', roles: ['student'], profile_id: '1', eligibility_status: status },
      },
    })
    await page.goto('/student')
    await page.waitForURL('**/login?mode=register')
  })
}

test('a waiting student who signs in sees only that the request is waiting', async ({ page }) => {
  await stubApi(page, {
    '/auth/request-otp': { success: true, requests_remaining: 2, request_warning: false },
  })
  await page.route('**:8000/auth/verify-otp', (route) =>
    route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 204 : 403,
      headers: corsFor(route),
      json: { detail: { code: 'registration_pending', message: 'คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ' } },
    })
  )
  await page.goto('/login')
  await page.getByRole('textbox').first().fill('s@email.kmutnb.ac.th')
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const popup = page.getByTestId('otp-dialog')
  await popup.getByRole('textbox').first().pressSequentially('123456')
  await popup.getByRole('button', { name: /ยืนยัน/ }).click()
  await expect(popup.getByRole('heading', { name: 'คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ' })).toBeVisible()
  await expect(popup.getByRole('textbox')).toHaveCount(0)
  await expect(popup.getByRole('button', { name: /ยืนยัน/ })).toHaveCount(0)
  await expect(page).toHaveURL(/\/login/)
})

test('a student who has not registered is told to register first', async ({ page }) => {
  await stubApi(page, {
    '/auth/request-otp': { success: true, requests_remaining: 2, request_warning: false },
  })
  await page.route('**:8000/auth/verify-otp', (route) =>
    route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 204 : 403,
      headers: corsFor(route),
      json: { detail: { code: 'registration_required', message: 'x' } },
    })
  )
  await page.goto('/login')
  await page.getByRole('textbox').first().fill('s@email.kmutnb.ac.th')
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const popup = page.getByTestId('otp-dialog')
  await popup.getByRole('textbox').first().pressSequentially('123456')
  await popup.getByRole('button', { name: /ยืนยัน/ }).click()
  await expect(popup.getByRole('heading', { name: 'ต้องลงทะเบียนและได้รับอนุมัติก่อนจึงจะเข้าสู่ระบบได้' })).toBeVisible()
  await expect(popup.getByRole('textbox')).toHaveCount(0)
  await expect(page).toHaveURL(/\/login/)
})

test('the SSO return says the same to a waiting student', async ({ page }) => {
  await stubApi(page)
  await page.goto('/login/sso#error=registration_pending')
  await expect(page.getByText('คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ')).toBeVisible()
})
