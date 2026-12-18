import { expect, test, type Page, type Route } from '@playwright/test'
import { corsFor, stubApi } from './helpers'

// Night, 2026-12-18: an existing account that signs in with an OTP from the register side must
// land on the home page of its role, not stay on the card. Only a student who is not approved yet is held at the form (R3).
const POLICY = { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 60, internal_otp_enabled: true }

async function signInWithCode(page: Page, email: string) {
  await page.getByLabel('อีเมล').fill(email)
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const dialog = page.getByTestId('otp-dialog')
  await expect(dialog.locator('input')).toHaveCount(6)
  await dialog.locator('input').first().click()
  await page.keyboard.type('123456')
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()
}

const HOME = { admin: '/dashboard', staff: '/staff', advisor: '/advisor', mentor: '/mentor', student: '/student' } as const
const roles = Object.keys(HOME) as (keyof typeof HOME)[]

for (const role of roles) {
  // The sign-in side is covered by login-landing.spec.ts; this file covers the register side.
  for (const start of ['/login?mode=register']) {
    test(`${role === 'student' ? 'an approved student' : `a ${role}`} who signs in with a code from ${start} lands on ${role} home`, async ({ page }) => {
      const email = `${role}@email.kmutnb.ac.th`
      const user = { email, role, active_role: role, roles: [role], profile_id: '1', permissions: [], eligibility_status: role === 'student' ? 'approved' : undefined }
      await stubApi(page, {
        '/public/otp-policy': POLICY,
        '/auth/request-otp': { message: 'sent', requests_remaining: 2, request_warning: false },
      })
      // Signed out until the code is accepted, as with the real cookie session.
      let signedIn = false
      await page.route(/\/\/localhost:8000\/auth\/verify-otp$/, (route: Route) => {
        if (route.request().method() === 'POST') signedIn = true
        return route.fulfill({ status: route.request().method() === 'POST' ? 200 : 204, json: { role, active_role: role, profile_id: '1' }, headers: corsFor(route) })
      })
      await page.route(/\/\/localhost:8000\/auth\/me$/, (route: Route) =>
        route.fulfill(signedIn ? { status: 200, json: { user }, headers: corsFor(route) } : { status: 401, json: { detail: 'Not authenticated' }, headers: corsFor(route) })
      )
      await page.goto(start)
      // The server renders the sign-in side; wait for the side that was asked for before typing.
      if (start.includes('register')) await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()
      await signInWithCode(page, email)

      await page.waitForURL(`**${HOME[role]}**`)
      expect(new URL(page.url()).search).not.toContain('mode=register')
    })
  }
}
