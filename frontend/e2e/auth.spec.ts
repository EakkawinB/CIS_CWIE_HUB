import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, corsFor, fadedIn, reply, stubApi } from './helpers'

// Deliberately unlike the real values: the screen must show what the API says.
const POLICY = { expires_seconds: 120, max_attempts: 7, lock_seconds: 720, resend_seconds: 3 }
const VERIFIED = { role: 'student', active_role: 'student', profile_id: '1' }
const EMAIL = 's0000000000000@email.kmutnb.ac.th'
const LOCKED = 'คุณป้อนรหัส OTP ผิดหลายครั้ง บัญชีนี้ถูกล็อกชั่วคราว กรุณาลองอีกครั้งภายหลัง'
const WRONG = 'OTP ไม่ถูกต้องหรือหมดอายุแล้ว'

async function open(page: Page, path = '/login', replies: Record<string, unknown> = {}) {
  await stubApi(page, {
    '/public/otp-policy': POLICY,
    '/auth/request-otp': { message: 'sent' },
    '/auth/verify-otp': VERIFIED,
    ...replies,
  })
  await page.goto(path)
}

async function requestCode(page: Page) {
  await page.getByLabel('อีเมล').fill(EMAIL)
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const dialog = page.getByTestId('otp-dialog')
  await expect(dialog.locator('input')).toHaveCount(6)
  return dialog
}

async function typeCode(page: Page) {
  await page.getByTestId('otp-dialog').locator('input').first().click()
  await page.keyboard.type('123456')
}

test('signs in with an email code and reaches the student area', async ({ page }) => {
  const errors = collectPageErrors(page)
  await open(page)
  const dialog = await requestCode(page)
  await typeCode(page)
  // Checked before leaving: the dashboard behind the redirect only sees stub data.
  expect(errors).toEqual([])

  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()

  await page.waitForURL('**/student**')
  // The session is a cookie set by the server; nothing is kept in the browser's storage.
  expect(await page.evaluate(() => localStorage.getItem('cis_cwie_token'))).toBeNull()
})

test('shows the numbers from the server, not built-in ones', async ({ page }) => {
  await open(page)
  const dialog = await requestCode(page)

  await expect(dialog).toContainText(EMAIL)
  await expect(dialog).toContainText(/รหัสหมดอายุใน [12]:\d\d/)
  await expect(dialog).toContainText('ใส่ผิดครบ 7 ครั้ง ล็อก 12 นาที')
  await expect(dialog.getByRole('button', { name: 'ขอรหัสใหม่' })).toBeEnabled({ timeout: 6000 })
})

test('says how many tries are left after a wrong code', async ({ page }) => {
  await open(page, '/login', { '/auth/verify-otp': reply({ detail: WRONG, attempts_remaining: 4, attempts_warning: false }, 400) })
  const dialog = await requestCode(page)
  await typeCode(page)

  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()

  await expect(dialog.getByRole('alert')).toContainText('รหัสไม่ถูกต้อง เหลือ 4 ครั้ง')
  await expect(dialog.getByTestId('otp-tries-warning')).toHaveCount(0)
})

test('warns before the lock when few tries are left', async ({ page }) => {
  await open(page, '/login', { '/auth/verify-otp': reply({ detail: WRONG, attempts_remaining: 2, attempts_warning: true }, 400) })
  const dialog = await requestCode(page)
  await typeCode(page)

  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()

  await expect(dialog.getByRole('alert')).toContainText('รหัสไม่ถูกต้อง เหลือ 2 ครั้ง')
  // The lock time comes from the policy (720 s), not from the text.
  await expect(dialog.getByTestId('otp-tries-warning')).toContainText('ล็อก 12 นาที')
})

test('shows how many code requests are left and warns on the last ones', async ({ page }) => {
  await open(page, '/login', { '/auth/request-otp': { message: 'sent', requests_remaining: 2, request_warning: false } })
  let calls = 0
  await page.route('**/auth/request-otp', async (route) => {
    calls += 1
    const body = calls === 1 ? { requests_remaining: 2, request_warning: false } : { requests_remaining: 1, request_warning: true }
    await route.fulfill({ json: { message: 'sent', ...body }, headers: corsFor(route) })
  })
  const dialog = await requestCode(page)

  await expect(dialog).toContainText('ขอรหัสใหม่ได้อีก 2 ครั้ง')
  await expect(dialog.getByTestId('otp-requests-warning')).toHaveCount(0)

  await expect(dialog.getByRole('button', { name: 'ขอรหัสใหม่' })).toBeEnabled({ timeout: 6000 })
  await dialog.getByRole('button', { name: 'ขอรหัสใหม่' }).click()

  await expect(dialog).toContainText('ขอรหัสใหม่ได้อีก 1 ครั้ง')
  await expect(dialog.getByTestId('otp-requests-warning')).toBeVisible()
})

test('counts down when asking for codes is locked', async ({ page }) => {
  await open(page)
  let calls = 0
  await page.route('**/auth/request-otp', async (route) => {
    calls += 1
    const cors = corsFor(route)
    if (calls === 1) return route.fulfill({ json: { message: 'sent', requests_remaining: 0, request_warning: true }, headers: cors })
    return route.fulfill({ status: 429, json: { detail: 'คำขอมากเกินไป กรุณาลองใหม่ภายหลัง' }, headers: { ...cors, 'Retry-After': '300' } })
  })
  const dialog = await requestCode(page)
  await expect(dialog.getByRole('button', { name: 'ขอรหัสใหม่' })).toBeEnabled({ timeout: 6000 })

  await dialog.getByRole('button', { name: 'ขอรหัสใหม่' }).click()

  await expect(dialog.getByTestId('otp-requests-locked')).toContainText(/ขอรหัสใหม่ได้อีกครั้งใน (5:00|4:5\d)/)
  await expect(dialog.getByRole('button', { name: 'ขอรหัสใหม่' })).toBeDisabled()
})

test('keeps the keyboard inside the code dialog', async ({ page }) => {
  await open(page)
  await requestCode(page)
  await typeCode(page)

  for (let step = 0; step < 14; step += 1) {
    await page.keyboard.press(step % 7 === 6 ? 'Shift+Tab' : 'Tab')
    // Names where focus went, if it left. The long timeout is for a busy machine.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const focused = document.activeElement
            if (focused?.closest('[data-testid="otp-dialog"]')) return 'inside'
            return `${focused?.tagName} ${focused?.getAttribute('aria-label') ?? ''}`
          }),
        { timeout: 10_000, message: `after key press ${step + 1}` }
      )
      .toBe('inside')
  }
})

test('switches to an expired screen when the code runs out', async ({ page }) => {
  await open(page, '/login', { '/public/otp-policy': { ...POLICY, expires_seconds: 2 } })
  const dialog = await requestCode(page)

  await expect(dialog.getByText('รหัสหมดอายุแล้ว')).toBeVisible({ timeout: 6000 })
  await dialog.getByRole('button', { name: 'ขอรหัสใหม่' }).click()
  await expect(dialog.locator('input')).toHaveCount(6)
})

test('counts down a lock using the time the server gives', async ({ page }) => {
  await open(page, '/login', { '/auth/verify-otp': reply({ detail: LOCKED }, 429, { 'Retry-After': '600' }) })
  const dialog = await requestCode(page)
  await typeCode(page)

  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()

  await expect(dialog.getByText('ล็อกการเข้าสู่ระบบชั่วคราว')).toBeVisible()
  await expect(dialog).toContainText(/10:00|9:5\d/)
})

test('blocks the screen while a slow verification runs', async ({ page }) => {
  await open(page)
  await page.route('**/auth/verify-otp', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    await route.fulfill({ json: VERIFIED, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
  })
  const dialog = await requestCode(page)
  await typeCode(page)

  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()

  await expect(page.getByText('กำลังยืนยันรหัส OTP…')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('กำลังยืนยันรหัส OTP…')).toBeVisible()
})

test('opens the register side from the link, with the whole form and nothing sendable before the code', async ({ page }) => {
  await open(page, '/login?mode=register')

  await expect(page.getByRole('radio', { name: 'ลงทะเบียน' })).toBeChecked()
  await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()
  // One page (R24, Night 2026-12-18): every field is there; the file box only picks a file, and the
  // register button stays off until the code is verified (the server refuses a request without a session).
  await expect(page.locator('input[type="file"]')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'ลงทะเบียน', exact: true })).toBeDisabled()
  await expect(await requestCode(page)).toContainText(EMAIL)
})

test('moves between sign-in and register with the arrow keys', async ({ page }) => {
  await open(page)
  await page.getByRole('radio', { name: 'เข้าสู่ระบบ' }).focus()

  await page.keyboard.press('ArrowRight')

  await expect(page.getByRole('radio', { name: 'ลงทะเบียน' })).toBeChecked()
  await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()
})

test('has a theme button next to the language switcher', async ({ page }) => {
  await open(page)

  await page.getByRole('button', { name: 'ใช้ธีมมืด' }).click()

  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('explains a failed SSO return', async ({ page }) => {
  await open(page, '/login/sso#error=no_account')

  await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
  await expect(page.getByRole('link', { name: /เข้าสู่ระบบ/ })).toHaveAttribute('href', '/login')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`sign-in, register and the code dialog have no WCAG violation in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const check = async () => {
      await fadedIn(page)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
    }

    await open(page)
    await expect(page.getByRole('button', { name: 'ส่งรหัส OTP' })).toBeVisible()
    await check()
    await page.getByRole('radio', { name: 'ลงทะเบียน' }).check()
    await check()
    await requestCode(page)
    await expect(page.getByTestId('otp-dialog')).toHaveCSS('opacity', '1')
    await check()
  })
}

// Night, 2026-12-17: sign-in and register have the landing page's light under the mouse.
for (const path of ['/login', '/login?mode=register']) {
  test(`the light follows the mouse on ${path}`, async ({ page }) => {
    await stubApi(page)
    await page.goto(path)
    const spot = page.locator('.landing-spot')
    await expect(spot).toHaveCSS('opacity', '0')
    await expect(async () => {
      await page.mouse.move(200, 300)
      await page.mouse.move(240, 320)
      await expect(spot).toHaveAttribute('data-hot', 'true', { timeout: 500 })
    }).toPass()
    await expect.poll(async () => {
      const box = (await spot.boundingBox())!
      return Math.abs(box.x + box.width / 2 - 240) + Math.abs(box.y + box.height / 2 - 320)
    }).toBeLessThan(3)
  })
}
