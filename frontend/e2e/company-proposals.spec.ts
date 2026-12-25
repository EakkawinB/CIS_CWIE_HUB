import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'
import { corsFor, reply, signedInAs, stubApi } from './helpers'

// The guide draws no proposal screen: its card, table and dialog patterns are followed (R29).
const PENDING = {
  proposal_id: 'e0000000-0000-4000-8000-000000000001',
  company_name: 'บริษัท ตัวอย่างใหม่ จำกัด',
  address: '99/1 ถนนตัวอย่าง',
  province: 'กรุงเทพมหานคร',
  website: 'https://example.com',
  position_name: 'Data Engineer Intern',
  job_field_id: 'd0000000-0000-4000-8000-000000000001',
  job_field_name: 'Data',
  job_description: 'ดูแล pipeline ข้อมูล',
  contact_name: 'คุณสมศรี',
  contact_email: 'hr@example.com',
  contact_phone: '02-000-0000',
  start_date: '2027-06-01',
  end_date: '2027-10-29',
  has_attachment: true,
  status: 'pending',
  review_note: null,
  // 01:30 on the 20th in Bangkok.
  created_at: '2026-12-19T18:30:00Z',
}
const REJECTED = {
  ...PENDING,
  proposal_id: 'e0000000-0000-4000-8000-000000000002',
  company_name: 'ห้างหุ้นส่วน ตัวอย่าง',
  has_attachment: false,
  status: 'rejected',
  review_note: 'บริษัทไม่รับนักศึกษา',
}
const STAFF_ROW = { ...PENDING, student_code: '6704062611231', student_name: 'ภูมิ ใจดี' }
const FIELD = { job_field_id: PENDING.job_field_id, name: 'Data', is_active: true }
const company = (n: number, name: string, status: string) => ({
  company_id: `c0000000-0000-4000-8000-00000000000${n}`, company_name: name, status, is_active: true,
  created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
})

test.use({ timezoneId: 'America/New_York' })

type Sent = { path: string; body: string }

/** Answers every write with `answer`, and records it; `after` runs as the write lands. */
async function writes(page: Page, after: () => void = () => {}, status = 200, json: unknown = {}) {
  const sent: Sent[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route: Route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.fallback()
    sent.push({ path: new URL(request.url()).pathname, body: request.postDataBuffer()?.toString('utf-8') ?? '' })
    after()
    return route.fulfill({ status, json, headers: corsFor(route) })
  })
  return sent
}

/** The list is read from `rows` on every request, so a test can change it after a write. */
async function serve(page: Page, path: string, rows: { now: unknown[] }) {
  await page.route(new RegExp(`:8000${path}$`), (route) =>
    route.request().method() === 'GET' ? route.fulfill({ json: rows.now, headers: corsFor(route) }) : route.fallback()
  )
}

async function student(page: Page, rows: unknown[] = []) {
  signedInAs(page, 'student')
  await stubApi(page, {
    '/students/me': { id: 1, student_id: '6500000000001', email: 'student@email.kmutnb.ac.th', first_name: 'Test', last_name: 'Student', major: 'CS' },
    '/students/me/advisor': {},
    '/students/me/timesheets': [],
    '/documents/me': [],
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/companies/browse': [],
    '/matching/me': { active_applications: [], internship: null, application_history: [] },
    '/me/company-proposals/job-fields': [FIELD],
    [`/me/company-proposals/${PENDING.proposal_id}/attachment`]: { url: 'about:blank#proof' },
  })
  const list = { now: rows }
  await serve(page, '/me/company-proposals', list)
  await page.goto('/student?tab=companies')
  await expect(page.getByRole('heading', { name: 'ไม่พบบริษัทที่ต้องการฝึก?' })).toBeVisible()
  return list
}

async function staff(page: Page, rows: unknown[] = [STAFF_ROW]) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/staffs/advisor-assignments/active-advisors': [],
    '/companies': [company(1, 'บริษัทที่ใช้งาน', 'active'), company(2, 'บริษัทที่พัก', 'paused')],
    '/positions': [],
    '/job-fields': [FIELD],
    [`/staffs/company-proposals/${PENDING.proposal_id}/attachment`]: { url: 'about:blank#proof' },
  })
  const list = { now: rows }
  await serve(page, '/staffs/company-proposals', list)
  await page.goto('/staff?tab=proposals')
  await expect(page.getByRole('heading', { name: 'ข้อเสนอบริษัท' })).toBeVisible()
  return list
}

const openForm = (page: Page) => page.getByRole('button', { name: 'เสนอบริษัท' }).click()
const send = (page: Page) => page.getByRole('button', { name: 'ส่งข้อเสนอ' }).click()

async function fillForm(page: Page) {
  // The positions filter below has a "จังหวัด" box of its own.
  const form = page.locator('#company-proposals')
  const box = (name: string) => form.getByRole('textbox', { name, exact: true })
  await box('ชื่อบริษัท').fill('บริษัท ใหม่')
  await box('ที่อยู่').fill('1 ถนนพระราม 5')
  await box('จังหวัด').fill('นนทบุรี')
  await box('ชื่อตำแหน่ง').fill('Data Intern')
  await box('ลักษณะงาน').fill('ดูแลข้อมูล')
  await page.getByLabel('วันเริ่มฝึก').fill('2027-06-01')
  await page.getByLabel('วันสิ้นสุด').fill('2027-10-01')
  await box('ชื่อ').fill('คุณสมศรี')
  await box('อีเมล').fill('hr@example.com')
  await box('โทรศัพท์').fill('02-000-0000')
}

test('a student sends a proposal and then sees it waiting', async ({ page }) => {
  const list = await student(page)
  const sent = await writes(page, () => (list.now = [PENDING]), 201, PENDING)
  await openForm(page)
  await fillForm(page)
  await page.getByRole('combobox', { name: 'สายงาน (ไม่บังคับ)' }).selectOption(FIELD.job_field_id)
  await send(page)

  await expect(page.getByText('ส่งข้อเสนอแล้ว')).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'ชื่อบริษัท' })).toHaveCount(0)
  await expect(page.getByText('Data Engineer Intern · บริษัท ตัวอย่างใหม่ จำกัด')).toBeVisible()
  await expect(page.getByText('ส่งเมื่อ 20 ธ.ค. 2569')).toBeVisible()
  await expect(page.getByRole('button', { name: 'เสนอบริษัท' })).toBeDisabled()
  expect(sent.map((item) => item.path)).toEqual(['/me/company-proposals'])
  expect(sent[0].body).toContain('name="company_name"\r\n\r\nบริษัท ใหม่')
  expect(sent[0].body).toContain(`name="job_field_id"\r\n\r\n${FIELD.job_field_id}`)
  expect(sent[0].body).toContain('name="end_date"\r\n\r\n2027-10-01')
})

test('the form is checked before anything is sent', async ({ page }) => {
  await student(page)
  const sent = await writes(page)
  await openForm(page)
  await send(page)
  await expect(page.getByRole('alert').filter({ hasText: 'กรอกช่องที่จำเป็นให้ครบ' })).toBeVisible()
  await fillForm(page)
  await page.getByRole('textbox', { name: 'อีเมล' }).fill('hr')
  await send(page)
  await expect(page.getByRole('alert').filter({ hasText: 'อีเมลผู้ติดต่อไม่ถูกต้อง' })).toBeVisible()
  await page.getByRole('textbox', { name: 'อีเมล' }).fill('hr@example.com')
  await page.getByRole('textbox', { name: 'เว็บไซต์ (ไม่บังคับ)' }).fill('example.com')
  await send(page)
  await expect(page.getByRole('alert').filter({ hasText: 'เว็บไซต์ต้องขึ้นต้นด้วย' })).toBeVisible()
  expect(sent).toEqual([])
})

test('a refusal from the server is shown and the form keeps its text', async ({ page }) => {
  await student(page)
  await writes(page, () => {}, 409, { detail: { code: 'has_internship', message: 'คุณมีที่ฝึกแล้ว' } })
  await openForm(page)
  await fillForm(page)
  await send(page)
  await expect(page.getByRole('alert').filter({ hasText: 'คุณมีที่ฝึกแล้ว' })).toBeVisible()
  await expect(page.getByRole('textbox', { name: 'ชื่อบริษัท' })).toHaveValue('บริษัท ใหม่')
})

test('a waiting proposal can be cancelled after a second click', async ({ page }) => {
  const list = await student(page, [PENDING, REJECTED])
  const sent = await writes(page, () => (list.now = [{ ...PENDING, status: 'cancelled' }, REJECTED]))
  await expect(page.getByText('เหตุผล: บริษัทไม่รับนักศึกษา')).toBeVisible()
  await page.getByRole('button', { name: 'ยกเลิกข้อเสนอ' }).click()
  expect(sent).toEqual([])
  await page.getByRole('dialog').getByRole('button', { name: 'ยกเลิกข้อเสนอ' }).click()
  await expect(page.getByText('ยกเลิกแล้ว', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'เสนอบริษัท' })).toBeEnabled()
  expect(sent.map((item) => item.path)).toEqual([`/me/company-proposals/${PENDING.proposal_id}/cancel`])
})

test('the attachment opens in its own tab', async ({ page }) => {
  await student(page, [PENDING])
  const popup = page.waitForEvent('popup')
  await page.getByRole('button', { name: 'เปิดไฟล์แนบ' }).click()
  await expect(await popup).toHaveURL('about:blank#proof')
})

test('staff approve with a new company', async ({ page }) => {
  const list = await staff(page)
  const sent = await writes(page, () => (list.now = [{ ...STAFF_ROW, status: 'approved' }]))
  await expect(page.getByRole('region', { name: 'ข้อเสนอที่เลือก ภูมิ ใจดี' })).toContainText('hr@example.com')
  await page.getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('cell', { name: 'อนุมัติแล้ว' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'อนุมัติ', exact: true })).toHaveCount(0)
  expect(sent[0].path).toBe(`/staffs/company-proposals/${PENDING.proposal_id}/approve`)
  expect(JSON.parse(sent[0].body)).toEqual({ company_id: null, job_field_id: FIELD.job_field_id })
})

test('staff may link a company in business only', async ({ page }) => {
  await staff(page)
  const sent = await writes(page)
  await page.getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('radio', { name: 'ใช้บริษัทที่มีอยู่แล้ว' }).check()
  await dialog.getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('เลือกบริษัทก่อน')
  const companies = dialog.getByRole('combobox', { name: 'เลือกบริษัท' })
  await expect(companies.getByRole('option')).toHaveText(['เลือกบริษัท', 'บริษัทที่ใช้งาน'])
  await companies.selectOption({ label: 'บริษัทที่ใช้งาน' })
  await dialog.getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(JSON.parse(sent[0].body).company_id).toBe('c0000000-0000-4000-8000-000000000001')
})

test('turning down needs a reason, and a refusal stays in the dialog', async ({ page }) => {
  await staff(page)
  const sent = await writes(page, () => {}, 409, { detail: { code: 'already_decided', message: 'ข้อเสนอนี้ตรวจแล้ว' } })
  await page.getByRole('button', { name: 'ไม่อนุมัติ', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'ไม่อนุมัติ', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('กรอกเหตุผล')
  expect(sent).toEqual([])
  await dialog.getByRole('textbox', { name: 'เหตุผล' }).fill('  บริษัทไม่รับ  ')
  await dialog.getByRole('button', { name: 'ไม่อนุมัติ', exact: true }).click()
  await expect(dialog.getByRole('alert')).toHaveText('ข้อเสนอนี้ตรวจแล้ว')
  expect(JSON.parse(sent[0].body)).toEqual({ reason: 'บริษัทไม่รับ' })
})

for (const scheme of ['light', 'dark'] as const) {
  test(`student proposals fit a 360px screen and pass axe (${scheme})`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem('cwie_theme', theme), scheme)
    await page.setViewportSize({ width: 360, height: 800 })
    await student(page, [PENDING, REJECTED])
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    const result = await new AxeBuilder({ page }).include('#company-proposals').analyze()
    expect(result.violations).toEqual([])
  })

  test(`staff proposals fit a 360px screen, show their tab and pass axe (${scheme})`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem('cwie_theme', theme), scheme)
    await page.setViewportSize({ width: 360, height: 800 })
    await staff(page)
    await expect(page.getByRole('tab', { name: 'ข้อเสนอบริษัท' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    const result = await new AxeBuilder({ page }).include('#staff-company-proposals').analyze()
    expect(result.violations).toEqual([])
  })
}
