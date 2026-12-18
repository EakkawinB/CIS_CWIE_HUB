import { expect, test, type Page } from '@playwright/test'
import { reply, signedInAs, stubApi } from './helpers'

const POLICY = { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 60 }
const EMAIL = 's0000000000000@email.kmutnb.ac.th'

async function signInWithCode(page: Page) {
  await page.getByLabel('อีเมล').fill(EMAIL)
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const dialog = page.getByTestId('otp-dialog')
  await expect(dialog.locator('input')).toHaveCount(6)
  await dialog.locator('input').first().click()
  await page.keyboard.type('123456')
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()
}

test.describe('sign-in page', () => {
  test('keeps the e-mail form for mentors when university OTP is off', async ({ page }) => {
    await stubApi(page, { '/public/otp-policy': { ...POLICY, internal_otp_enabled: false } })
    await page.goto('/login')

    await expect(page.getByText('สำหรับพี่เลี้ยงเท่านั้น')).toBeVisible()
    await expect(page.getByLabel('อีเมล')).toBeVisible()
    await expect(page.getByText('นักศึกษาและบุคลากรเข้าด้วย ICIT SSO')).toBeVisible()
  })

  test('sends a student to SSO on the register side when university OTP is off', async ({ page }) => {
    await stubApi(page, { '/public/otp-policy': { ...POLICY, internal_otp_enabled: false } })
    await page.goto('/login?mode=register')

    await expect(page.getByText('ระบบปิดรหัส OTP ชั่วคราว')).toBeVisible()
    await expect(page.getByRole('button', { name: 'เข้าสู่ระบบด้วย ICIT Account (SSO)' })).toBeVisible()
    await expect(page.getByLabel('อีเมล')).toHaveCount(0)
  })

  test('shows the usual text when OTP is on, and when the policy cannot be read', async ({ page }) => {
    await stubApi(page, { '/public/otp-policy': reply({ detail: 'down' }, 500) })
    await page.goto('/login')

    await expect(page.getByText('หรือ', { exact: true })).toBeVisible()
    await expect(page.getByText('สำหรับพี่เลี้ยงเท่านั้น')).toHaveCount(0)
  })

  test('shows the developer panel only when the backend offers it', async ({ page }) => {
    await stubApi(page, {
      '/public/otp-policy': POLICY,
      '/auth/dev/users': { users: [{ email: 'a@email.kmutnb.ac.th', roles: ['advisor', 'staff'] }, { email: 's@email.kmutnb.ac.th', roles: ['student'] }] },
      '/auth/dev/login': { success: true, role: 'staff', active_role: 'staff', roles: ['advisor', 'staff'], profile_id: '1' },
    })
    await page.goto('/login')

    const panel = page.getByRole('region', { name: /เข้าสู่ระบบแบบพัฒนา/ })
    await expect(panel).toBeVisible()
    await panel.getByLabel('บทบาท').selectOption('staff')
    const request = page.waitForRequest((candidate) => candidate.url().endsWith('/auth/dev/login'))
    await panel.getByRole('button', { name: 'เข้าสู่ระบบ' }).click()

    expect((await request).postDataJSON()).toEqual({ email: 'a@email.kmutnb.ac.th', role: 'staff' })
  })

  test('has no developer panel on a normal server', async ({ page }) => {
    await stubApi(page, { '/public/otp-policy': POLICY, '/auth/dev/users': reply({ detail: 'Not Found' }, 404) })
    await page.goto('/login')

    await expect(page.getByLabel('อีเมล')).toBeVisible()
    await expect(page.getByRole('region', { name: /เข้าสู่ระบบแบบพัฒนา/ })).toHaveCount(0)
  })

  const answers = {
    '/public/otp-policy': POLICY,
    '/auth/request-otp': { message: 'sent' },
    '/auth/verify-otp': { role: 'student', active_role: 'student', profile_id: '1' },
    '/me/profile': { email: EMAIL, phone: null, roles: ['student'], active_role: 'student' },
  }

  test('returns to the page that was asked for', async ({ page }) => {
    signedInAs(page, 'student')
    await stubApi(page, answers)
    await page.goto('/login?redirect=/profile')
    await signInWithCode(page)

    await page.waitForURL('**/profile')
  })

  // Night's rule (2026-12-16): one leading slash only; `//`, a backslash and a full URL go to the role's home.
  for (const target of ['//evil.example/x', '/\\evil.example', '/x\\y', 'https://evil.example/x', 'javascript:alert(1)', 'profile']) {
    test(`ignores the address ${target}`, async ({ page }) => {
      signedInAs(page, 'student')
      await stubApi(page, answers)
      await page.goto(`/login?redirect=${encodeURIComponent(target)}`)
      await signInWithCode(page)

      await page.waitForURL('**/student**')
      expect(page.url()).not.toContain('evil')
    })
  }
})

test.describe('refused page', () => {
  test('offers the other role that may open it', async ({ page }) => {
    signedInAs(page, 'admin', ['admin', 'staff'])
    await stubApi(page, { '/auth/switch-role': { success: true, switched: true, active_role: 'staff', roles: ['admin', 'staff'] } })
    await page.goto('/unauthorized?from=%2Fstaff')

    const request = page.waitForRequest((candidate) => candidate.url().endsWith('/auth/switch-role'))
    await page.getByRole('button', { name: 'สลับเป็น เจ้าหน้าที่ภาควิชา' }).click()
    expect((await request).postDataJSON()).toEqual({ role: 'staff' })
  })

  test('offers nothing when no other role may open it', async ({ page }) => {
    signedInAs(page, 'admin', ['admin', 'staff'])
    await stubApi(page)
    await page.goto('/unauthorized?from=%2Fstudent')

    await expect(page.getByRole('heading', { name: 'ไม่มีสิทธิ์เข้าถึง' })).toBeVisible()
    await expect(page.getByRole('button', { name: /สลับเป็น/ })).toHaveCount(0)
  })
})

test.describe('profile', () => {
  const PROFILE = { email: EMAIL, phone: '081 234 5678', roles: ['student'], active_role: 'student' }

  test('shows the saved number and saves a new one', async ({ page }) => {
    signedInAs(page, 'student')
    await stubApi(page, { '/me/profile': PROFILE })
    await page.goto('/profile')

    const field = page.getByLabel('เบอร์โทร (ไม่บังคับ)')
    await expect(field).toHaveValue('081 234 5678')
    await expect(page.getByText('เห็นได้เฉพาะอาจารย์ที่ปรึกษา พี่เลี้ยง และเจ้าหน้าที่ภาควิชา')).toBeVisible()

    await field.fill('089 999 9999')
    const patch = page.waitForRequest((request) => request.method() === 'PATCH')
    await page.getByRole('button', { name: 'บันทึก', exact: true }).click()
    expect((await patch).postDataJSON()).toEqual({ phone: '089 999 9999' })
  })

  test('refuses a number that is not 8 to 15 digits before sending it', async ({ page }) => {
    signedInAs(page, 'student')
    await stubApi(page, { '/me/profile': PROFILE })
    const patches: string[] = []
    page.on('request', (request) => request.method() === 'PATCH' && patches.push(request.url()))
    await page.goto('/profile')

    await page.getByLabel('เบอร์โทร (ไม่บังคับ)').fill('12345')
    await page.getByRole('button', { name: 'บันทึก', exact: true }).click()

    await expect(page.getByText('เบอร์โทรต้องเป็นตัวเลข 8–15 หลัก')).toBeVisible()
    expect(patches).toEqual([])
  })

  test('sends a signed-out visitor to sign in', async ({ page }) => {
    await stubApi(page)
    await page.goto('/profile')

    await page.waitForURL('**/login**')
  })
})
