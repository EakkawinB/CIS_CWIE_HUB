import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, corsFor, fadedIn, reply, signedInAs, stubApi } from './helpers'

// Module 6 (R4, R12, R39). The screens the guide does not draw follow the sketches Night approved.
test.use({ timezoneId: 'America/New_York' })

const AT = '2026-12-18T03:00:00Z'
const LINK = { download_url: 'http://localhost:8000/signed/week.pdf' }

const sheet = (extra: object = {}) => ({
  timesheet_id: 's5', status: 'submitted', reported_hours: 40, approved_hours: null, submitted_at: AT, late: false,
  review_note: null, updated_at: AT, ...extra,
})
const diary = (extra: object = {}) => ({
  diary_id: 'd5', work_content: 'ทำหน้า dashboard', problems: null, status: 'submitted', submitted_at: AT, late: false,
  review_note: null, updated_at: AT, ...extra,
})
// Due at 23:59 in Bangkok on the week's Sunday.
const week = (week_no: number, start_date: string, end_date: string, extra: object = {}) => ({
  period_id: `p${week_no}`, week_no, start_date, end_date, due_at: `${end_date}T16:59:00Z`, open: true,
  diary: null, timesheet: null, ...extra,
})
const WEEKS = [
  week(4, '2026-11-30', '2026-12-06', {
    timesheet: sheet({ timesheet_id: 's4', status: 'approved', approved_hours: 36, late: true }),
    diary: diary({ diary_id: 'd4', status: 'acknowledged' }),
  }),
  week(5, '2026-12-07', '2026-12-13', { timesheet: sheet(), diary: diary() }),
  week(6, '2026-12-14', '2026-12-20', { due_at: '2099-12-20T16:59:00Z' }),
  week(7, '2026-12-21', '2026-12-27', { due_at: '2099-12-27T16:59:00Z', open: false }),
]
const mine = (weeks: object[] = WEEKS, extra: object = {}) => ({
  internship_id: 'i1', writable: true, confirmed_hours: 36, min_total_hours: 450, weeks, ...extra,
})

interface Sent { method: string; path: string; body: string }

/** Records every write and answers it with the next of `answers` (the last one repeats). */
async function writes(page: Page, ...answers: { status?: number; json: unknown }[]) {
  const sent: Sent[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
    const request = route.request()
    if (!['POST', 'PUT', 'PATCH'].includes(request.method())) return route.fallback()
    const answer = answers[Math.min(sent.length, answers.length - 1)] ?? { json: {} }
    sent.push({ method: request.method(), path: new URL(request.url()).pathname, body: request.postData() ?? '' })
    return route.fulfill({ status: answer.status ?? 200, json: answer.json, headers: corsFor(route) })
  })
  return sent
}

async function spyOpen(page: Page) {
  await page.addInitScript(() => {
    const urls: string[] = []
    Object.assign(window, { opened: urls, open: (url: string) => void urls.push(url) })
  })
}
const opened = (page: Page) => page.evaluate(() => (window as unknown as { opened: string[] }).opened)

async function student(page: Page, tab: 'timesheets' | 'diaries', data: object = mine()) {
  signedInAs(page)
  await stubApi(page, {
    '/students/me': { id: 1, student_id: '6704062611234', email: 'student@email.kmutnb.ac.th', first_name: 'ภูมิ', last_name: 'ใจดี' },
    '/students/me/advisor': {},
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/companies/browse': [],
    '/students/me/weeks': data,
    '/students/me/timesheets/s5/file': LINK,
  })
  await page.goto(`/student?tab=${tab}`)
}

async function accessible(page: Page) {
  await fadedIn(page)
  const found = await new AxeBuilder({ page }).include('main').analyze()
  expect(found.violations).toEqual([])
}

const dialog = (page: Page) => page.locator('[aria-modal="true"]')
const row = (page: Page, week_no: number) => page.getByRole('button', { name: new RegExp(`^สัปดาห์ ${week_no} ·`) })

test.describe('student timesheet', () => {
  test('lists the weeks, shows confirmed hours and locks the future', async ({ page }) => {
    const errors = collectPageErrors(page)
    await student(page, 'timesheets')

    await expect(page.getByText('สัปดาห์ 6 · 14 – 20 ธ.ค. · ส่งภายในอาทิตย์ 20 ธ.ค. 23:59')).toBeVisible()
    await expect(page.getByText('36 / 450 ชม.')).toBeVisible()
    await expect(row(page, 7)).toBeDisabled()
    await expect(row(page, 7)).toContainText('ยังไม่ถึงสัปดาห์')
    await expect(row(page, 5)).toContainText('รอยืนยัน')
    await expect(row(page, 4)).toContainText('ยืนยัน 36')
    await expect(row(page, 4)).toContainText('ส่งช้า')
    await accessible(page)
    expect(errors).toEqual([])
  })

  test('attaches a picked file at once', async ({ page }) => {
    await student(page, 'timesheets')
    const sent = await writes(page, { json: sheet({ status: 'draft', reported_hours: null }) }, { json: sheet() })

    const send = page.getByRole('button', { name: 'ส่ง', exact: true })
    await expect(send).toBeDisabled()
    await page.getByLabel('ไฟล์ timesheet').setInputFiles({ name: 'week.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
    await expect.poll(() => sent.map((s) => `${s.method} ${s.path}`)).toEqual(['PUT /students/me/weeks/p6/timesheet'])
  })

  test('sends a drafted file with hours between 0 and 168 only', async ({ page }) => {
    const draft = WEEKS.map((w) => (w.week_no === 6 ? { ...w, timesheet: sheet({ status: 'draft', reported_hours: null }) } : w))
    await student(page, 'timesheets', mine(draft))
    const sent = await writes(page, { json: sheet() })

    await page.getByLabel('ชั่วโมงสัปดาห์นี้').fill('200')
    await page.getByRole('button', { name: 'ส่ง', exact: true }).click()
    await expect(page.getByText('กรอกชั่วโมง 0 ถึง 168')).toBeVisible()
    await page.getByLabel('ชั่วโมงสัปดาห์นี้').fill('38')
    await page.getByRole('button', { name: 'ส่ง', exact: true }).click()
    await expect.poll(() => sent.map((s) => s.body)).toEqual(['{"reported_hours":38}'])
  })

  test('opens a sent file and shows why the mentor asked for changes', async ({ page }) => {
    await spyOpen(page)
    const back = WEEKS.map((w) =>
      w.week_no === 5 ? { ...w, timesheet: sheet({ status: 'revision_requested', review_note: 'ไฟล์ไม่มีลายเซ็น' }) } : w,
    )
    await student(page, 'timesheets', mine(back))

    await row(page, 5).click()
    await expect(page.getByText('ไฟล์ไม่มีลายเซ็น')).toBeVisible()
    await expect(page.getByRole('button', { name: 'แนบใหม่' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'ส่ง', exact: true })).toBeDisabled()
    await page.getByRole('button', { name: 'เปิดไฟล์' }).click()
    await expect.poll(() => opened(page)).toEqual([LINK.download_url])
  })

  test('says so when there is no placement yet', async ({ page }) => {
    await student(page, 'timesheets', mine([], { internship_id: null, writable: false, confirmed_hours: 0, min_total_hours: null }))
    await expect(page.getByText('ยังไม่มีที่ฝึกที่ยืนยันแล้ว')).toBeVisible()
  })
})

test.describe('student diary', () => {
  test('saves a draft by itself and keeps it when the week changes', async ({ page }) => {
    await student(page, 'diaries')
    const sent = await writes(page, { json: diary({ status: 'draft', submitted_at: null }) })

    await page.getByLabel('งานที่ทำ').fill('แก้ bug รายงาน')
    await expect(page.getByText(/บันทึกร่างอัตโนมัติ \d\d:\d\d น\./)).toBeVisible()
    expect(sent.map((s) => `${s.method} ${s.path}`)).toEqual(['PUT /students/me/weeks/p6/diary'])
    await page.getByLabel('ปัญหาที่พบ (ไม่บังคับ)').fill('เน็ตช้า')
    await row(page, 5).click()
    await expect.poll(() => sent.length).toBe(2)
    expect(JSON.parse(sent[1].body)).toEqual({ work_content: 'แก้ bug รายงาน', problems: 'เน็ตช้า' })
  })

  test('sends once there is something to send, then locks', async ({ page }) => {
    await student(page, 'diaries')
    const sent = await writes(page, { json: diary() })

    await expect(page.getByRole('button', { name: 'ส่ง diary' })).toBeDisabled()
    await page.getByLabel('งานที่ทำ').fill('ทำหน้า dashboard')
    await page.getByRole('button', { name: 'ส่ง diary' }).click()
    await expect.poll(() => sent.map((s) => s.path)).toContain('/students/me/weeks/p6/diary/submit')

    await row(page, 5).click()
    await expect(page.getByRole('button', { name: 'ส่ง diary' })).toHaveCount(0)
    await expect(page.getByLabel('งานที่ทำ')).toHaveCount(0)
  })

  test('shows the advisor’s reason on a returned week', async ({ page }) => {
    const back = WEEKS.map((w) => (w.week_no === 6 ? { ...w, diary: diary({ status: 'returned', review_note: 'ขอรายละเอียด' }) } : w))
    await student(page, 'diaries', mine(back))
    await expect(page.getByText('อาจารย์ส่งคืนให้แก้')).toBeVisible()
    await expect(page.getByText('ขอรายละเอียด')).toBeVisible()
    await expect(page.getByLabel('งานที่ทำ')).toHaveValue('ทำหน้า dashboard')
    await accessible(page)
  })
})

const who = { student_code: '6704062611234', student_name: 'ภูมิ ใจดี', company_name: 'บริษัท ตัวอย่าง', week_no: 6, start_date: '2026-12-14', end_date: '2026-12-20', due_at: AT }

test('an advisor returns a diary only with a comment', async ({ page }) => {
  signedInAs(page, 'advisor')
  await stubApi(page, {
    '/advisors/me': { advisor_id: 'a1', first_name: 'มาลี', last_name: 'ใจดี' },
    '/advisors/me/students': [],
    '/advisors/me/diaries': [{ ...diary(), ...who }],
  })
  await page.goto('/advisor?tab=diary-review')
  const sent = await writes(page, { json: diary({ status: 'returned' }) })

  await page.getByRole('button', { name: 'ส่งคืน' }).click()
  await expect(page.getByText('กรุณาระบุเหตุผล')).toBeVisible()
  expect(sent).toEqual([])
  await accessible(page)
  await page.getByLabel('ความเห็น (บังคับเมื่อส่งคืน)').fill('ขอรายละเอียด')
  await page.getByRole('button', { name: 'ส่งคืน' }).click()
  await expect.poll(() => sent.map((s) => JSON.parse(s.body))).toEqual([{ decision: 'returned', updated_at: AT, note: 'ขอรายละเอียด' }])
})

test('a mentor changes the hours only with a reason', async ({ page }) => {
  await spyOpen(page)
  signedInAs(page, 'mentor')
  await stubApi(page, {
    '/mentors/me': { mentor_id: 'm1', first_name: 'ปลา', last_name: 'พี่เลี้ยง', company_name: 'บริษัท ตัวอย่าง' },
    '/mentors/me/students': [],
    '/mentors/me/evaluations': [],
    '/mentors/me/timesheets': [{ ...sheet({ reported_hours: 38 }), ...who }],
    '/mentors/me/timesheets/s5/file': LINK,
  })
  await page.goto('/mentor?tab=timesheets-review')
  const sent = await writes(page, { json: sheet({ status: 'approved', approved_hours: 34 }) })

  await page.getByRole('button', { name: 'เปิดไฟล์' }).click()
  await expect.poll(() => opened(page)).toEqual([LINK.download_url])
  await page.getByLabel('ชั่วโมงที่ยืนยัน').fill('34')
  await page.getByRole('button', { name: 'ยืนยัน 34 ชม.' }).click()
  await expect(page.getByText('กรุณาระบุเหตุผล')).toBeVisible()
  expect(sent).toEqual([])
  await accessible(page)
  await page.getByLabel('เหตุผล (บังคับเมื่อแก้ตัวเลขหรือขอให้แก้)').fill('ลาครึ่งวัน')
  await page.getByRole('button', { name: 'ยืนยัน 34 ชม.' }).click()
  await expect.poll(() => sent.map((s) => JSON.parse(s.body))).toEqual([
    { decision: 'approved', updated_at: AT, approved_hours: 34, note: 'ลาครึ่งวัน' },
  ])
})

const application = (extra: object = {}) => ({
  application_id: 'ap1', student_id: 1, position_id: 'p1', position_name: 'Developer', company_name: 'บริษัท ตัวอย่าง',
  status: 'confirmed', closed_reason: null, interview_at: null, interview_location: null, start_date: '2027-06-07',
  end_date: '2027-10-01', applied_at: AT, created_at: AT, updated_at: AT, student_name: 'ภูมิ ใจดี',
  student_code: '6704062611234', rejection_reason: null, outcome_recorded_at: null, ...extra,
})

async function staffPage(page: Page, tab: string) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: [application()], total: 1, page: 1, page_size: 100 },
    '/staffs/application-settings': { max_concurrent_applications: null },
    '/staffs/hours-settings': { min_total_hours: null },
    '/staffs/weeks/students': [{ student_id: 1, student_code: '6704062611234', student_name: 'ภูมิ ใจดี', company_name: 'บริษัท ตัวอย่าง' }],
    '/staffs/students/1/weeks': mine(WEEKS.slice(0, 3)),
    '/staffs/timesheets/s5/file': LINK,
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/companies': [], '/positions': [], '/job-fields': [],
  })
  await page.goto(`/staff?tab=${tab}`)
}

test('department staff reopen a confirmed week with a reason', async ({ page }) => {
  await spyOpen(page)
  await staffPage(page, 'work-log')
  const sent = await writes(page, { json: sheet() })

  await page.getByLabel('นักศึกษา').selectOption('1')
  await expect(page.getByText('ยืนยันแล้ว 36 / 450 ชม.')).toBeVisible()
  await accessible(page)
  const fifth = page.getByRole('row', { name: /^5 ·/ })
  await fifth.getByRole('button', { name: 'เปิดไฟล์' }).click()
  await expect.poll(() => opened(page)).toEqual([LINK.download_url])
  await page.getByRole('button', { name: 'เปิดใหม่ · ใบลงเวลาสัปดาห์ 4' }).click()
  await dialog(page).getByRole('button', { name: 'เปิดใหม่' }).click()
  await expect(dialog(page).getByText('กรุณาระบุเหตุผล')).toBeVisible()
  await dialog(page).getByLabel('เหตุผล').fill('ยืนยันผิด')
  await dialog(page).getByRole('button', { name: 'เปิดใหม่' }).click()
  await expect.poll(() => sent.map((s) => `${s.path} ${s.body}`)).toEqual(['/staffs/timesheets/s4/reopen {"reason":"ยืนยันผิด"}'])
})

test('department staff set the minimum hours, empty meaning not announced', async ({ page }) => {
  await staffPage(page, 'settings')
  const sent = await writes(page, { json: { min_total_hours: 450 } })
  const card = page.getByRole('region', { name: 'ชั่วโมงฝึกขั้นต่ำ' })

  await card.getByLabel('ชั่วโมงรวมตลอดการฝึก').fill('450')
  await card.getByRole('button', { name: 'บันทึก' }).click()
  await expect.poll(() => sent.map((s) => `${s.path} ${s.body}`)).toEqual(['/staffs/hours-settings {"min_total_hours":450}'])
})

test('dates of a confirmed placement can change, and a week with work says why not', async ({ page }) => {
  await staffPage(page, 'user-management')
  const sent = await writes(page, {
    status: 409,
    json: { detail: { code: 'week_has_work', message: 'สัปดาห์ 6 มีข้อมูลแล้ว เลื่อนวันสิ้นสุดก่อน 20 ธ.ค. ไม่ได้' } },
  })

  await page.getByRole('button', { name: 'ภูมิ ใจดี' }).click()
  await page.getByRole('button', { name: 'แก้วันฝึก' }).click()
  await dialog(page).getByLabel('วันสิ้นสุด').fill('2027-09-01')
  await dialog(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(dialog(page).getByText('สัปดาห์ 6 มีข้อมูลแล้ว เลื่อนวันสิ้นสุดก่อน 20 ธ.ค. ไม่ได้')).toBeVisible()
  expect(sent.map((s) => s.path)).toEqual(['/staffs/applications/ap1/dates'])
})
