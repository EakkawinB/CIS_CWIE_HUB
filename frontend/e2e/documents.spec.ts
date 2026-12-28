import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { corsFor, reply, signedInAs, stubApi } from './helpers'

// Module 5 (R12, R38). The screens are not in docs/ui-guide.html; Night approved the sketches.
test.use({ timezoneId: 'America/New_York' })

const SENT = '2026-12-18T03:00:00Z'
const LINK = { download_url: 'http://localhost:8000/signed/file.pdf' }

const staffRow = (extra: object = {}) => ({
  document_id: 'd1', student_name: 'ภูมิ ใจดี', student_code: '6704062611234', type_name: 'หนังสือส่งตัว',
  status: 'submitted', uploaded_at: SENT, review_comment: null, reviewed_at: null, can_undo: false, ...extra,
})

const type = (extra: object = {}) => ({
  document_type_id: 't1', name: 'หนังสือส่งตัว', description: 'ลงลายมือชื่อ', kind: 'upload', is_required: true,
  is_active: true, template_name: null, ...extra,
})

const item = (id: string, name: string, extra: object = {}) => ({
  document_type_id: id, name, description: null, kind: 'upload', is_required: true, template_name: null,
  document: null, ...extra,
})

const limit = { window: { is_open: false, opens_at: null, closes_at: null }, rules: {}, max_upload_mb: 7 }

interface Sent { method: string; path: string; body: string }

/** Records every write and answers it with the next of `answers` (the last one repeats). */
async function writes(page: Page, ...answers: { status?: number; json: unknown }[]) {
  const sent: Sent[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
    const request = route.request()
    if (!['POST', 'PATCH', 'DELETE'].includes(request.method())) return route.fallback()
    const answer = answers[Math.min(sent.length, answers.length - 1)] ?? { json: {} }
    sent.push({ method: request.method(), path: new URL(request.url()).pathname, body: request.postData() ?? '' })
    return route.fulfill({ status: answer.status ?? 200, json: answer.json, headers: corsFor(route) })
  })
  return sent
}

const opened = (page: Page) =>
  page.evaluate(() => (window as unknown as { opened: string[] }).opened)

async function spyOpen(page: Page) {
  await page.addInitScript(() => {
    const urls: string[] = []
    Object.assign(window, { opened: urls, open: (url: string) => void urls.push(url) })
  })
}

const refusal = (code: string, message: string) => ({ status: 409, json: { detail: { code, message } } })

async function staff(page: Page, replies: Record<string, unknown> = {}) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/student-documents': [staffRow()],
    '/staffs/student-documents/d1/download': LINK,
    '/staffs/document-types': [type()],
    '/public/registration': limit,
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
    '/companies': [], '/positions': [], '/job-fields': [],
    ...replies,
  })
  await page.goto('/staff?tab=documents')
}

const review = (page: Page) => page.getByRole('region', { name: 'เอกสารที่นักศึกษาส่ง' })
const types = (page: Page) => page.getByRole('region', { name: 'ชนิดเอกสาร' })
// The toast is a dialog too: only the modal one is meant.
const dialog = (page: Page) => page.locator('[aria-modal="true"]')

test('staff open a file and approve exactly the upload they saw', async ({ page }) => {
  await spyOpen(page)
  await staff(page)
  const sent = await writes(page, { json: staffRow({ status: 'approved' }) })
  await review(page).getByRole('button', { name: 'เปิดไฟล์' }).click()
  await expect.poll(() => opened(page)).toEqual([LINK.download_url])
  await review(page).getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0].path).toBe('/staffs/student-documents/d1/approve')
  expect(JSON.parse(sent[0].body)).toEqual({ uploaded_at: SENT })
})

test('a refused send-back keeps the dialog and the reason', async ({ page }) => {
  await staff(page)
  const sent = await writes(page, { status: 500, json: { detail: 'down' } }, { json: staffRow({ status: 'rejected' }) })
  await review(page).getByRole('button', { name: 'ส่งกลับแก้ไข' }).click()
  await dialog(page).getByRole('textbox', { name: 'เหตุผล' }).fill('ลายเซ็นไม่ครบ')
  await dialog(page).getByRole('button', { name: 'ส่งกลับแก้ไข' }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('ดำเนินการไม่สำเร็จ')
  await expect(dialog(page).getByRole('textbox', { name: 'เหตุผล' })).toHaveValue('ลายเซ็นไม่ครบ')
  await dialog(page).getByRole('button', { name: 'ส่งกลับแก้ไข' }).click()
  await expect(dialog(page)).toBeHidden()
  expect(JSON.parse(sent[1].body)).toEqual({ uploaded_at: SENT, reason: 'ลายเซ็นไม่ครบ' })
})

test('the other views ask for their own list', async ({ page }) => {
  await staff(page)
  const asked = page.waitForRequest((request) => request.url().includes('/staffs/student-documents?status=approved'))
  await review(page).getByRole('button', { name: 'อนุมัติแล้ว' }).click()
  await asked
})

test('a template that will not upload leaves the new type open for another try', async ({ page }) => {
  await staff(page, { '/staffs/document-types': [] })
  const made = type({ document_type_id: 't9', name: 'ใบตอบรับ', description: null })
  const sent = await writes(
    page,
    { status: 201, json: made },
    { status: 422, json: { detail: { code: 'file', message: 'แนบได้เฉพาะ PDF, DOCX หรือ XLSX' } } },
    { json: made }
  )
  await types(page).getByRole('button', { name: 'เพิ่มชนิดเอกสาร' }).click()
  await expect(dialog(page)).toContainText('ไม่เกิน 7 MB')
  await dialog(page).getByRole('textbox', { name: 'ชื่อเอกสาร' }).fill('ใบตอบรับ')
  await dialog(page).locator('input[type=file]').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-') })
  await dialog(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('แนบได้เฉพาะ')
  await dialog(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect.poll(() => sent.map((s) => `${s.method} ${s.path}`)).toEqual([
    'POST /staffs/document-types',
    'POST /staffs/document-types/t9/template',
    'PATCH /staffs/document-types/t9',
    'POST /staffs/document-types/t9/template',
  ])
})

test('a list that fails to load offers to try again, and warns of nothing', async ({ page }) => {
  await staff(page, { '/staffs/document-types': reply({ detail: 'down' }, 500) })
  await expect(types(page).getByRole('alert')).toContainText('โหลดข้อมูลไม่สำเร็จ')
  await expect(types(page)).not.toContainText('ยังไม่มีเอกสารบังคับ')
  const again = page.waitForRequest((request) => request.url().endsWith('/staffs/document-types'))
  await types(page).getByRole('button', { name: 'ลองใหม่' }).click()
  await again
})

const profile = { id: 1, student_id: '6704062611234', email: 'student@email.kmutnb.ac.th', first_name: 'ภูมิ', last_name: 'ใจดี', major: 'CS' }

const offer = {
  application_id: 'a1', student_id: 1, position_id: 'p1', position_name: 'Frontend Intern', company_name: 'บริษัท ตัวอย่าง',
  status: 'placement_offered', closed_reason: null, interview_at: null, interview_location: null,
  start_date: '2027-06-01', end_date: '2027-10-01', applied_at: SENT, created_at: SENT, updated_at: SENT,
}

const company = {
  company_id: 'c1', company_name: 'บริษัท ตัวอย่าง', province: 'กรุงเทพมหานคร', status: 'active',
  positions: [{ position_id: 'p2', position_name: 'Data Intern', status: 'open', capacity: 2, salary: null }],
}

const RESUME = { id: 1, document_type: 'resume', status: 'uploaded', uploaded_at: SENT }

async function student(page: Page, tab: string, replies: Record<string, unknown> = {}) {
  signedInAs(page, 'student')
  await stubApi(page, {
    '/students/me': profile, '/students/me/advisor': {}, '/students/me/timesheets': [], '/documents/me': [],
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/me/company-proposals': [], '/me/company-proposals/job-fields': [],
    '/companies/browse': [company],
    '/public/registration': limit,
    '/matching/me': { active_applications: [], internship: null, application_history: [], confirm_enabled: true },
    '/me/documents': {
      items: [
        item('t1', 'หนังสือส่งตัว', { document: { document_id: 'd1', status: 'rejected', uploaded_at: SENT, review_comment: 'ลายเซ็นไม่ครบ', reviewed_at: SENT } }),
        item('t2', 'ใบลงเวลา', { kind: 'template', is_required: false, template_name: 'timesheet.xlsx' }),
      ],
      missing_required: 1,
    },
    '/me/documents/d1/download': LINK,
    '/me/document-types/t2/template': LINK,
    ...replies,
  })
  await page.goto(`/student?tab=${tab}`)
}

const mine = (page: Page) => page.getByRole('region', { name: 'เอกสารก่อนฝึก' })
const row = (page: Page, name: string) => mine(page).getByRole('listitem').filter({ hasText: name })
const pdf = { name: 'letter.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }

test('a student sends a file again and reads why it came back', async ({ page }) => {
  await spyOpen(page)
  await student(page, 'documents')
  await expect(mine(page)).toContainText('เหลือ 1 ฉบับ')
  await expect(mine(page)).toContainText('ไม่เกิน 7 MB')
  await expect(row(page, 'หนังสือส่งตัว')).toContainText('ลายเซ็นไม่ครบ')
  await row(page, 'หนังสือส่งตัว').getByRole('button', { name: 'เปิดไฟล์ที่ส่ง' }).click()
  await row(page, 'ใบลงเวลา').getByRole('button', { name: 'ดาวน์โหลดแม่แบบ' }).click()
  await expect.poll(() => opened(page)).toEqual([LINK.download_url, LINK.download_url])
  const sent = await writes(page, { status: 201, json: {} })
  const again = page.waitForRequest((request) => request.url().endsWith('/me/documents') && request.method() === 'GET')
  await row(page, 'หนังสือส่งตัว').locator('input[type=file]').setInputFiles(pdf)
  await again
  expect(sent[0].path).toBe('/me/documents/t1')
})

test('a refused upload says why', async ({ page }) => {
  await student(page, 'documents')
  await expect(mine(page)).toContainText('เหลือ 1 ฉบับ')
  await writes(page, { status: 422, json: { detail: { code: 'file', message: 'แนบได้เฉพาะ PDF, JPG หรือ PNG' } } })
  await row(page, 'หนังสือส่งตัว').locator('input[type=file]').setInputFiles(pdf)
  await expect(mine(page).getByRole('alert')).toContainText('แนบได้เฉพาะ')
})

const matching = (extra: object) => ({
  active_applications: [], internship: null, application_history: [offer], confirm_enabled: true, ...extra,
})
const offerCard = (page: Page) => page.getByRole('region', { name: /^ยืนยันฝึกที่/ })

test('an offer cannot be confirmed while documents are missing', async ({ page }) => {
  await student(page, 'matching', { '/matching/me': matching({ documents_set_up: true, missing_documents: ['หนังสือส่งตัว'] }) })
  await expect(offerCard(page)).toContainText('เอกสารที่ยังไม่อนุมัติ: หนังสือส่งตัว')
  await expect(offerCard(page).getByRole('button', { name: 'ยืนยันที่ฝึก' })).toBeDisabled()
  await offerCard(page).getByRole('button', { name: 'ไปหน้าเอกสาร' }).click()
  await expect(mine(page)).toBeVisible()
})

test('an offer says so when the department has listed no document', async ({ page }) => {
  await student(page, 'matching', { '/matching/me': matching({ documents_set_up: false, missing_documents: [] }) })
  await expect(offerCard(page)).toContainText('ภาควิชายังไม่ได้กำหนดเอกสารก่อนฝึก')
  await expect(offerCard(page).getByRole('button', { name: 'ยืนยันที่ฝึก' })).toBeDisabled()
  await expect(offerCard(page).getByRole('button', { name: 'ไปหน้าเอกสาร' })).toHaveCount(0)
})

test('an offer with every document approved can be confirmed', async ({ page }) => {
  await student(page, 'matching', { '/matching/me': matching({ documents_set_up: true, missing_documents: [] }) })
  await expect(offerCard(page).getByRole('button', { name: 'ยืนยันที่ฝึก' })).toBeEnabled()
})

async function applyDialog(page: Page, replies: Record<string, unknown> = {}) {
  await student(page, 'companies', replies)
  await page.locator('#student-companies-module').getByRole('button', { name: 'สมัคร', exact: true }).click()
  await expect(dialog(page)).toContainText('สมัคร Data Intern')
}

test('the profile resume goes with the application by default', async ({ page }) => {
  await applyDialog(page, { '/documents/resume/me': RESUME })
  const sent = await writes(page, { status: 201, json: {} })
  await expect(dialog(page).getByRole('radio', { name: 'ใช้ Resume ในโปรไฟล์' })).toBeChecked()
  await dialog(page).getByRole('button', { name: 'ส่งใบสมัคร' }).click()
  await expect(dialog(page)).toBeHidden()
  expect(sent[0].path).toBe('/applications')
  expect(JSON.parse(sent[0].body)).toEqual({ position_id: 'p2', use_profile_resume: true })
})

test('with no profile resume the choice is none, or a file of its own', async ({ page }) => {
  await applyDialog(page)
  const sent = await writes(page, { status: 201, json: {} })
  await expect(dialog(page).getByRole('radio', { name: 'ไม่แนบ' })).toBeVisible()
  await expect(dialog(page).getByRole('radio', { name: 'ใช้ Resume ในโปรไฟล์' })).toHaveCount(0)
  await expect(dialog(page).getByRole('radio', { name: 'ไม่แนบ' })).toBeChecked()
  await dialog(page).getByRole('radio', { name: /แนบไฟล์อื่น/ }).check()
  await expect(dialog(page).getByRole('button', { name: 'ส่งใบสมัคร' })).toBeDisabled()
  await dialog(page).locator('input[type=file]').setInputFiles(pdf)
  await dialog(page).getByRole('button', { name: 'ส่งใบสมัคร' }).click()
  await expect(dialog(page)).toBeHidden()
  expect(sent[0].path).toBe('/applications/with-resume')
  expect(sent[0].body).toContain('p2')
})

test('a refused application stays in the dialog', async ({ page }) => {
  await applyDialog(page)
  await writes(page, refusal('limit_reached', 'สมัครพร้อมกันได้ครบจำนวนแล้ว'))
  await dialog(page).getByRole('button', { name: 'ส่งใบสมัคร' }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('สมัครพร้อมกันได้ครบจำนวนแล้ว')
})

test('a resume that is turned away says why, in the dialog', async ({ page }) => {
  await applyDialog(page)
  await writes(page, { status: 400, json: { detail: { code: 'file', message: 'ไฟล์ Resume ต้องมีขนาดไม่เกิน 7 MB' } } })
  await dialog(page).getByRole('radio', { name: /แนบไฟล์อื่น/ }).check()
  await dialog(page).locator('input[type=file]').setInputFiles(pdf)
  await dialog(page).getByRole('button', { name: 'ส่งใบสมัคร' }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('ต้องมีขนาดไม่เกิน 7 MB')
})

const home = (page: Page) => page.locator('#student-dashboard-overview')

test('the home page counts what is left and shows what came back', async ({ page }) => {
  await student(page, 'dashboard')
  await expect(home(page).getByRole('button', { name: /^เอกสาร/ })).toContainText('เหลือ 1 ฉบับ')
  await expect(home(page)).toContainText('หนังสือส่งตัว')
  await expect(home(page)).toContainText('ขอแก้ไข')
  // A template is only downloaded, so it has no status to show.
  await expect(home(page)).not.toContainText('ใบลงเวลา')
})

test('the home page says when no document has been listed', async ({ page }) => {
  await student(page, 'dashboard', { '/me/documents': { items: [], missing_required: 0 } })
  await expect(home(page)).toContainText('ภาควิชายังไม่ได้กำหนดเอกสาร')
})

test('staff open the resume of an application that has one', async ({ page }) => {
  await spyOpen(page)
  const application = (id: string, name: string, has_resume: boolean) => ({
    ...offer, application_id: id, student_name: name, student_code: '6704062611234', status: 'pending_review', has_resume,
    rejection_reason: null, email_sent: null,
  })
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: [application('a1', 'ภูมิ ใจดี', true), application('a2', 'ปลา ทองดี', false)], total: 2, page: 1, page_size: 100 },
    '/staffs/applications/a1/resume': LINK,
    '/staffs/advisor-assignments': [], '/staffs/advisor-assignments/eligible-students': [],
    '/companies': [], '/positions': [], '/job-fields': [],
  })
  await page.goto('/staff?tab=user-management')
  await page.getByRole('button', { name: 'เปิด Resume ของใบสมัคร' }).click()
  await expect.poll(() => opened(page)).toEqual([LINK.download_url])
  await page.getByRole('button', { name: 'ปลา ทองดี' }).click()
  await expect(page.getByRole('button', { name: 'เปิด Resume ของใบสมัคร' })).toHaveCount(0)
})

for (const scheme of ['light', 'dark'] as const) {
  test(`the document screens pass axe at 360px in ${scheme}`, async ({ page }) => {
    await page.addInitScript((theme) => localStorage.setItem('cwie_theme', theme), scheme)
    await page.setViewportSize({ width: 360, height: 800 })
    const clean = async (selector: string) => {
      // Axe reads colours as they are on screen: let the dialog finish popping in.
      await page.locator(selector).evaluate((node) => Promise.all(node.getAnimations({ subtree: true }).map((a) => a.finished)))
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
      expect((await new AxeBuilder({ page }).include(selector).analyze()).violations).toEqual([])
    }
    await student(page, 'documents')
    await expect(mine(page)).toContainText('เหลือ 1 ฉบับ')
    await clean('#student-documents-module')
    await student(page, 'companies')
    await page.locator('#student-companies-module').getByRole('button', { name: 'สมัคร', exact: true }).click()
    await clean('[aria-modal="true"]')
    await staff(page)
    await expect(review(page)).toContainText('ภูมิ ใจดี')
    await clean('#staff-documents-module')
    await types(page).getByRole('button', { name: 'เพิ่มชนิดเอกสาร' }).click()
    await clean('[aria-modal="true"]')
  })
}
