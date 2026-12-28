import { expect, test, type Page } from '@playwright/test'
import { corsFor, signedInAs, stubApi } from './helpers'

// docs/ui-guide.html "คำขอลงทะเบียน (เจ้าหน้าที่ภาควิชา)" and page p-round.
const ITEM = {
  registration_id: 'f0000000-0000-4000-8000-000000000001',
  student_code: '6704062611234',
  first_name: 'ภูมิ',
  last_name: 'ใจดี',
  gpax: 3.42,
  earned_credits: 96,
  auto_check_passed: true,
  checks: [
    { rule: 'min_earned_credits', passed: true, value: 96, limit: 78 },
    { rule: 'min_gpax', passed: true, value: 3.42, limit: 2.25 },
  ],
  submitted_at: '2026-09-02T03:00:00Z',
  email: 's6704062611234@email.kmutnb.ac.th',
  roster: { first_name: 'ภูมิ', last_name: 'ใจดี', email: 's6704062611234@email.kmutnb.ac.th' },
  warnings: [],
  blocked: null,
}
const FAILING = {
  ...ITEM,
  registration_id: 'f0000000-0000-4000-8000-000000000002',
  student_code: '6704062611877',
  first_name: 'ก้อง',
  last_name: 'มีสุข',
  gpax: 2.18,
  earned_credits: 74,
  auto_check_passed: false,
  email: 's6704062611877@email.kmutnb.ac.th',
  roster: { first_name: 'ก้อง', last_name: 'มีสุข', email: 's6704062611877@email.kmutnb.ac.th' },
  checks: [
    { rule: 'min_earned_credits', passed: false, value: 74, limit: 78 },
    { rule: 'min_gpax', passed: false, value: 2.18, limit: 2.25 },
  ],
}
const STAFF_PAGE = {
  '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
  '/staffs/advisor-assignments': [],
  '/staffs/advisor-assignments/eligible-students': [],
  '/staffs/advisor-assignments/active-advisors': [],
  '/companies': [],
  '/positions': [],
}
const queue = (items: unknown[]) => ({ items, total: items.length })

/** Answers one API path per method, ahead of the general stub. */
async function answer(page: Page, path: string, handler: (method: string) => { status?: number; json: unknown }) {
  await page.route(`**:8000${path}`, (route) => {
    const method = route.request().method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: corsFor(route) })
    const { status = 200, json } = handler(method)
    return route.fulfill({ status, json, headers: corsFor(route) })
  })
}

async function openQueue(page: Page, items: unknown[] = [ITEM, FAILING]) {
  signedInAs(page, 'staff')
  await stubApi(page, { ...STAFF_PAGE, '/staffs/student-registrations': queue(items) })
  await page.goto('/staff?tab=students')
}

const row = (page: Page, code: string) => page.getByRole('row').filter({ hasText: code })

test('the queue shows each request with its check result and no bulk button', async ({ page }) => {
  await openQueue(page)
  await expect(page.getByRole('heading', { name: 'คำขอลงทะเบียน' })).toBeVisible()
  await expect(page.getByText('รออนุมัติ 2')).toBeVisible()
  await expect(row(page, '6704062611234')).toContainText('ภูมิ ใจดี')
  await expect(row(page, '6704062611234')).toContainText('ผ่าน')
  await expect(row(page, '6704062611877')).toContainText('ไม่ถึงเกณฑ์')
  await expect(row(page, '6704062611877')).toContainText('หน่วยกิต 74 ต่ำกว่า 78')
  await expect(row(page, '6704062611877')).toContainText('GPAX 2.18 ต่ำกว่า 2.25')
  await expect(page.getByRole('button', { name: /ทั้งหมด/ })).toHaveCount(0)
  await expect(page.getByText('ทุกคำขอมาที่นี่ ไม่ว่าระบบตรวจผ่านหรือไม่')).toBeVisible()
})

test('approving removes the request, and a failed e-mail is said out loud', async ({ page }) => {
  await openQueue(page, [ITEM])
  // the list is on screen before the next answer is swapped in
  await expect(row(page, '6704062611234')).toBeVisible()
  await answer(page, `/staffs/student-registrations/${ITEM.registration_id}/approve`, () => ({
    json: { status: 'approved', email_sent: false },
  }))
  await answer(page, '/staffs/student-registrations', () => ({ json: queue([]) }))
  await row(page, '6704062611234').getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'ส่งอีเมลแจ้งนักศึกษาไม่สำเร็จ' })).toContainText('ภูมิ ใจดี')
  await expect(page.getByText('ไม่มีคำขอที่รออนุมัติ')).toBeVisible()
})

test('rejecting asks for a reason before anything is sent', async ({ page }) => {
  await openQueue(page, [ITEM])
  const sent: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') sent.push(request.postDataJSON())
  })
  await answer(page, `/staffs/student-registrations/${ITEM.registration_id}/reject`, () => ({
    json: { status: 'rejected', email_sent: true },
  }))
  await row(page, '6704062611234').getByRole('button', { name: 'ไม่อนุมัติ' }).click()
  const dialog = page.getByRole('dialog', { name: 'ไม่อนุมัติคำขอลงทะเบียน' })
  await dialog.getByRole('button', { name: 'ไม่อนุมัติ' }).click()
  await expect(dialog.getByText('กรุณากรอกเหตุผล')).toBeVisible()
  expect(sent).toEqual([])
  await dialog.getByLabel('เหตุผล (ส่งให้นักศึกษาทางอีเมล)').fill('transcript ไม่ชัด')
  await dialog.getByRole('button', { name: 'ไม่อนุมัติ' }).click()
  await expect(dialog).toBeHidden()
  expect(sent).toEqual([{ reason: 'transcript ไม่ชัด' }])
})

test('the PDF link opens the signed file in a new tab', async ({ page, context }) => {
  await openQueue(page, [ITEM])
  await context.route('https://storage.example/**', (route) => route.fulfill({ contentType: 'text/plain', body: 'file' }))
  await answer(page, `/staffs/student-registrations/${ITEM.registration_id}/transcript`, () => ({
    json: { url: 'https://storage.example/signed' },
  }))
  const opened = context.waitForEvent('page')
  await row(page, '6704062611234').getByRole('button', { name: 'PDF' }).click()
  await (await opened).waitForURL('https://storage.example/signed')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 780 } })

  test('each request is a card with the same buttons', async ({ page }) => {
    await openQueue(page, [ITEM])
    const card = page.getByRole('article').filter({ hasText: '6704062611234' })
    await expect(card.getByRole('button', { name: 'อนุมัติ', exact: true })).toBeVisible()
    await expect(card.getByRole('button', { name: 'PDF' })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})

const WINDOW = { year_be: 2569, opens_on: null, closes_on: null, is_open: false, thresholds_set: true }

async function openSettings(page: Page, window_: unknown = WINDOW, limit: number | null = 3) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    ...STAFF_PAGE,
    '/staffs/registration-window': window_,
    '/staffs/application-settings': { max_concurrent_applications: limit },
  })
  await page.goto('/staff?tab=settings')
}

// The page has two save buttons: one per card.
const saveDays = (page: Page) =>
  page.locator('form').filter({ has: page.getByLabel('เปิดลงทะเบียน', { exact: true }) }).getByRole('button', { name: 'บันทึก', exact: true })
const limitCard = (page: Page) => page.getByRole('region', { name: 'การสมัครตำแหน่ง' })

test('staff set the registration days, shown in Thai with the Buddhist year', async ({ page }) => {
  await openSettings(page)
  await expect(page.getByRole('heading', { name: 'รอบสหกิจและช่วงเวลา' })).toBeVisible()
  const sent: unknown[] = []
  await answer(page, '/staffs/registration-window', (method) => {
    if (method === 'PUT') sent.push(1)
    return { json: { ...WINDOW, opens_on: '2026-09-01', closes_on: '2026-09-15' } }
  })
  await page.getByLabel('เปิดลงทะเบียน', { exact: true }).fill('2026-09-01')
  await page.getByLabel('ปิดลงทะเบียน', { exact: true }).fill('2026-09-15')
  await expect(page.getByText('1 ก.ย. 2569')).toBeVisible()
  const request = page.waitForRequest((r) => r.method() === 'PUT')
  await saveDays(page).click()
  expect((await request).postDataJSON()).toEqual({ opens_on: '2026-09-01', closes_on: '2026-09-15' })
  await expect(page.getByText('บันทึกช่วงเปิดรับลงทะเบียนแล้ว')).toBeVisible()
})

test('a closing day before the opening day is refused before sending', async ({ page }) => {
  await openSettings(page)
  await page.getByLabel('เปิดลงทะเบียน', { exact: true }).fill('2026-09-15')
  await page.getByLabel('ปิดลงทะเบียน', { exact: true }).fill('2026-09-01')
  await saveDays(page).click()
  await expect(page.getByRole('alert').filter({ hasText: 'วันปิดลงทะเบียนต้องไม่ก่อนวันเปิด' })).toBeVisible()
})

test('registration cannot be opened while a threshold is missing', async ({ page }) => {
  await openSettings(page, { ...WINDOW, thresholds_set: false })
  await expect(page.getByText('ยังไม่ได้ตั้งเกณฑ์ GPAX และหน่วยกิตขั้นต่ำ')).toBeVisible()
  await expect(saveDays(page)).toBeDisabled()
})

test('staff set or remove the limit on applications open at once', async ({ page }) => {
  await openSettings(page)
  const input = limitCard(page).getByLabel('จำนวนใบสมัครพร้อมกันสูงสุด')
  await expect(input).toHaveValue('3')
  await expect(limitCard(page)).toContainText('เว้นว่าง = ไม่จำกัด')
  const sent: unknown[] = []
  await page.route(/\/staffs\/application-settings$/, (route) => {
    if (route.request().method() !== 'PUT') return route.fallback()
    sent.push(route.request().postDataJSON())
    return route.fulfill({ status: 200, json: route.request().postDataJSON(), headers: corsFor(route) })
  })
  const save = limitCard(page).getByRole('button', { name: 'บันทึก', exact: true })

  for (const bad of ['0', '1.5', 'abc', '1001']) {
    await input.fill(bad)
    await save.click()
    await expect(limitCard(page).getByRole('alert')).toContainText('1–1000')
  }
  expect(sent).toEqual([])

  await input.fill('5')
  await save.click()
  await expect(page.getByText('บันทึกแล้ว', { exact: true })).toBeVisible()
  await input.fill('')
  await save.click()
  await expect.poll(() => sent).toEqual([{ max_concurrent_applications: 5 }, { max_concurrent_applications: null }])
})

test('a rejection that fails keeps the typed reason', async ({ page }) => {
  await openQueue(page)
  await answer(page, `/staffs/student-registrations/${ITEM.registration_id}/reject`, () => ({ status: 500, json: { detail: 'x' } }))
  await row(page, ITEM.student_code).getByRole('button', { name: 'ไม่อนุมัติ' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('textbox').fill('ไฟล์ไม่ชัด')
  await dialog.getByRole('button', { name: 'ไม่อนุมัติ' }).click()
  await expect(dialog.getByRole('alert')).toBeVisible()
  await expect(dialog.getByRole('textbox')).toHaveValue('ไฟล์ไม่ชัด')
})

test('the staff home page counts the requests waiting', async ({ page }) => {
  signedInAs(page, 'staff')
  await stubApi(page, { ...STAFF_PAGE, '/staffs/student-registrations': queue([ITEM, FAILING]) })
  await page.goto('/staff')
  await expect(page.locator('#staff-dashboard-overview')).toContainText('2 คำขอรอตรวจ')
})

const MISMATCH = { ...ITEM, first_name: 'ภูมิใจ', warnings: ['name_differs', 'email_not_id'] }

test('differences from the roster are shown, and approving them needs a second click', async ({ page }) => {
  await openQueue(page, [MISMATCH])
  const line = row(page, '6704062611234')
  await expect(line).toContainText('ชื่อไม่ตรงกับรายชื่อ')
  await expect(line).toContainText('รหัสในอีเมลไม่ตรงกับรหัสที่กรอก')
  await expect(line).toContainText('ในรายชื่อ: ภูมิ ใจดี')
  const sent: unknown[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST') sent.push(request.postDataJSON())
  })
  await answer(page, `/staffs/student-registrations/${ITEM.registration_id}/approve`, () => ({
    json: { status: 'approved', email_sent: true },
  }))
  await line.getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'ข้อมูลไม่ตรง ยืนยันการอนุมัติ' })
  await expect(dialog).toContainText('ชื่อไม่ตรงกับรายชื่อ')
  // The typed address is not used for a student the department already has.
  await expect(dialog).toContainText('อีเมลที่กรอกจะไม่ถูกใช้')
  expect(sent).toEqual([])
  await dialog.getByRole('button', { name: 'ยืนยันอนุมัติ' }).click()
  await expect(dialog).toBeHidden()
  expect(sent).toEqual([{ confirm: true }])
})

test('an ID that is on no roster is labelled and approved in one click', async ({ page }) => {
  await openQueue(page, [{ ...ITEM, roster: null, warnings: ['not_on_roster'] }])
  await expect(row(page, '6704062611234')).toContainText('ไม่อยู่ในรายชื่อ')
  await answer(page, `/staffs/student-registrations/${ITEM.registration_id}/approve`, () => ({
    json: { status: 'approved', email_sent: true },
  }))
  const request = page.waitForRequest((r) => r.method() === 'POST')
  await row(page, '6704062611234').getByRole('button', { name: 'อนุมัติ', exact: true }).click()
  expect((await request).postDataJSON()).toEqual({ confirm: false })
})

test('a request that cannot be approved can only be rejected', async ({ page }) => {
  await openQueue(page, [{ ...ITEM, blocked: 'email_in_use' }])
  const line = row(page, '6704062611234')
  await expect(line).toContainText('อีเมลนี้เป็นของบัญชีอื่น อนุมัติไม่ได้')
  await expect(line.getByRole('button', { name: 'อนุมัติ', exact: true })).toBeDisabled()
  await expect(line.getByRole('button', { name: 'ไม่อนุมัติ' })).toBeEnabled()
})
