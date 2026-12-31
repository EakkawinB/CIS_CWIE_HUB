import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, corsFor, fadedIn, reply, signedInAs, stubApi } from './helpers'

// Module 7 (R10, R12, R40). The guide draws only the advisor's table; the rest follows the sketches Night approved.
test.use({ timezoneId: 'America/New_York' })

// Wed 20 Jan 2027 10:00 in Bangkok: 15 Jan is over, 3 Feb and 22 Feb are still to come.
const NOW = '2027-01-20T03:00:00Z'
const UPDATED = '2027-01-02T03:00:00.123456Z'
const PLACE = 'ห้องประชุม บริษัท ตัวอย่าง'

const visit = (extra: object = {}) => ({
  visit_id: 'v1', round_no: 1, status: 'scheduled', visit_at: '2027-02-03T06:00:00Z', location: PLACE,
  waiting_new_date: false, acknowledged_at: null, reschedule_reason: null, reschedule_requested_at: null,
  reschedule_answered_at: null, outside_window_reason: null, findings: null, mentor_notes: null,
  student_progress: null, submitted_at: null, author_name: null, files: [], updated_at: UPDATED,
  email_failed: false, locked: false, can_request: true, ...extra,
})
const done = (extra: object = {}) =>
  visit({
    status: 'completed', visit_at: '2027-01-15T06:00:00Z', submitted_at: '2027-01-16T03:00:00Z',
    author_name: 'สมศรี ตัวอย่าง', findings: 'ทำหน้า dashboard ได้ตามแผน', student_progress: 'สื่อสารกับทีมดีขึ้น',
    files: [{ file_id: 'f1', file_name: 'บันทึกการนิเทศ.pdf' }], locked: true, can_request: false, ...extra,
  })
const second = (extra: object = {}) =>
  visit({ visit_id: 'v2', round_no: 2, visit_at: '2027-02-22T03:00:00Z', ...extra })
const rounds = (one: object | null = null, two: object | null = null) => [
  { round_no: 1, window_starts_on: '2027-01-05', window_ends_on: '2027-01-31', visit: one },
  { round_no: 2, window_starts_on: null, window_ends_on: null, visit: two },
]
const placed = (extra: object = {}) => ({
  internship_id: 'i1', student_id: 1, student_code: '6704062611234', student_name: 'ภูมิ ใจดี',
  company_name: 'บริษัท ตัวอย่าง', start_date: '2026-11-09', end_date: '2027-03-12', complete: false,
  writable: true, advisor_name: 'สมศรี ตัวอย่าง', student_email: '6704062611234@email.kmutnb.ac.th',
  student_phone: '081-000-0000', rounds: rounds(), ...extra,
})
const other = (id: number, name: string, extra: object = {}) =>
  placed({ internship_id: `i${id}`, student_id: id, student_code: `670406261000${id}`, student_name: name, ...extra })

interface Sent { method: string; path: string; body: string }

/** Records every write and answers it with the next of `answers` (the last one repeats). */
async function writes(page: Page, ...answers: { status?: number; json?: unknown }[]) {
  const sent: Sent[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
    const request = route.request()
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) return route.fallback()
    const answer = answers[Math.min(sent.length, answers.length - 1)] ?? {}
    sent.push({ method: request.method(), path: new URL(request.url()).pathname, body: request.postData() ?? '' })
    if (answer.status === 204) return route.fulfill({ status: 204, headers: corsFor(route) })
    return route.fulfill({ status: answer.status ?? 200, json: answer.json ?? {}, headers: corsFor(route) })
  })
  return sent
}
const paths = (sent: Sent[]) => sent.map((s) => `${s.method} ${s.path}`)
const bodies = (sent: Sent[]) => sent.map((s) => JSON.parse(s.body))

async function at(page: Page) {
  await page.clock.setFixedTime(new Date(NOW))
}

async function advisor(page: Page, data: unknown) {
  await at(page)
  signedInAs(page, 'advisor')
  await stubApi(page, {
    '/advisors/me': { advisor_id: 'a1', first_name: 'สมศรี', last_name: 'ตัวอย่าง' },
    '/advisors/me/students': [],
    '/advisors/me/visits': data,
    '/advisors/me/visit-files/f1': { download_url: 'http://localhost:8000/signed/visit.pdf' },
  })
  await page.goto('/advisor?tab=coop-visit')
}

async function student(page: Page, data: unknown) {
  await at(page)
  signedInAs(page)
  await stubApi(page, {
    '/students/me': { id: 1, student_id: '6704062611234', email: 'student@email.kmutnb.ac.th', first_name: 'ภูมิ', last_name: 'ใจดี' },
    '/students/me/advisor': {},
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/companies/browse': [],
    '/students/me/visits': data,
  })
  await page.goto('/student')
}
const mine = (one: object | null, two: object | null = null, extra: object = {}) => ({
  advisor_name: 'สมศรี ตัวอย่าง', advisor_email: 'somsri@sci.kmutnb.ac.th', complete: false,
  rounds: [{ round_no: 1, visit: one }, { round_no: 2, visit: two }], ...extra,
})

async function accessible(page: Page) {
  await fadedIn(page)
  const found = await new AxeBuilder({ page }).include('main').analyze()
  expect(found.violations).toEqual([])
}

const dialog = (page: Page) => page.locator('[aria-modal="true"]')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const round = (page: Page, number: number) => page.getByRole('region', { name: `รอบที่ ${number}`, exact: true })
const open = (page: Page, name = 'ภูมิ ใจดี') => button(page, name).click()

async function english(page: Page) {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))
  await page.setViewportSize({ width: 360, height: 780 })
}

/** Nothing pushes the page sideways. */
const fits = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

const refusal = (code: string) => ({ status: 409, json: { detail: { code, message: 'ข้อความภาษาไทย' } } })

test.describe('advisor', () => {
  const LIST = [
    placed({ rounds: rounds(done(), second()) }),
    other(2, 'มานี รักเรียน', { rounds: rounds(visit({ waiting_new_date: true })) }),
    other(3, 'ต้น ตัวอย่าง'),
    other(4, 'ใบเตย ตัวอย่าง', { rounds: rounds(visit({ visit_at: '2027-01-15T06:00:00Z' })) }),
  ]

  test('lists every student with the state of both rounds', async ({ page }) => {
    const errors = collectPageErrors(page)
    await advisor(page, LIST)

    const cells = (name: string) => page.getByRole('row', { name: new RegExp(name) }).getByRole('cell')
    await expect(cells('ภูมิ')).toHaveText(['ภูมิ ใจดี', 'เสร็จ', '22 ก.พ.'])
    await expect(cells('มานี')).toHaveText(['มานี รักเรียน', 'รอนัดใหม่', 'ยังไม่นัด'])
    await expect(cells('ต้น')).toHaveText(['ต้น ตัวอย่าง', 'ยังไม่นัด', '–'])
    await expect(cells('ใบเตย')).toHaveText(['ใบเตย ตัวอย่าง', 'รอรายงาน', 'ยังไม่นัด'])
    await accessible(page)
    expect(errors).toEqual([])
  })

  test('schedules in Bangkok time and asks why when the date is outside the round window', async ({ page }) => {
    await advisor(page, [placed({ writable: false }), ...LIST.slice(2)])
    const sent = await writes(page, { status: 201, json: visit() })

    await button(page, 'นัดนิเทศ').click()
    // A finished placement is not offered.
    await expect(dialog(page).getByLabel('นักศึกษา').locator('option')).toHaveText([
      'ต้น ตัวอย่าง · บริษัท ตัวอย่าง',
      'ใบเตย ตัวอย่าง · บริษัท ตัวอย่าง',
    ])
    await expect(dialog(page).getByLabel(/^รอบ/).locator('option')).toHaveText(['รอบที่ 1'])

    await dialog(page).getByLabel('วันที่').fill('2027-02-03')
    await dialog(page).getByLabel('เวลา').fill('13:00')
    await dialog(page).getByLabel('สถานที่หรือลิงก์ออนไลน์').fill(PLACE)
    await expect(dialog(page).getByText('อยู่นอกช่วงรอบที่ 1 (5 – 31 ม.ค. 2570)')).toBeVisible()
    await expect(dialog(page).getByText('นักศึกษาและพี่เลี้ยงจะได้อีเมล')).toBeVisible()
    await button(page, 'บันทึกนัด').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('กรุณาระบุเหตุผล')

    await dialog(page).getByLabel('เหตุผลที่นัดนอกช่วง').fill('บริษัทสะดวกต้นกุมภาพันธ์')
    // Another date needs its own reason.
    await dialog(page).getByLabel('วันที่').fill('2027-02-04')
    await expect(dialog(page).getByLabel('เหตุผลที่นัดนอกช่วง')).toHaveValue('')
    await dialog(page).getByLabel('เหตุผลที่นัดนอกช่วง').fill('บริษัทสะดวกต้นกุมภาพันธ์')
    await button(page, 'บันทึกนัด').click()

    await expect(dialog(page)).toHaveCount(0)
    expect(paths(sent)).toEqual(['POST /advisors/me/internships/i3/visits'])
    expect(bodies(sent)).toEqual([
      { round_no: 1, visit_at: '2027-02-04T13:00:00+07:00', location: PLACE, outside_window_reason: 'บริษัทสะดวกต้นกุมภาพันธ์' },
    ])
  })

  test('is readable in English on a phone, refusals included', async ({ page }) => {
    await english(page)
    await advisor(page, [placed()])
    await writes(page, refusal('already_scheduled'))
    await expect(page.getByRole('heading', { name: 'Visits' })).toBeVisible()
    await fits(page)

    await button(page, 'Schedule a visit').click()
    await dialog(page).getByLabel('Date', { exact: true }).fill('2027-01-28')
    await dialog(page).getByLabel('Time', { exact: true }).fill('09:30')
    await dialog(page).getByLabel('Place or online link').fill(PLACE)
    await button(page, 'Save the visit').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('This round is already scheduled')
    await fits(page)
  })

  test('shows a refusal in the dialog', async ({ page }) => {
    await advisor(page, [placed()])
    await writes(page, { status: 409, json: { detail: { code: 'already_scheduled', message: 'รอบนี้นัดไว้แล้ว' } } })

    await button(page, 'นัดนิเทศ').click()
    await dialog(page).getByLabel('วันที่').fill('2027-01-28')
    await dialog(page).getByLabel('เวลา').fill('09:30')
    await dialog(page).getByLabel('สถานที่หรือลิงก์ออนไลน์').fill(PLACE)
    await button(page, 'บันทึกนัด').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('รอบนี้นัดไว้แล้ว')
  })

  const ASKED = {
    reschedule_reason: 'ตรงกับวันสอบกลางภาค', reschedule_requested_at: '2027-01-18T03:00:00Z', waiting_new_date: true,
  }

  test('answers a reschedule request with the same date', async ({ page }) => {
    await advisor(page, [placed({ rounds: rounds(done(), second(ASKED)) })])
    const sent = await writes(page, { json: second() })
    await open(page)

    await expect(page.getByText('บริษัท ตัวอย่าง · 9 พ.ย. 2569 – 12 มี.ค. 2570 · 6704062611234@email.kmutnb.ac.th · 081-000-0000')).toBeVisible()
    await expect(round(page, 1)).toContainText('15 ม.ค. 2570 13:00 น.')
    await expect(round(page, 2)).toContainText('นักศึกษาขอเลื่อน')
    await expect(round(page, 2)).toContainText('ตรงกับวันสอบกลางภาค')
    await accessible(page)
    await button(page, 'ใช้วันเดิม').click()
    await expect.poll(() => paths(sent)).toEqual(['POST /advisors/me/visits/v2/keep-date'])
    // Sent back exactly as it came: a re-formatted stamp would count as someone else's change.
    expect(bodies(sent)).toEqual([{ updated_at: UPDATED }])
  })

  test('answers a reschedule request with a new date, which has to differ', async ({ page }) => {
    await advisor(page, [placed({ rounds: rounds(done(), second(ASKED)) })])
    const sent = await writes(page, { json: second() })
    await open(page)

    await button(page, 'เลือกวันใหม่').click()
    await expect(dialog(page).getByRole('heading', { name: 'แก้นัดรอบที่ 2' })).toBeVisible()
    await expect(dialog(page).getByLabel('วันที่')).toHaveValue('2027-02-22')
    await expect(dialog(page).getByLabel('เวลา')).toHaveValue('10:00')
    await button(page, 'บันทึกนัด').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('เลือกวันหรือเวลาใหม่')

    await dialog(page).getByLabel('เวลา').fill('14:00')
    await button(page, 'บันทึกนัด').click()
    await expect.poll(() => paths(sent)).toEqual(['PATCH /advisors/me/visits/v2'])
    expect(bodies(sent)).toEqual([{ visit_at: '2027-02-22T14:00:00+07:00', location: PLACE, updated_at: UPDATED }])
  })

  test('cancels an appointment with a reason', async ({ page }) => {
    await advisor(page, [placed({ rounds: rounds(done(), second({ acknowledged_at: '2027-01-18T03:00:00Z' })) })])
    const sent = await writes(page, { json: second({ status: 'cancelled' }) })
    await open(page)

    await expect(round(page, 2)).toContainText('นัดแล้ว')
    await expect(round(page, 2)).toContainText('นักศึกษารับทราบแล้ว')
    await button(page, 'ยกเลิกนัด').click()
    await expect(dialog(page)).toContainText('นักศึกษาและพี่เลี้ยงจะได้อีเมลว่านัดถูกยกเลิก (ไม่ส่งเหตุผล)')
    await dialog(page).getByRole('button', { name: 'ยกเลิกนัด', exact: true }).click()
    await expect(dialog(page).getByRole('alert')).toHaveText('กรุณาระบุเหตุผล')
    await dialog(page).getByLabel('เหตุผล').fill('อาจารย์ติดประชุม')
    await dialog(page).getByRole('button', { name: 'ยกเลิกนัด', exact: true }).click()
    await expect.poll(() => paths(sent)).toEqual(['POST /advisors/me/visits/v2/cancel'])
    expect(bodies(sent)).toEqual([{ reason: 'อาจารย์ติดประชุม', updated_at: UPDATED }])
  })

  test('a reopened report can only be rewritten, and a moved placement only rescheduled', async ({ page }) => {
    await advisor(page, [
      placed({ rounds: rounds(done({ status: 'scheduled' }), second({ waiting_new_date: true })) }),
    ])
    await open(page)

    await expect(round(page, 1)).toContainText('เจ้าหน้าที่ภาควิชาเปิดรายงานให้แก้ แก้แล้วส่งอีกครั้ง')
    await expect(round(page, 1).getByRole('button')).toHaveText(['เขียนรายงาน'])
    await expect(round(page, 2)).toContainText('วันนัดอยู่นอกช่วงฝึก')
    await expect(round(page, 2).getByRole('button')).toHaveText(['ยกเลิกนัด', 'แก้นัด'])
    await accessible(page)
  })

  test('a finished placement keeps only the report', async ({ page }) => {
    await advisor(page, [placed({ writable: false, rounds: rounds(visit({ visit_at: '2027-01-15T06:00:00Z' })) })])
    await open(page)
    await expect(round(page, 1).getByRole('button')).toHaveText(['เขียนรายงาน'])
    await expect(round(page, 2).getByRole('button')).toHaveCount(0)
  })

  test('saves a draft and attaches files without losing the text', async ({ page }) => {
    await advisor(page, [placed({ rounds: rounds(visit()) })])
    const sent = await writes(
      page,
      { status: 201, json: { file_id: 'f2', file_name: 'note.pdf' } },
      { json: visit({ findings: 'พบ', updated_at: '2027-01-20T03:00:00.000001Z' }) },
      { status: 204 },
    )
    await open(page)
    await button(page, 'เขียนรายงาน').click()

    await expect(page.getByRole('heading', { name: 'รายงานนิเทศ รอบ 1' })).toBeVisible()
    await expect(page.getByText('ส่งได้หลังถึงเวลานัด')).toBeVisible()
    await expect(button(page, 'ส่งรายงาน')).toBeDisabled()
    await page.getByLabel('สิ่งที่พบ').fill('พบ')
    await page.getByLabel('ไฟล์แนบ', { exact: true }).setInputFiles({ name: 'note.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
    await expect(page.getByText('note.pdf')).toBeVisible()
    await expect(page.getByLabel('สิ่งที่พบ')).toHaveValue('พบ')
    await accessible(page)

    await button(page, 'บันทึกร่าง').click()
    await expect.poll(() => sent.length).toBe(2)
    await button(page, 'ลบ · note.pdf').click()
    await expect(page.getByText('note.pdf')).toHaveCount(0)
    await expect(page.getByLabel('สิ่งที่พบ')).toHaveValue('พบ')
    expect(paths(sent)).toEqual([
      'POST /advisors/me/visits/v1/files',
      'PUT /advisors/me/visits/v1/report',
      'DELETE /advisors/me/visits/v1/files/f2',
    ])
    expect(JSON.parse(sent[1].body)).toEqual({ findings: 'พบ', mentor_notes: '', student_progress: '' })
  })

  test('never reopens a report from the list it had before the save', async ({ page }) => {
    await advisor(page, [])
    // A flag, not a counter: React reads twice on mount while developing.
    let saved = false
    await page.route(/:8000\/advisors\/me\/visits$/, async (route) => {
      if (saved) await new Promise((resolve) => setTimeout(resolve, 800))
      const list = [placed({ rounds: rounds(visit(saved ? { findings: 'พบ' } : {})) })]
      await route.fulfill({ json: list, headers: corsFor(route) })
    })
    await page.reload()
    await writes(page, { json: visit({ findings: 'พบ' }) })
    await open(page)
    await button(page, 'เขียนรายงาน').click()
    await page.getByLabel('สิ่งที่พบ').fill('พบ')
    await button(page, 'บันทึกร่าง').click()
    await expect(page.getByText('บันทึกร่างแล้ว')).toBeVisible()

    saved = true
    await page.getByRole('main').getByRole('button', { name: 'การนิเทศ', exact: true }).click()
    await button(page, 'เขียนรายงาน').click()
    await expect(page.getByLabel('สิ่งที่พบ')).toHaveValue('พบ')
  })

  test('lets the report go once the appointment time passes with the form open', async ({ page }) => {
    await advisor(page, [placed({ rounds: rounds(visit({ visit_at: '2027-01-20T03:00:04Z' })) })])
    await open(page)
    await button(page, 'เขียนรายงาน').click()
    await expect(button(page, 'ส่งรายงาน')).toBeDisabled()

    await page.clock.setFixedTime(new Date('2027-01-20T03:05:00Z'))
    await expect(button(page, 'ส่งรายงาน')).toBeEnabled()
    await expect(page.getByText('ส่งได้หลังถึงเวลานัด')).toHaveCount(0)
  })

  test('sends the report after a confirmation and then shows it read only', async ({ page }) => {
    await advisor(page, [placed({ rounds: rounds(visit({ visit_at: '2027-01-15T06:00:00Z' })) })])
    const sent = await writes(page, { json: done({ findings: 'พบ', student_progress: 'ดี', mentor_notes: null }) })
    await open(page)
    await button(page, 'เขียนรายงาน').click()

    await button(page, 'ส่งรายงาน').click()
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('กรอกสิ่งที่พบและความก้าวหน้าของนักศึกษาก่อนส่ง')
    await page.getByLabel('สิ่งที่พบ').fill('พบ')
    await page.getByLabel('ความก้าวหน้าของนักศึกษา').fill('ดี')
    await button(page, 'ส่งรายงาน').click()
    await expect(dialog(page)).toContainText('ส่งแล้วแก้ไม่ได้ และรอบนี้จะนับว่าเสร็จ')
    await dialog(page).getByRole('button', { name: 'ส่งรายงาน', exact: true }).click()

    await expect(page.getByText('ส่งแล้ว 16 ม.ค. 2570 · สมศรี ตัวอย่าง')).toBeVisible()
    await expect(page.getByText('ต้องการแก้ ติดต่อเจ้าหน้าที่ภาควิชา')).toBeVisible()
    await expect(page.getByRole('textbox')).toHaveCount(0)
    expect(paths(sent)).toEqual(['POST /advisors/me/visits/v1/report/submit'])
    await accessible(page)
  })

  test('says so when nobody has a placement, and offers to retry a failed load', async ({ page }) => {
    await advisor(page, [])
    await expect(page.getByText('ยังไม่มีนักศึกษาที่ยืนยันที่ฝึก')).toBeVisible()
    await expect(button(page, 'นัดนิเทศ')).toBeDisabled()

    await advisor(page, reply({ detail: 'boom' }, 500))
    await expect(page.getByText('โหลดข้อมูลไม่สำเร็จ')).toBeVisible()
    await expect(button(page, 'ลองใหม่')).toBeVisible()
  })
})

test.describe('student', () => {
  const card = (page: Page) => page.locator('#student-visit-card')

  test('sees the appointment and acknowledges it', async ({ page }) => {
    const errors = collectPageErrors(page)
    await student(page, mine(visit()))
    const sent = await writes(page, { json: visit({ acknowledged_at: NOW }) })

    await expect(card(page)).toContainText('อาจารย์ที่ปรึกษา: สมศรี ตัวอย่าง · somsri@sci.kmutnb.ac.th')
    await expect(card(page)).toContainText('รอบที่ 1 · 3 ก.พ. 2570 13:00 น.')
    await expect(card(page)).toContainText(PLACE)
    await expect(card(page)).toContainText('ยังไม่นัด')
    await accessible(page)
    await button(page, 'รับทราบ').click()
    await expect.poll(() => paths(sent)).toEqual(['POST /students/me/visits/v1/acknowledge'])
    expect(bodies(sent)).toEqual([{ visit_at: '2027-02-03T06:00:00Z', location: PLACE }])
    expect(errors).toEqual([])
  })

  test('asks once for another date, with a reason', async ({ page }) => {
    await student(page, mine(visit({ acknowledged_at: NOW })))
    const sent = await writes(page, { json: visit() })

    await expect(card(page)).toContainText('รับทราบแล้ว')
    await expect(button(page, 'รับทราบ')).toHaveCount(0)
    await button(page, 'ขอเลื่อน').click()
    await expect(dialog(page)).toContainText('ขอได้ครั้งเดียวต่อรอบ อาจารย์เป็นผู้เลือกวันใหม่')
    await button(page, 'ส่งคำขอ').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('กรุณาระบุเหตุผล')
    await dialog(page).getByLabel('เหตุผล').fill('ติดสอบ')
    await button(page, 'ส่งคำขอ').click()
    await expect.poll(() => paths(sent)).toEqual(['POST /students/me/visits/v1/reschedule-request'])
    expect(bodies(sent)).toEqual([{ visit_at: '2027-02-03T06:00:00Z', location: PLACE, reason: 'ติดสอบ' }])
  })

  const STATES: [string, object, string[], string[]][] = [
    ['waiting for the advisor', { waiting_new_date: true, can_request: false, reschedule_requested_at: NOW },
      ['รอนัดใหม่', 'ส่งคำขอเลื่อนแล้ว รออาจารย์ตอบ'], []],
    ['answered with the same date', { reschedule_requested_at: NOW, reschedule_answered_at: NOW, acknowledged_at: NOW, can_request: false },
      ['อาจารย์ตอบคำขอเลื่อนแล้ว กรุณาตรวจวันนัด', 'รับทราบแล้ว'], []],
    ['answered with a new date', { reschedule_requested_at: NOW, reschedule_answered_at: NOW, can_request: false },
      ['อาจารย์ตอบคำขอเลื่อนแล้ว กรุณาตรวจวันนัด'], ['รับทราบ']],
    ['moved out of the placement', { waiting_new_date: true }, ['วันนัดอยู่นอกช่วงฝึก รออาจารย์นัดใหม่'], []],
    ['past without a report', { visit_at: '2027-01-15T06:00:00Z', can_request: false }, ['รอรายงาน'], []],
  ]
  for (const [name, extra, texts, buttons] of STATES) {
    test(`an appointment ${name}`, async ({ page }) => {
      await student(page, mine(visit(extra)))
      for (const text of texts) await expect(card(page)).toContainText(text)
      await expect(card(page).getByRole('button')).toHaveText(buttons)
    })
  }

  test('is readable in English on a phone, refusals included', async ({ page }) => {
    await english(page)
    await student(page, mine(visit()))
    await writes(page, refusal('too_late'))
    await expect(card(page)).toContainText('Co-op visits')
    await fits(page)

    await card(page).getByRole('button', { name: 'Ask to move' }).click()
    await dialog(page).getByLabel('Reason').fill('Exam day')
    await button(page, 'Send request').click()
    await expect(dialog(page).getByRole('alert')).toHaveText('The appointment time has passed, so it cannot be moved')
    await fits(page)
  })

  test('both rounds done', async ({ page }) => {
    await student(page, mine(done(), done({ visit_id: 'v2', round_no: 2, visit_at: '2027-01-18T06:00:00Z' }), { complete: true }))
    await expect(card(page)).toContainText('การนิเทศ · ครบ 2 รอบ')
    await expect(card(page)).toContainText('รอบที่ 2 · 18 ม.ค. 2570')
    await expect(card(page).getByRole('button')).toHaveCount(0)
    // No report text reaches the student.
    await expect(card(page)).not.toContainText('ทำหน้า dashboard')
  })

  test('has no card before there is a placement', async ({ page }) => {
    await student(page, { advisor_name: null, advisor_email: null, complete: false, rounds: [] })
    await expect(page.getByText('ความพร้อมก่อนเริ่มหลักสูตร')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
  })

  test('keeps the home page when visits fail to load', async ({ page }) => {
    await student(page, reply({ detail: 'boom' }, 500))
    await expect(page.getByText('ความพร้อมก่อนเริ่มหลักสูตร')).toBeVisible()
    await expect(card(page)).toContainText('โหลดข้อมูลไม่สำเร็จ')
  })
})

async function mentor(page: Page) {
  await at(page)
  signedInAs(page, 'mentor')
  await stubApi(page, {
    '/mentors/me': { mentor_id: 'm1', first_name: 'ปลา', last_name: 'พี่เลี้ยง', company_name: 'บริษัท ตัวอย่าง' },
    '/mentors/me/students': [],
    '/mentors/me/evaluations': [],
    '/mentors/me/timesheets': [],
    '/mentors/me/visits': [placed({ rounds: [{ round_no: 1, visit: visit() }, { round_no: 2, visit: null }] })],
  })
  await page.goto('/mentor')
}

test("a mentor's card is readable in English on a phone", async ({ page }) => {
  await english(page)
  await mentor(page)
  const card = page.locator('#mentor-visit-card')
  await expect(card).toContainText("Advisor's visits")
  await expect(card).toContainText('Round 1')
  await fits(page)
})

test('a mentor sees when and where, never the report', async ({ page }) => {
  await mentor(page)
  const card = page.locator('#mentor-visit-card')
  await expect(card).toContainText('การนิเทศของอาจารย์')
  await expect(card).toContainText('ภูมิ ใจดี · สมศรี ตัวอย่าง')
  await expect(card).toContainText('รอบที่ 1 · 3 ก.พ. 2570 13:00 น.')
  await expect(card).toContainText(PLACE)
  await expect(card).toContainText('ยังไม่นัด')
  await expect(card.getByRole('button')).toHaveCount(0)
  await accessible(page)
})

test.describe('department staff', () => {
  const WINDOWS = { round1_starts_on: '2027-01-05', round1_ends_on: '2027-01-31', round2_starts_on: null, round2_ends_on: null }

  async function staff(page: Page, tab: string, windows: unknown = WINDOWS, visits?: unknown) {
    await at(page)
    signedInAs(page, 'staff')
    await stubApi(page, {
      '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
      '/staffs/application-settings': { max_concurrent_applications: null },
      '/staffs/hours-settings': { min_total_hours: null },
      '/staffs/advisor-settings': { advisor_student_quota: null },
      '/staffs/registration-window': { opens_on: null, closes_on: null, thresholds_set: true },
      '/staffs/visit-settings': windows,
      '/staffs/visits': visits ?? [placed({ rounds: rounds(done({ outside_window_reason: 'บริษัทสะดวกวันนั้น' }), second()) })],
      '/staffs/visit-files/f1': { download_url: 'http://localhost:8000/signed/visit.pdf' },
      '/staffs/advisor-assignments': [],
      '/staffs/advisor-assignments/eligible-students': [],
      '/companies': [], '/positions': [], '/job-fields': [],
    })
    await page.goto(`/staff?tab=${tab}`)
  }

  test('reads a sent report and reopens it with a reason', async ({ page }) => {
    await staff(page, 'visits')
    const sent = await writes(page, { json: done({ status: 'scheduled' }) })

    const cells = page.getByRole('row', { name: /ภูมิ/ }).getByRole('cell')
    await expect(cells).toHaveText(['ภูมิ ใจดี', 'สมศรี ตัวอย่าง', 'เสร็จ', '22 ก.พ.'])
    await open(page)
    await expect(round(page, 1)).toContainText('ส่งแล้ว 16 ม.ค. 2570 โดย สมศรี ตัวอย่าง')
    await expect(round(page, 1)).toContainText('นัดนอกช่วง: บริษัทสะดวกวันนั้น')
    await expect(round(page, 1)).toContainText('ทำหน้า dashboard ได้ตามแผน')
    await expect(round(page, 2)).toContainText('22 ก.พ. 2570 10:00 น.')
    await accessible(page)

    await button(page, 'เปิดใหม่').click()
    await expect(dialog(page)).toContainText('รอบนี้จะไม่นับว่าเสร็จ จนกว่าอาจารย์ส่งอีกครั้ง')
    await dialog(page).getByRole('button', { name: 'เปิดใหม่', exact: true }).click()
    await expect(dialog(page).getByRole('alert')).toHaveText('กรุณาระบุเหตุผล')
    await dialog(page).getByLabel('เหตุผล').fill('รายงานผิดคน')
    await dialog(page).getByRole('button', { name: 'เปิดใหม่', exact: true }).click()
    await expect.poll(() => paths(sent)).toEqual(['POST /staffs/visits/v1/reopen'])
    expect(bodies(sent)).toEqual([{ reason: 'รายงานผิดคน' }])
  })

  test('does not call a reopened report sent', async ({ page }) => {
    // The advisor may already be rewriting it: what is shown need not be what was sent.
    await staff(page, 'visits', WINDOWS, [placed({ rounds: rounds(done({ status: 'scheduled', locked: false })) })])
    await open(page)
    await expect(round(page, 1)).toContainText('ทำหน้า dashboard ได้ตามแผน')
    await expect(round(page, 1)).not.toContainText('ส่งแล้ว')
    await expect(round(page, 1).getByRole('button', { name: 'เปิดใหม่' })).toHaveCount(0)
  })

  test('is readable in English on a phone', async ({ page }) => {
    await english(page)
    await staff(page, 'visits')
    await expect(page.getByRole('heading', { name: 'Visits' })).toBeVisible()
    await open(page)
    await expect(page.getByRole('region', { name: 'Round 1' })).toContainText('Outside the window')
    await fits(page)

    await staff(page, 'settings')
    await expect(page.getByRole('region', { name: 'Visit rounds' }).getByLabel('Start date')).toHaveCount(2)
    await fits(page)
  })

  test('sets the round windows, both dates or neither', async ({ page }) => {
    await staff(page, 'settings')
    const sent = await writes(page, { json: WINDOWS })

    const section = page.getByRole('region', { name: 'ช่วงนิเทศ' })
    const starts = section.getByLabel('วันเริ่ม')
    const ends = section.getByLabel('วันสิ้นสุด')
    await expect(starts.nth(0)).toHaveValue('2027-01-05')
    await expect(section).toContainText('5 ม.ค. 2570')

    await starts.nth(1).fill('2027-02-20')
    await section.getByRole('button', { name: 'บันทึก', exact: true }).click()
    await expect(section.getByRole('alert')).toHaveText('กรอกวันเริ่มและวันสิ้นสุดให้ครบทั้งสองช่อง')
    await ends.nth(1).fill('2027-02-01')
    await section.getByRole('button', { name: 'บันทึก', exact: true }).click()
    await expect(section.getByRole('alert')).toHaveText('วันสิ้นสุดต้องไม่ก่อนวันเริ่ม')
    await ends.nth(1).fill('2027-02-28')
    await section.getByRole('button', { name: 'บันทึก', exact: true }).click()
    await expect.poll(() => paths(sent)).toEqual(['PUT /staffs/visit-settings'])
    expect(bodies(sent)).toEqual([{ ...WINDOWS, round2_starts_on: '2027-02-20', round2_ends_on: '2027-02-28' }])
  })
})
