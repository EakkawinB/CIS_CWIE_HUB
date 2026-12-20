// docs/ui-guide.html "Loader แบรนด์ CWIE": the 2 s sequence after sign-in, and the rules for other loads.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { corsFor, reply, signedInAs, stubApi } from './helpers'

const STUDENT = {
  '/students/me': { id: 1, student_id: '6500000000001', email: 'student@email.kmutnb.ac.th', first_name: 'Test', last_name: 'Student', major: 'CS' },
  '/students/me/advisor': {},
  '/students/me/timesheets': [],
  '/documents/me': [],
  '/documents/resume/me': reply({ detail: 'not found' }, 404),
  '/companies/browse': [],
}

const loader = (page: Page) => page.locator('[data-loader]')
const step = (page: Page) => loader(page).getByRole('status')

/** Holds the calls whose path matches until the returned function is called. */
async function hold(page: Page, path: RegExp) {
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route(path, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsFor(route) })
    await released
    return route.fallback()
  })
  return release
}

/** Opens the student home; `justSignedIn` is what the sign-in page leaves behind. */
async function open(page: Page, { justSignedIn = true, holdPath }: { justSignedIn?: boolean; holdPath?: RegExp } = {}) {
  if (justSignedIn) await page.addInitScript(() => window.sessionStorage.setItem('cwie_signed_in', '1'))
  signedInAs(page, 'student')
  await stubApi(page, STUDENT)
  const release = holdPath ? await hold(page, holdPath) : () => {}
  await page.goto('/student')
  return release
}

test('after sign-in it types the program, goes through the steps and leaves the home page', async ({ page }) => {
  const release = await open(page, { holdPath: /:8000\/students\/me$/ })
  await expect(loader(page)).toContainText('print("CWIE_HUB")')
  await expect(step(page)).toHaveText('กำลังเตรียม Dashboard…')

  // Step 3 is held for as long as the home page has no data.
  await page.waitForTimeout(1500)
  await expect(step(page)).toHaveText('กำลังเตรียม Dashboard…')
  await expect(loader(page)).not.toHaveAttribute('data-done', 'true')

  release()
  await expect(step(page)).toHaveText('✓ เสร็จแล้ว กำลังเข้าหน้าหลัก…')
  await expect(loader(page)).toContainText('exit code 0')
  await expect(loader(page)).toHaveCount(0)
  await expect(page.locator('#student-dashboard-overview')).toContainText('6500000000001')
  // Once only: a reload is an ordinary load.
  expect(await page.evaluate(() => window.sessionStorage.getItem('cwie_signed_in'))).toBeNull()
})

test('the sign-in check is step 1 and the data of a student is step 2', async ({ page }) => {
  const release = await open(page, { holdPath: /:8000\/auth\/me$/ })
  await expect(step(page)).toHaveText('กำลังตรวจสอบการเข้าสู่ระบบ…')
  // Later than every time mark of the sequence.
  await page.waitForTimeout(1600)
  await expect(step(page)).toHaveText('กำลังตรวจสอบการเข้าสู่ระบบ…')

  const seen: string[] = []
  await page.exposeFunction('record', (text: string) => seen.push(text))
  await page.evaluate(() => {
    const target = document.querySelector('[data-loader] [role="status"]')!
    new MutationObserver(() => (window as unknown as { record: (t: string) => void }).record(target.textContent ?? '')).observe(target, { childList: true, characterData: true, subtree: true })
  })
  release()
  await expect(loader(page)).toHaveCount(0)
  // Night, 2026-12-20: three steps, none skipped, however late the check answered.
  expect([...new Set(seen)]).toEqual(['กำลังโหลดข้อมูลนักศึกษา…', 'กำลังเตรียม Dashboard…', '✓ เสร็จแล้ว กำลังเข้าหน้าหลัก…'])
})

test('a quick load after sign-in still plays for about 2 seconds', async ({ page }) => {
  // Timed inside the page: a busy test runner would start its own clock late.
  await page.addInitScript(() => {
    const times: number[] = []
    Object.assign(window, { loaderTimes: times })
    new MutationObserver(() => {
      const shown = document.querySelector('[data-loader].fixed') !== null
      if (shown !== times.length % 2 > 0) times.push(performance.now())
    }).observe(document, { childList: true, subtree: true })
  })
  await open(page)
  const times = () => page.evaluate(() => (window as unknown as { loaderTimes: number[] }).loaderTimes)
  await expect.poll(async () => (await times()).length).toBe(2)
  const [shown, gone] = await times()
  expect(gone - shown).toBeGreaterThan(1850)
  expect(gone - shown).toBeLessThan(3500)
})

test('over 5 seconds it says so and offers a retry, without the step line', async ({ page }) => {
  await open(page, { holdPath: /:8000\/auth\/me$/ })
  await expect(step(page)).toHaveText('ใช้เวลานานกว่าปกติ', { timeout: 10_000 })
  await expect(loader(page).getByRole('button', { name: 'ลองใหม่' })).toBeVisible()
  // The guide's waiting picture: the program is running and has printed nothing yet.
  await expect(loader(page).locator('[data-output]')).toHaveCSS('width', '0px')
})

test('with reduced motion nothing moves and the home page is entered at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const release = await open(page, { holdPath: /:8000\/auth\/me$/ })
  await expect(loader(page).locator('.cwl-code')).toHaveCSS('animation-name', 'none')
  const released = Date.now()
  release()
  await expect(loader(page)).toHaveCount(0)
  expect(Date.now() - released).toBeLessThan(1200)
})

test('an ordinary load that is quick shows no sequence', async ({ page }) => {
  await open(page, { justSignedIn: false })
  await expect(page.locator('#student-dashboard-overview')).toContainText('6500000000001')
  await expect(loader(page)).toHaveCount(0)
})

test('for another role step 2 does not say "student"', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('cwie_signed_in', '1'))
  const seen: string[] = []
  await page.exposeFunction('record', (text: string) => seen.push(text))
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const line = document.querySelector('[data-loader] [role="status"]')
      if (line) (window as unknown as { record: (t: string) => void }).record(line.textContent ?? '')
    }).observe(document, { childList: true, characterData: true, subtree: true })
  })
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/staffs/advisor-assignments/active-advisors': [],
    '/companies': [],
    '/positions': [],
    '/staffs/student-registrations': { items: [], total: 0 },
  })
  await page.goto('/staff')
  await expect.poll(() => seen).toContain('กำลังโหลดข้อมูล…')
  expect(seen).not.toContain('กำลังโหลดข้อมูลนักศึกษา…')
})

test('any other load shows the loader only after 200 ms, and then for about 400 ms', async ({ page }) => {
  // Timed frame by frame inside the page: when the loader is added, first seen and last seen.
  await page.addInitScript(() => {
    const seen = { added: 0, from: 0, to: 0 }
    Object.assign(window, { loaderSeen: seen })
    const look = (now: number) => {
      const element = document.querySelector('[data-loader]')
      if (element) {
        seen.added ||= now
        if (Number(getComputedStyle(element).opacity) > 0) {
          seen.from ||= now
          seen.to = now
        }
      }
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  const seen = () => page.evaluate(() => (window as unknown as { loaderSeen: { added: number; from: number; to: number } }).loaderSeen)
  const release = await open(page, { justSignedIn: false, holdPath: /:8000\/auth\/me$/ })
  // Answer the moment the loader is first seen: without the hold it would vanish at once.
  await page.waitForFunction(() => (window as unknown as { loaderSeen: { from: number } }).loaderSeen.from > 0)
  release()
  await expect(page.locator('#student-dashboard-overview')).toContainText('6500000000001')
  const { added, from, to } = await seen()
  expect(from - added).toBeGreaterThan(150)
  expect(to - from).toBeGreaterThan(300)
})

test('signing in with the code leaves the mark that starts the sequence', async ({ page }) => {
  let signedIn = false
  await stubApi(page, { ...STUDENT, '/auth/request-otp': { message: 'sent' } })
  await page.route(/:8000\/auth\/(me|verify-otp)$/, (route) => {
    if (route.request().url().endsWith('verify-otp')) {
      signedIn = true
      return route.fulfill({ json: { role: 'student', active_role: 'student', profile_id: '1' }, headers: corsFor(route) })
    }
    const user = { email: 'student@email.kmutnb.ac.th', role: 'student', active_role: 'student', roles: ['student'], profile_id: '1', eligibility_status: 'approved' }
    return route.fulfill(signedIn ? { json: { user }, headers: corsFor(route) } : { status: 401, json: { detail: 'x' }, headers: corsFor(route) })
  })
  await page.goto('/login')
  await page.getByLabel('อีเมล').fill('student@email.kmutnb.ac.th')
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const dialog = page.getByTestId('otp-dialog')
  await dialog.locator('input').first().click()
  await page.keyboard.type('123456')
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()
  await page.waitForURL('**/student')
  await expect(loader(page)).toContainText('print("CWIE_HUB")')
  await expect(loader(page)).toHaveCount(0)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`phone ${colorScheme}: the loader fits and passes WCAG checks`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.emulateMedia({ colorScheme })
    await open(page, { holdPath: /:8000\/students\/me$/ })
    await expect(step(page)).toHaveText('กำลังเตรียม Dashboard…')
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    const results = await new AxeBuilder({ page }).include('[data-loader]').analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
  })
}
