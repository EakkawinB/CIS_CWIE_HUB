import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { corsFor, reply, signedInAs, stubApi } from './helpers'

// docs/ui-guide.html page p-apps.
test.use({ timezoneId: 'America/New_York' })

const application = (n: number, position: string, company: string, status: string, extra: object = {}) => ({
  application_id: `a0000000-0000-4000-8000-00000000000${n}`,
  student_id: 1,
  position_id: `p0000000-0000-4000-8000-00000000000${n}`,
  position_name: position,
  company_name: company,
  status,
  closed_reason: null,
  interview_at: null,
  interview_location: null,
  start_date: null,
  end_date: null,
  applied_at: '2026-12-01T03:00:00Z',
  created_at: '2026-12-01T03:00:00Z',
  updated_at: '2026-12-01T03:00:00Z',
  ...extra,
})

const OFFERED = application(1, 'Frontend Intern', 'บริษัท ตัวอย่าง', 'placement_offered')
const PASSED = application(2, 'UX/UI Intern', 'สตูดิโอ ตัวอย่าง', 'interview_passed')
const PENDING = application(3, 'Data Intern', 'โรงงาน ตัวอย่าง', 'pending_review', {
  interview_at: '2026-12-17T03:00:00Z',
  interview_location: 'https://meet.example.com/abc',
})
const UNSET = application(4, 'QA Intern', 'แล็บ ตัวอย่าง', 'pending_review')
const FULL = application(5, 'Ops Intern', 'คลัง ตัวอย่าง', 'placement_rejected', { closed_reason: 'position_full' })

const matching = (items: unknown[]) => ({ active_applications: [], internship: null, application_history: items })

const profile = { id: 1, student_id: '6500000000001', email: 'student@email.kmutnb.ac.th', first_name: 'Test', last_name: 'Student', major: 'CS' }

async function signIn(page: Page, replies: Record<string, unknown>) {
  signedInAs(page, 'student')
  await stubApi(page, {
    '/students/me': profile,
    '/students/me/advisor': {},
    '/students/me/timesheets': [],
    '/documents/me': [],
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/companies/browse': [],
    '/me/company-proposals': [],
    '/me/company-proposals/job-fields': [],
    ...replies,
  })
}

async function open(page: Page, items: unknown[] = [OFFERED, PASSED, PENDING]) {
  await signIn(page, { '/matching/me': matching(items) })
  await page.goto('/student?tab=matching')
  await expect(page.getByRole('heading', { name: 'ยืนยันที่ฝึกและใบสมัคร' })).toBeVisible()
}

async function writes(page: Page, status = 200, json: unknown = {}) {
  const sent: string[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    sent.push(new URL(request.url()).pathname)
    return route.fulfill({ status, json, headers: corsFor(route) })
  })
  return sent
}

const module_ = (page: Page) => page.locator('#student-matching-module')
const item = (page: Page, position: string) => module_(page).getByRole('listitem').filter({ hasText: position })
const offer = (page: Page) => module_(page).getByRole('region', { name: /^ยืนยันฝึกที่/ })

test('each application shows where it stands', async ({ page }) => {
  await open(page, [OFFERED, PASSED, PENDING, UNSET, FULL])
  await expect(item(page, 'Frontend Intern')).toContainText('Frontend Intern · บริษัท ตัวอย่าง')
  await expect(item(page, 'Frontend Intern')).toContainText('ผ่าน · รอยืนยันที่ฝึก')
  await expect(item(page, 'UX/UI Intern')).toContainText('ผ่านสัมภาษณ์ รอบริษัทเลือก')
  await expect(item(page, 'Data Intern')).toContainText('รอผลการสัมภาษณ์')
  await expect(item(page, 'QA Intern')).toContainText('รอนัดสัมภาษณ์')
  await expect(item(page, 'Ops Intern')).toContainText('ไม่ผ่าน')
  await expect(item(page, 'Ops Intern')).toContainText('ตำแหน่งรับครบแล้ว')
})

test('the appointment is shown in Bangkok time with its meeting link', async ({ page }) => {
  await open(page)
  await expect(item(page, 'Data Intern')).toContainText('นัดสัมภาษณ์ · พฤ 17 ธ.ค. 2569 10:00 น. · ออนไลน์')
  await expect(item(page, 'Data Intern')).toContainText('เจ้าหน้าที่ภาควิชาลงนัดให้ และส่งอีเมลแจ้งแล้ว')
  const link = item(page, 'Data Intern').getByRole('link', { name: 'ลิงก์ประชุม' })
  await expect(link).toHaveAttribute('href', 'https://meet.example.com/abc')
  await expect(link).toHaveAttribute('rel', /noopener/)
})

test('every day of the week is written the short Thai way', async ({ page }) => {
  // 14 to 20 December 2026 runs Monday to Sunday; 20:00 UTC the night before is 03:00 in Bangkok.
  const week = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']
  await open(
    page,
    week.map((_, i) =>
      application(i + 1, `Intern ${i + 1}`, 'บริษัท ตัวอย่าง', 'pending_review', {
        interview_at: `2026-12-${13 + i}T20:00:00Z`,
        interview_location: 'ห้อง 401',
      })
    )
  )
  for (const [i, day] of week.entries()) {
    await expect(item(page, `Intern ${i + 1}`)).toContainText(`นัดสัมภาษณ์ · ${day} ${14 + i} ธ.ค. 2569 03:00 น.`)
  }
})

test('a place that is not a web address stays text', async ({ page }) => {
  await open(page, [{ ...PENDING, interview_location: 'javascript:alert(1)' }])
  await expect(item(page, 'Data Intern')).toContainText('javascript:alert(1)')
  await expect(item(page, 'Data Intern').getByRole('link')).toHaveCount(0)
})

test('an offer says what confirming does; confirming stays closed until the department opens it', async ({ page }) => {
  await open(page)
  await expect(offer(page)).toContainText('ยืนยันฝึกที่ บริษัท ตัวอย่าง?')
  await expect(offer(page)).toContainText('ใบสมัครอื่นอีก 2 ใบจะถูกถอนอัตโนมัติ ย้อนกลับไม่ได้')
  await expect(offer(page).getByRole('button', { name: 'ยืนยันที่ฝึก' })).toBeDisabled()
  await expect(offer(page)).toContainText('ภาควิชายังไม่เปิดให้ยืนยันที่ฝึกในระบบ')
  await expect(offer(page).getByRole('button', { name: 'ปฏิเสธ' })).toBeEnabled()
})

const dialog = (page: Page) => page.getByRole('dialog')
const press = (within: ReturnType<typeof item>, name: string) => within.getByRole('button', { name, exact: true }).click()
const readAgain = (page: Page) =>
  page.waitForRequest((request) => request.url().endsWith('/matching/me') && request.method() === 'GET')

test('declining an offer is confirmed first, then sends one request and reads the list again', async ({ page }) => {
  await open(page)
  const sent = await writes(page)
  await press(offer(page), 'ปฏิเสธ')
  await expect(dialog(page)).toContainText('ปฏิเสธที่ฝึกที่ บริษัท ตัวอย่าง?')
  await expect(dialog(page)).toContainText('ปฏิเสธแล้วสมัครตำแหน่งนี้อีกไม่ได้')
  await press(dialog(page), 'ยกเลิก')
  await expect(dialog(page)).toHaveCount(0)
  expect(sent).toEqual([])
  await press(offer(page), 'ปฏิเสธ')
  const again = readAgain(page)
  await press(dialog(page), 'ปฏิเสธที่ฝึก')
  await again
  await expect(dialog(page)).toHaveCount(0)
  expect(sent).toEqual([`/applications/${OFFERED.application_id}/decline`])
})

const confirmable = (items: unknown[]) => ({ ...matching(items), confirm_enabled: true })

test('confirming asks first, then sends one request and reads the list again', async ({ page }) => {
  await signIn(page, { '/matching/me': confirmable([OFFERED, PASSED, PENDING]) })
  await page.goto('/student?tab=matching')
  const sent = await writes(page)
  await expect(offer(page)).not.toContainText('ภาควิชายังไม่เปิดให้ยืนยันที่ฝึกในระบบ')
  await press(offer(page), 'ยืนยันที่ฝึก')
  await expect(dialog(page)).toContainText('ยืนยันฝึกที่ บริษัท ตัวอย่าง?')
  await expect(dialog(page)).toContainText('ใบสมัครอื่นอีก 2 ใบจะถูกถอนอัตโนมัติ ย้อนกลับไม่ได้')
  await press(dialog(page), 'ยกเลิก')
  await expect(dialog(page)).toHaveCount(0)
  expect(sent).toEqual([])
  await press(offer(page), 'ยืนยันที่ฝึก')
  expect((await new AxeBuilder({ page }).include('[role=dialog]').analyze()).violations).toEqual([])
  const again = readAgain(page)
  await press(dialog(page), 'ยืนยันที่ฝึก')
  await again
  expect(sent).toEqual([`/applications/${OFFERED.application_id}/confirm`])
})

test('a refused confirmation says why', async ({ page }) => {
  await signIn(page, { '/matching/me': confirmable([OFFERED]) })
  await page.goto('/student?tab=matching')
  await writes(page, 409, { detail: { code: 'start_passed', message: 'เลยวันเริ่มฝึกแล้ว' } })
  await press(offer(page), 'ยืนยันที่ฝึก')
  await press(dialog(page), 'ยืนยันที่ฝึก')
  await expect(module_(page).getByRole('alert')).toContainText('เลยวันเริ่มฝึกแล้ว')
})

test('only an application still waiting can be withdrawn or declined from its row', async ({ page }) => {
  await open(page, [OFFERED, PASSED, PENDING, FULL, DECLINED])
  await expect(item(page, 'Data Intern').getByRole('button', { name: 'ถอนใบสมัคร' })).toBeVisible()
  await expect(item(page, 'UX/UI Intern').getByRole('button', { name: 'ปฏิเสธที่ฝึก' })).toBeVisible()
  for (const position of ['Frontend Intern', 'Ops Intern', 'Game Intern']) {
    await expect(item(page, position).getByRole('button')).toHaveCount(0)
  }
})

test('withdrawing and declining after the interview each ask first', async ({ page }) => {
  await open(page)
  const sent = await writes(page)

  await press(item(page, 'Data Intern'), 'ถอนใบสมัคร')
  await expect(dialog(page)).toContainText('ถอนใบสมัคร Data Intern?')
  await expect(dialog(page)).toContainText('ถ้าตำแหน่งยังเปิดรับ สมัครใหม่ได้')
  expect(sent).toEqual([])
  let again = readAgain(page)
  await press(dialog(page), 'ถอนใบสมัคร')
  await again

  await press(item(page, 'UX/UI Intern'), 'ปฏิเสธที่ฝึก')
  await expect(dialog(page)).toContainText('ปฏิเสธที่ฝึกที่ สตูดิโอ ตัวอย่าง?')
  again = readAgain(page)
  await press(dialog(page), 'ปฏิเสธที่ฝึก')
  await again

  expect(sent).toEqual([
    `/applications/${PENDING.application_id}/withdraw`,
    `/applications/${PASSED.application_id}/decline`,
  ])
})

test('a refusal is shown in the words of the server', async ({ page }) => {
  await open(page)
  await writes(page, 409, { detail: { code: 'wrong_status', message: 'สถานะใบสมัครเปลี่ยนไปแล้ว' } })
  await press(offer(page), 'ปฏิเสธ')
  await press(dialog(page), 'ปฏิเสธที่ฝึก')
  await expect(module_(page).getByRole('alert')).toContainText('สถานะใบสมัครเปลี่ยนไปแล้ว')
})

test('no applications yet is said so', async ({ page }) => {
  await open(page, [])
  await expect(module_(page)).toContainText('ยังไม่มีใบสมัคร')
})

test('a failed load offers to try again', async ({ page }) => {
  await signIn(page, { '/matching/me': reply({ detail: 'down' }, 500) })
  await page.goto('/student?tab=matching')
  await expect(module_(page).getByRole('alert')).toContainText('โหลดข้อมูลไม่สำเร็จ')
  const again = page.waitForRequest((request) => request.url().endsWith('/matching/me') && request.method() === 'GET')
  await module_(page).getByRole('button', { name: 'ลองใหม่' }).click()
  await again
})

const POSITION = { position_id: PENDING.position_id, position_name: 'Data Intern', status: 'open', capacity: 2, salary: null }
const OTHER = { ...POSITION, position_id: 'p0000000-0000-4000-8000-000000000009', position_name: 'Web Intern' }
const DECLINED = application(6, 'Game Intern', 'โรงงาน ตัวอย่าง', 'declined')
const COMPANY = {
  company_id: 'c0000000-0000-4000-8000-000000000001',
  company_name: 'โรงงาน ตัวอย่าง',
  status: 'active',
  positions: [POSITION, OTHER, { ...POSITION, position_id: DECLINED.position_id, position_name: 'Game Intern' }],
}

async function openCompanies(page: Page) {
  await signIn(page, { '/matching/me': matching([PENDING, DECLINED]), '/companies/browse': [COMPANY] })
  await page.goto('/student?tab=companies')
  await expect(page.locator('#student-companies-module')).toContainText('Web Intern')
}

const companies = (page: Page) => page.locator('#student-companies-module')
const applyButtons = (page: Page) => companies(page).getByRole('button', { name: /^(สมัคร|สมัครแล้ว|สมัครซ้ำไม่ได้)$/ })

test('positions already applied to cannot be applied to again', async ({ page }) => {
  await openCompanies(page)
  await expect(applyButtons(page)).toHaveText(['สมัครแล้ว', 'สมัคร', 'สมัครซ้ำไม่ได้'])
  await expect(applyButtons(page).nth(0)).toBeDisabled()
  await expect(applyButtons(page).nth(2)).toBeDisabled()
})

test('a refused application says why', async ({ page }) => {
  await openCompanies(page)
  await writes(page, 409, { detail: { code: 'limit_reached', message: 'สมัครพร้อมกันได้ครบจำนวนแล้ว' } })
  await applyButtons(page).nth(1).click()
  await dialog(page).getByRole('button', { name: 'ส่งใบสมัคร' }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('สมัครพร้อมกันได้ครบจำนวนแล้ว')
})

for (const scheme of ['light', 'dark'] as const) {
  test(`the screen passes axe at 360px in ${scheme}`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem('cwie_theme', theme), scheme)
    await page.setViewportSize({ width: 360, height: 800 })
    await open(page, [OFFERED, PASSED, PENDING, UNSET, FULL])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    const result = await new AxeBuilder({ page }).include('#student-matching-module').analyze()
    expect(result.violations).toEqual([])
  })
}
