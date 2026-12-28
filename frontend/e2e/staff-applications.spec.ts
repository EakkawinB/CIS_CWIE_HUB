import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { corsFor, signedInAs, stubApi } from './helpers'

// docs/ui-guide.html page p-appstaff. The browser sits far from Thailand on purpose:
// every time on this screen is Bangkok time (R8).
test.use({ timezoneId: 'America/New_York' })

const position = (extra: object = {}) => ({
  position_id: 'p0000000-0000-4000-8000-000000000001',
  company_id: 'c0000000-0000-4000-8000-000000000001',
  position_name: 'Data Intern',
  capacity: 2,
  taken: 1,
  status: 'open',
  application_deadline: '2026-11-30',
  ...extra,
})

const application = (n: number, name: string, status: string, extra: object = {}) => ({
  application_id: `a0000000-0000-4000-8000-00000000000${n}`,
  student_id: n,
  student_name: name,
  student_code: `670406261123${n}`,
  position_id: position().position_id,
  position_name: 'Data Intern',
  company_name: 'โรงงาน ตัวอย่าง',
  status,
  closed_reason: null,
  interview_at: null,
  interview_location: null,
  start_date: null,
  end_date: null,
  rejection_reason: null,
  email_sent: null,
  applied_at: '2026-12-01T03:00:00Z',
  created_at: '2026-12-01T03:00:00Z',
  updated_at: '2026-12-01T03:00:00Z',
  ...extra,
})

const APPOINTMENT = { interview_at: '2026-12-17T03:00:00Z', interview_location: 'https://meet.example.com/abc' }
const OFFERED = application(1, 'มานี รักเรียน', 'placement_offered')
const PENDING = application(2, 'ภูมิ ใจดี', 'pending_review', APPOINTMENT)
const PASSED = application(3, 'ชูใจ สายบุญ', 'interview_passed')
const FAILED = application(4, 'ปิติ มีสุข', 'interview_rejected')
const UNSET = application(5, 'วีระ กล้าหาญ', 'pending_review')

interface Data {
  applications?: unknown[]
  positions?: unknown[]
}

async function open(page: Page, { applications = [OFFERED, PENDING, PASSED, FAILED], positions = [position()] }: Data = {}) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: applications, total: applications.length, page: 1, page_size: 100 },
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/staffs/advisor-assignments/active-advisors': [],
    '/companies': [],
    '/positions': positions,
    '/job-fields': [],
  })
  await page.goto('/staff?tab=user-management')
  await expect(page.getByRole('heading', { name: 'ใบสมัครและนัดสัมภาษณ์' })).toBeVisible()
}

async function writes(page: Page, status = 200, json: unknown = { ...PENDING, email_sent: true }) {
  const sent: { method: string; path: string; body: unknown }[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
    const request = route.request()
    if (!['POST', 'PUT', 'PATCH'].includes(request.method())) return route.fallback()
    sent.push({ method: request.method(), path: new URL(request.url()).pathname, body: request.postDataJSON() })
    return route.fulfill({ status, json, headers: corsFor(route) })
  })
  return sent
}

/** Both lists are read again after an action, or "Taken" would go stale. */
const reread = (page: Page) =>
  Promise.all(
    ['/staffs/applications', '/positions'].map((path) =>
      page.waitForRequest((request) => request.method() === 'GET' && new URL(request.url()).pathname === path)
    )
  )

const module_ = (page: Page) => page.locator('#staff-applications')
const card = (page: Page, position = 'Data Intern') => page.getByRole('region', { name: new RegExp(`^${position}`) })
const detail = (page: Page) => page.getByRole('region', { name: /^ผู้สมัครที่เลือก/ })
const select = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const action = (page: Page, name: string) => detail(page).getByRole('button', { name, exact: true })

test('a position shows what is taken and how each applicant stands', async ({ page }) => {
  await open(page)
  await expect(card(page)).toContainText('Data Intern · โรงงาน ตัวอย่าง')
  await expect(card(page)).toContainText('รับแล้ว 1/2')
  await expect(card(page)).toContainText('รับ 2 คน · ผู้สมัคร 4 คน · ปิดรับสมัคร 30 พ.ย. 2569')
  await expect(card(page)).toContainText('รับแล้วนับจากคนที่ได้รับเลือกแต่ยังไม่ยืนยัน')
  const row = (name: string) => card(page).getByRole('row').filter({ hasText: name })
  await expect(row('มานี')).toContainText('ได้รับเลือก · รอนักศึกษายืนยัน')
  await expect(row('ภูมิ')).toContainText('รอผลการสัมภาษณ์')
  await expect(row('ชูใจ')).toContainText('ผ่านสัมภาษณ์')
  await expect(row('ปิติ')).toContainText('ไม่ผ่านสัมภาษณ์')
})

test('the chosen applicant shows the appointment in Bangkok time', async ({ page }) => {
  await open(page)
  await select(page, 'ภูมิ ใจดี')
  await expect(detail(page)).toContainText('ภูมิ ใจดี · 6704062611232')
  await expect(detail(page).getByLabel('วันที่')).toHaveValue('2026-12-17')
  await expect(detail(page).getByLabel('เวลา')).toHaveValue('10:00')
  await expect(detail(page).getByLabel('สถานที่หรือลิงก์ออนไลน์')).toHaveValue('https://meet.example.com/abc')
})

test('an appointment is sent as Bangkok time and both lists are read again', async ({ page }) => {
  await open(page, { applications: [UNSET] })
  const sent = await writes(page)
  await expect(detail(page)).toContainText('รอนัดสัมภาษณ์')
  await detail(page).getByLabel('วันที่').fill('2026-12-18')
  await detail(page).getByLabel('เวลา').fill('13:30')
  await detail(page).getByLabel('สถานที่หรือลิงก์ออนไลน์').fill('ห้อง 401')
  const again = reread(page)
  await action(page, 'บันทึกและส่งอีเมล').click()
  await again
  expect(sent).toEqual([
    {
      method: 'PATCH',
      path: `/staffs/applications/${UNSET.application_id}/interview`,
      body: { interview_at: '2026-12-18T13:30:00+07:00', interview_location: 'ห้อง 401' },
    },
  ])
})

test('an appointment with a missing part is not sent', async ({ page }) => {
  await open(page, { applications: [UNSET] })
  const sent = await writes(page)
  await detail(page).getByLabel('วันที่').fill('2026-12-18')
  await action(page, 'บันทึกและส่งอีเมล').click()
  await expect(detail(page)).toContainText('กรอกวันที่ เวลา และสถานที่ให้ครบ')
  expect(sent).toEqual([])
})

test('each step is open only where the status allows it', async ({ page }) => {
  await open(page)
  const closed = async (name: string) => expect(action(page, name)).toBeDisabled()
  const ready = async (name: string) => expect(action(page, name)).toBeEnabled()

  await select(page, 'ภูมิ ใจดี')
  for (const name of ['บันทึกและส่งอีเมล', 'ไม่ผ่านสัมภาษณ์', 'ผ่านสัมภาษณ์']) await ready(name)
  for (const name of ['บริษัทไม่รับ', 'เสนอที่ฝึก']) await closed(name)

  await select(page, 'ชูใจ สายบุญ')
  for (const name of ['บันทึกและส่งอีเมล', 'ไม่ผ่านสัมภาษณ์', 'ผ่านสัมภาษณ์']) await closed(name)
  for (const name of ['บริษัทไม่รับ', 'เสนอที่ฝึก']) await ready(name)

  // An offer can still be taken back; a failed interview offers nothing but the step back.
  await select(page, 'มานี รักเรียน')
  for (const name of ['บันทึกและส่งอีเมล', 'ไม่ผ่านสัมภาษณ์', 'ผ่านสัมภาษณ์', 'เสนอที่ฝึก']) await closed(name)
  await ready('บริษัทไม่รับ')
  await ready('ถอยสถานะ')

  await select(page, 'ปิติ มีสุข')
  for (const name of ['บันทึกและส่งอีเมล', 'ไม่ผ่านสัมภาษณ์', 'ผ่านสัมภาษณ์', 'บริษัทไม่รับ', 'เสนอที่ฝึก']) await closed(name)
  await ready('ถอยสถานะ')

  await select(page, 'ชูใจ สายบุญ')
  await ready('ถอยสถานะ')
  await select(page, 'ภูมิ ใจดี')
  await expect(action(page, 'ถอยสถานะ')).toHaveCount(0)
})

test('an application closed because the position filled cannot be stepped back', async ({ page }) => {
  await open(page, { applications: [application(4, 'ปิติ มีสุข', 'interview_rejected', { closed_reason: 'position_full' })] })
  await select(page, 'ปิติ มีสุข')
  await expect(detail(page)).toBeVisible()
  await expect(action(page, 'ถอยสถานะ')).toHaveCount(0)
})

for (const [title, who, open_, confirm_, step, record] of [
  ['taking an offer back', 'มานี รักเรียน', 'บริษัทไม่รับ', 'ถอนข้อเสนอ', 'not-chosen', OFFERED],
  ['stepping a result back', 'ปิติ มีสุข', 'ถอยสถานะ', 'ถอยสถานะ', 'step-back', FAILED],
] as const) {
  test(`${title} needs a reason`, async ({ page }) => {
    await open(page)
    const sent = await writes(page)
    await select(page, who)
    await action(page, open_).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(who)
    await dialog.getByRole('button', { name: confirm_, exact: true }).click()
    await expect(dialog.getByRole('alert')).toContainText('กรอกเหตุผล')
    expect(sent).toEqual([])
    await dialog.getByRole('textbox').fill('  บริษัทแจ้งใหม่  ')
    const again = reread(page)
    await dialog.getByRole('button', { name: confirm_, exact: true }).click()
    await again
    await expect(dialog).toHaveCount(0)
    expect(sent).toEqual([
      { method: 'POST', path: `/staffs/applications/${record.application_id}/${step}`, body: { reason: 'บริษัทแจ้งใหม่' } },
    ])
  })
}

test('a refused correction keeps the typed reason', async ({ page }) => {
  await open(page)
  await writes(page, 409, { detail: { code: 'cannot_step_back', message: 'ถอยสถานะนี้ไม่ได้' } })
  await select(page, 'ปิติ มีสุข')
  await action(page, 'ถอยสถานะ').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ลงผลผิดคน')
  await dialog.getByRole('button', { name: 'ถอยสถานะ', exact: true }).click()
  await expect(module_(page).getByRole('alert')).toContainText('ถอยสถานะนี้ไม่ได้')
  await action(page, 'ถอยสถานะ').click()
  await expect(dialog.getByRole('textbox')).toHaveValue('ลงผลผิดคน')
})

test('a reason typed for one correction does not turn up in the other', async ({ page }) => {
  await open(page)
  await select(page, 'มานี รักเรียน')
  const dialog = page.getByRole('dialog')
  await action(page, 'บริษัทไม่รับ').click()
  await dialog.getByRole('textbox').fill('บริษัทถอนตัว')
  await dialog.getByRole('button', { name: 'ยกเลิก' }).click()
  await action(page, 'ถอยสถานะ').click()
  await expect(dialog.getByRole('textbox')).toHaveValue('')
})

test("the buttons have the guide's 10px corners", async ({ page }) => {
  await open(page)
  await expect(action(page, 'เสนอที่ฝึก')).toHaveCSS('border-top-left-radius', '10px')
})

test('a result, a choice and an offer each go to their own address', async ({ page }) => {
  await open(page)
  const sent = await writes(page)
  const act = async (who: string, name: string) => {
    await select(page, who)
    const again = reread(page)
    await action(page, name).click()
    await again
  }
  await act('ภูมิ ใจดี', 'ผ่านสัมภาษณ์')
  await act('ชูใจ สายบุญ', 'เสนอที่ฝึก')
  await act('ชูใจ สายบุญ', 'บริษัทไม่รับ')
  const at = (id: string, step: string) => `/staffs/applications/${id}/${step}`
  expect(sent).toEqual([
    { method: 'POST', path: at(PENDING.application_id, 'interview-result'), body: { passed: true } },
    { method: 'POST', path: at(PASSED.application_id, 'offer'), body: null },
    { method: 'POST', path: at(PASSED.application_id, 'not-chosen'), body: null },
  ])
})

test('a result without an appointment is confirmed first', async ({ page }) => {
  await open(page, { applications: [UNSET] })
  const sent = await writes(page)
  await action(page, 'ไม่ผ่านสัมภาษณ์').click()
  const confirm = page.getByRole('dialog')
  await expect(confirm).toContainText('ยังไม่มีนัดสัมภาษณ์')
  expect(sent).toEqual([])
  await confirm.getByRole('button', { name: 'ยกเลิก' }).click()
  await expect(confirm).toHaveCount(0)
  await action(page, 'ไม่ผ่านสัมภาษณ์').click()
  await confirm.getByRole('button', { name: 'บันทึกผล' }).click()
  await expect(confirm).toHaveCount(0)
  expect(sent).toEqual([
    { method: 'POST', path: `/staffs/applications/${UNSET.application_id}/interview-result`, body: { passed: false } },
  ])
})

test('no offer can be made once every place is taken, or when a position has no number', async ({ page }) => {
  await open(page, { positions: [position({ taken: 2 })] })
  await select(page, 'ชูใจ สายบุญ')
  await expect(card(page)).toContainText('รับแล้ว 2/2')
  await expect(action(page, 'เสนอที่ฝึก')).toBeDisabled()
  await expect(action(page, 'บริษัทไม่รับ')).toBeEnabled()

  await open(page, { positions: [position({ capacity: null, taken: 0 })] })
  await select(page, 'ชูใจ สายบุญ')
  await expect(card(page)).not.toContainText('/')
  await expect(detail(page)).toContainText('ตำแหน่งนี้ยังไม่ได้ระบุจำนวนรับ')
  await expect(action(page, 'เสนอที่ฝึก')).toBeDisabled()
})

test('a refusal is shown in the words of the server and the lists are read again', async ({ page }) => {
  await open(page)
  await writes(page, 409, { detail: { code: 'no_capacity', message: 'ตำแหน่งนี้ไม่มีที่ว่าง' } })
  await select(page, 'ชูใจ สายบุญ')
  const again = reread(page)
  await action(page, 'เสนอที่ฝึก').click()
  await again
  await expect(module_(page).getByRole('alert')).toContainText('ตำแหน่งนี้ไม่มีที่ว่าง')
})

test('staff are told to reach a student whose e-mail did not go out', async ({ page }) => {
  await open(page)
  await writes(page, 200, { ...PENDING, status: 'interview_passed', email_sent: false })
  await select(page, 'ภูมิ ใจดี')
  await action(page, 'ผ่านสัมภาษณ์').click()
  await expect(module_(page).getByRole('alert')).toContainText('ส่งอีเมลแจ้ง ภูมิ ใจดี ไม่สำเร็จ')
})

test('each position has its own card, and one that is not listed still shows its applicants', async ({ page }) => {
  const other = application(6, 'สมชาย ดีเด่น', 'pending_review', {
    position_id: 'p0000000-0000-4000-8000-000000000009',
    position_name: 'UX Intern',
  })
  await open(page, { applications: [PENDING, other] })
  await expect(card(page)).toContainText('ผู้สมัคร 1 คน')
  await expect(card(page, 'UX Intern')).toContainText('สมชาย ดีเด่น')
  await expect(card(page, 'UX Intern')).not.toContainText('รับแล้ว')
})

test('an empty queue says so', async ({ page }) => {
  await open(page, { applications: [] })
  await expect(module_(page)).toContainText('ยังไม่มีใบสมัคร')
})

for (const scheme of ['light', 'dark'] as const) {
  test(`the screen passes axe at 360px in ${scheme}`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem('cwie_theme', theme), scheme)
    await page.setViewportSize({ width: 360, height: 800 })
    await open(page)
    await select(page, 'ภูมิ ใจดี')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    const result = await new AxeBuilder({ page }).include('#staff-applications').analyze()
    expect(result.violations).toEqual([])
  })
}

// 4d (R32, R35): one student's dates before they confirm, and a placement that falls through.
const AHEAD = { start_date: '2099-06-01', end_date: '2099-10-30' }
const TO_CONFIRM = application(1, 'มานี รักเรียน', 'placement_offered', AHEAD)
const CONFIRMED = application(6, 'สมหญิง ตั้งใจ', 'confirmed', AHEAD)

test('the dates of one offer are changed and sent', async ({ page }) => {
  await open(page, { applications: [TO_CONFIRM] })
  const sent = await writes(page, 200, TO_CONFIRM)
  await detail(page).getByLabel('วันเริ่มฝึก').fill('2099-06-08')
  const again = reread(page)
  await action(page, 'บันทึกวัน').click()
  await again
  expect(sent).toEqual([
    {
      method: 'PATCH',
      path: `/staffs/applications/${TO_CONFIRM.application_id}/dates`,
      body: { start_date: '2099-06-08', end_date: '2099-10-30' },
    },
  ])
})

test('an end date before the start date is not sent', async ({ page }) => {
  await open(page, { applications: [TO_CONFIRM] })
  const sent = await writes(page)
  await detail(page).getByLabel('วันสิ้นสุด').fill('2099-05-01')
  await action(page, 'บันทึกวัน').click()
  await expect(detail(page).getByRole('alert')).toContainText('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม')
  expect(sent).toEqual([])
})

test('dates cannot be saved while one is empty', async ({ page }) => {
  await open(page, { applications: [application(1, 'มานี รักเรียน', 'placement_offered')] })
  await expect(action(page, 'บันทึกวัน')).toBeDisabled()
})

test('cancelling a placement needs a reason, then sends it', async ({ page }) => {
  await open(page, { applications: [CONFIRMED] })
  await select(page, 'สมหญิง ตั้งใจ')
  const sent = await writes(page, 200, { ...CONFIRMED, status: 'withdrawn', email_sent: false })
  await expect(detail(page).getByLabel('วันเริ่มฝึก')).toBeDisabled()
  await action(page, 'ยกเลิกที่ฝึก').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('สมหญิง ตั้งใจ')
  await dialog.getByRole('button', { name: 'ยกเลิกที่ฝึก', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('กรอกเหตุผล')
  expect(sent).toEqual([])
  await dialog.getByRole('textbox').fill('  บริษัทปิดโครงการ  ')
  const again = reread(page)
  await dialog.getByRole('button', { name: 'ยกเลิกที่ฝึก', exact: true }).click()
  await again
  await expect(dialog).toHaveCount(0)
  await expect(module_(page).getByRole('alert')).toContainText('ส่งอีเมลแจ้ง สมหญิง ตั้งใจ ไม่สำเร็จ')
  expect(sent).toEqual([
    {
      method: 'POST',
      path: `/staffs/applications/${CONFIRMED.application_id}/cancel-placement`,
      body: { reason: 'บริษัทปิดโครงการ' },
    },
  ])
})

test('a refused cancellation keeps the typed reason', async ({ page }) => {
  await open(page, { applications: [CONFIRMED] })
  await select(page, 'สมหญิง ตั้งใจ')
  await writes(page, 409, { detail: { code: 'already_started', message: 'เริ่มฝึกแล้ว ยกเลิกไม่ได้' } })
  await action(page, 'ยกเลิกที่ฝึก').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('บริษัทปิดโครงการ')
  await dialog.getByRole('button', { name: 'ยกเลิกที่ฝึก', exact: true }).click()
  await expect(module_(page).getByRole('alert')).toContainText('เริ่มฝึกแล้ว ยกเลิกไม่ได้')
  await action(page, 'ยกเลิกที่ฝึก').click()
  await expect(dialog.getByRole('textbox')).toHaveValue('บริษัทปิดโครงการ')
})

test('a placement that has started cannot be cancelled', async ({ page }) => {
  const started = application(6, 'สมหญิง ตั้งใจ', 'confirmed', { start_date: '2026-01-05', end_date: '2099-10-30' })
  await open(page, { applications: [started] })
  await select(page, 'สมหญิง ตั้งใจ')
  await expect(action(page, 'ยกเลิกที่ฝึก')).toBeDisabled()
  await expect(detail(page)).toContainText('เริ่มฝึกแล้ว ยกเลิกไม่ได้')
})

test('the placement controls pass axe at 360px in dark', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cwie_theme', 'dark'))
  await page.setViewportSize({ width: 360, height: 800 })
  await open(page, { applications: [CONFIRMED] })
  await select(page, 'สมหญิง ตั้งใจ')
  await action(page, 'ยกเลิกที่ฝึก').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  // Waits for the dialog's fade, which axe would read as low contrast.
  await page.waitForTimeout(500)
  const result = await new AxeBuilder({ page }).include('[role="dialog"]').include('#staff-applications').analyze()
  expect(result.violations).toEqual([])
})
