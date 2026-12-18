// Where an account lands after the e-mail code on the sign-in side (R3, R23 items 23 and 25):
// an approved account goes to its role's home page, a student who is not approved
// goes to the registration side, and neither is bounced the other way.
import { expect, test, type Page } from '@playwright/test'
import { corsFor, stubApi } from './helpers'

const EMAIL = 's6704062611234@email.kmutnb.ac.th'
const POLICY = { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 30 }
const FORM = {
  eligibility_status: 'not_registered',
  student_code: '6704062611234',
  first_name: 'ภูมิ',
  last_name: 'ใจดี',
  first_name_en: 'Phum',
  last_name_en: 'Jaidee',
  window: { is_open: true, opens_at: '2026-12-01T00:00:00+07:00', closes_at: '2027-01-15T23:59:00+07:00' },
  rules: { min_gpax: 2.25, min_earned_credits: 78, max_earned_credits: 110 },
  max_upload_mb: 10,
  latest: null,
}

/** The session starts only when the code is verified, as with the real cookie. */
async function signInWithCode(page: Page, role: string, eligibility?: string) {
  let signedIn = false
  await stubApi(page, {
    '/public/otp-policy': POLICY,
    '/auth/request-otp': { message: 'sent' },
    '/me/registration': { ...FORM, eligibility_status: eligibility ?? FORM.eligibility_status },
    '/system/status': { maintenance_mode: false },
  })
  await page.route(/:8000\/auth\/(me|verify-otp)$/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsFor(route) })
    if (route.request().url().endsWith('verify-otp')) {
      signedIn = true
      return route.fulfill({ json: { role, active_role: role, profile_id: '1' }, headers: corsFor(route) })
    }
    const user = { email: EMAIL, role, active_role: role, roles: [role], profile_id: '1', permissions: [], eligibility_status: eligibility }
    return route.fulfill(
      signedIn
        ? { json: { user }, headers: corsFor(route) }
        : { status: 401, json: { detail: 'Not authenticated' }, headers: corsFor(route) },
    )
  })
  await page.goto('/login')
  await page.getByLabel('อีเมล').fill(EMAIL)
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const dialog = page.getByTestId('otp-dialog')
  await dialog.locator('input').first().click()
  await page.keyboard.type('123456')
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()
}

const here = (page: Page) => new URL(page.url()).pathname + new URL(page.url()).search

test('an approved student who signs in with the code lands on the student home, not on registration', async ({ page }) => {
  await signInWithCode(page, 'student', 'approved')
  await page.waitForURL('**/student')
  // The home page asks the session again; it must stay there once that answer is in.
  await expect(page.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible()
  expect(here(page)).toBe('/student')
})

for (const [role, home] of [['advisor', '/advisor'], ['mentor', '/mentor'], ['staff', '/staff'], ['admin', '/dashboard']] as const) {
  test(`a ${role} who signs in with the code lands on ${home}`, async ({ page }) => {
    await signInWithCode(page, role)
    await page.waitForURL(`**${home}`)
    await expect(page.getByRole('button', { name: 'ออกจากระบบ' })).toBeVisible()
    expect(here(page)).toBe(home)
  })
}

// R3: no home page before approval; the registration side is where such a student belongs.
for (const status of ['not_registered', 'rejected']) {
  test(`a ${status} student who signs in with the code is taken to the registration side`, async ({ page }) => {
    await signInWithCode(page, 'student', status)
    await page.waitForURL('**/login?mode=register')
    await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'ออกจากระบบ' })).toHaveCount(0)
  })
}
