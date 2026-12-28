import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, corsFor, reply, signedInAs, stubApi } from './helpers'

// docs/ui-guide.html pages p-assign, p-invites, p-mentor, p-accept.
test.use({ timezoneId: 'America/New_York' })

interface Sent {
  path: string
  body: Record<string, unknown> | null
}

/** Records every write and answers it from `answer`. */
async function writes(page: Page, answer: (path: string, body: Sent['body']) => { status?: number; json?: unknown } = () => ({})) {
  const sent: Sent[] = []
  await page.route(/\/\/(localhost|127\.0\.0\.1):8000\//, (route) => {
    const request = route.request()
    if (!['POST', 'PUT', 'PATCH'].includes(request.method())) return route.fallback()
    const path = new URL(request.url()).pathname
    const body = request.postDataJSON()
    sent.push({ path, body })
    const { status = 200, json = {} } = answer(path, body)
    return route.fulfill({ status, json: json as object, headers: corsFor(route) })
  })
  return sent
}

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

const violations = async (page: Page, include: string) =>
  (await new AxeBuilder({ page }).include(include).analyze()).violations

// -- staff: advisors ---------------------------------------------------------

const eligible = (id: number, name: string) => ({
  student_id: id,
  student_code: `67040626112${id}`,
  student_name: name,
  internship_id: `i-${id}`,
  company_name: 'บริษัท ตัวอย่าง',
  position_name: 'Intern',
  internship_status: 'placed',
  start_date: '2027-01-05',
  end_date: '2027-04-30',
})
const assigned = {
  assignment_id: 'as-1',
  student_id: 39,
  student_code: '6704062611239',
  student_name: 'ฟ้า รุ่งเรือง',
  advisor_id: 'ad-1',
  advisor_name: 'มาลี สุขใจ',
  company_name: '',
  position_name: '',
  internship_status: null,
  start_date: null,
  end_date: null,
  assigned_at: '2026-12-01T03:00:00Z',
}
const ADVISORS = [
  { advisor_id: 'ad-1', advisor_name: 'มาลี สุขใจ', department: null, student_count: 9, quota: 12 },
  { advisor_id: 'ad-2', advisor_name: 'วิชัย ดีงาม', department: null, student_count: 12, quota: 12 },
]

async function staff(page: Page, tab: string, replies: Record<string, unknown> = {}) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
    '/staffs/advisor-assignments': [assigned],
    '/staffs/advisor-assignments/eligible-students': [eligible(4, 'ภูมิ ใจดี'), eligible(5, 'กานต์ มณี')],
    '/staffs/advisor-assignments/active-advisors': ADVISORS,
    '/staffs/mentor-invitations': [],
    '/companies': [],
    '/positions': [],
    '/job-fields': [],
    ...replies,
  })
  await page.goto(`/staff?tab=${tab}`)
}

const advisorsTab = (page: Page) => page.locator('#staff-advisors-module')

test.describe('staff assign advisors', () => {
  test('two students at once, with each advisor’s load shown', async ({ page }) => {
    const errors = collectPageErrors(page)
    await staff(page, 'advisors')
    const sent = await writes(page)
    const tab = advisorsTab(page)

    // Whoever already has an advisor cannot be picked, placement or not.
    await expect(tab.getByRole('row').filter({ hasText: 'ฟ้า รุ่งเรือง' })).toContainText('มาลี สุขใจ')
    await expect(tab.getByRole('checkbox', { name: 'เลือก ฟ้า รุ่งเรือง' })).toHaveCount(0)

    await tab.getByRole('checkbox', { name: 'เลือก ภูมิ ใจดี' }).check()
    await tab.getByRole('checkbox', { name: 'เลือก กานต์ มณี' }).check()
    await expect(tab).toContainText('เลือก 2 รายการ')
    await tab.getByRole('button', { name: 'มอบหมายอาจารย์' }).click()

    const form = tab.getByRole('form', { name: 'มอบหมายอาจารย์ที่ปรึกษา' })
    await expect(form).toContainText('9 / 12')
    await expect(form).toContainText('12 / 12 เต็ม')
    await expect(form.getByRole('button', { name: 'มอบหมาย' })).toBeDisabled()
    expect(await violations(page, '#staff-advisors-module')).toEqual([])
    await form.getByRole('radio', { name: /มาลี สุขใจ/ }).check()
    await form.getByRole('button', { name: 'มอบหมาย' }).click()

    await expect(form).toBeHidden()
    expect(sent).toEqual([
      {
        path: '/staffs/advisor-assignments/bulk',
        body: { student_ids: [4, 5], advisor_id: 'ad-1', over_quota_confirmed: false },
      },
    ])
    expect(errors).toEqual([])
  })

  test('over the quota asks first, then assigns', async ({ page }) => {
    await staff(page, 'advisors')
    const sent = await writes(page, (_path, body) =>
      body?.over_quota_confirmed
        ? {}
        : { status: 409, json: { detail: { code: 'over_quota', message: 'เกินโควตา', student_count: 12, quota: 12, adding: 1 } } }
    )
    const tab = advisorsTab(page)
    await tab.getByRole('checkbox', { name: 'เลือก ภูมิ ใจดี' }).check()
    await tab.getByRole('button', { name: 'มอบหมายอาจารย์' }).click()
    await tab.getByRole('radio', { name: /วิชัย ดีงาม/ }).check()
    await tab.getByRole('button', { name: 'มอบหมาย', exact: true }).click()

    const box = page.getByRole('dialog', { name: 'อาจารย์ครบโควตา' })
    await expect(box).toContainText('วิชัย ดีงาม ดูแล 12 คน เท่าโควตา 12 คน มอบหมายต่อจะเป็น 13 คน')
    expect(await violations(page, '[role=dialog]')).toEqual([])
    await box.getByRole('button', { name: 'มอบหมายต่อ' }).click()

    await expect(box).toBeHidden()
    expect(sent.map((s) => s.body?.over_quota_confirmed)).toEqual([false, true])
  })

  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await staff(page, 'advisors')
    await page.getByRole('checkbox', { name: 'เลือก ภูมิ ใจดี' }).check()
    await page.getByRole('button', { name: 'มอบหมายอาจารย์' }).click()
    await noSidewaysScroll(page)
  })
})

// -- staff: invitations ------------------------------------------------------

const invitation = (id: string, mentor: string, status: string, extra: object = {}) => ({
  invitation_id: id,
  mentor_name: mentor,
  email: `${id}@example.co.th`,
  job_title: 'Dev',
  student_name: 'ภูมิ ใจดี',
  student_code: '6704062611234',
  company_name: 'บริษัท ตัวอย่าง',
  status,
  expires_at: null,
  resend_requested_at: null,
  assignment_id: null,
  email_sent: null,
  ...extra,
})
const INVITATIONS = [
  invitation('p', 'สมพร รักงาน', 'pending_review'),
  invitation('s', 'ดารา มีสุข', 'sent', { expires_at: '2026-12-20T03:00:00Z' }),
  invitation('a', 'วีระ ใจกล้า', 'accepted', { assignment_id: 'ma-1' }),
  invitation('e', 'กมล ดีเด่น', 'expired', { resend_requested_at: '2026-12-21T03:00:00Z' }),
]

const invitations = (page: Page) => page.locator('#staff-mentors-module')
const row = (page: Page, mentor: string) => invitations(page).getByRole('row').filter({ hasText: mentor })

test.describe('staff invite mentors', () => {
  test('each invitation shows where it stands and what may be done', async ({ page }) => {
    await staff(page, 'mentors', { '/staffs/mentor-invitations': INVITATIONS })
    await expect(row(page, 'สมพร')).toContainText('รอตรวจ')
    await expect(row(page, 'สมพร').getByRole('button')).toHaveText(['ยกเลิก', 'ส่งคำเชิญ'])
    await expect(row(page, 'ดารา')).toContainText('ส่งแล้ว · หมด 20 ธ.ค.')
    await expect(row(page, 'ดารา').getByRole('button')).toHaveText(['ยกเลิก'])
    await expect(row(page, 'วีระ')).toContainText('ตอบรับแล้ว')
    await expect(row(page, 'กมล')).toContainText('หมดอายุ')
    await expect(row(page, 'กมล').getByRole('button')).toHaveText(['ส่งใหม่'])
    expect(await violations(page, '#staff-mentors-module')).toEqual([])
  })

  test('sending says when the mail did not go out', async ({ page }) => {
    await staff(page, 'mentors', { '/staffs/mentor-invitations': INVITATIONS })
    const sent = await writes(page, () => ({ json: { ...INVITATIONS[0], email_sent: false } }))
    await row(page, 'สมพร').getByRole('button', { name: 'ส่งคำเชิญ' }).click()
    await expect(invitations(page).getByRole('alert')).toContainText('ส่งอีเมลไม่สำเร็จ')
    expect(sent.map((s) => s.path)).toEqual(['/staffs/mentor-invitations/p/send'])
  })

  test('withdrawing a sent invitation asks first, because the link stops working', async ({ page }) => {
    await staff(page, 'mentors', { '/staffs/mentor-invitations': INVITATIONS })
    const sent = await writes(page, () => ({ status: 204 }))
    const open = () => row(page, 'ดารา').getByRole('button', { name: 'ยกเลิก' }).click()
    const box = page.getByRole('dialog')
    await open()
    await expect(box).toContainText('ลิงก์ในอีเมลที่ส่งไปแล้วจะใช้ไม่ได้ทันที')
    expect(await violations(page, '[role=dialog]')).toEqual([])
    await box.getByRole('button', { name: 'กลับ' }).click()
    await expect(box).toHaveCount(0)
    expect(sent).toEqual([])
    await open()
    await box.getByRole('button', { name: 'ยกเลิกคำเชิญ' }).click()
    await expect.poll(() => sent.map((s) => s.path)).toEqual(['/staffs/mentor-invitations/s/cancel'])
  })

  test('cancelling and sending again call their own routes', async ({ page }) => {
    await staff(page, 'mentors', { '/staffs/mentor-invitations': INVITATIONS })
    const sent = await writes(page, () => ({ json: { ...INVITATIONS[3], email_sent: true } }))
    await row(page, 'สมพร').getByRole('button', { name: 'ยกเลิก' }).click()
    await expect.poll(() => sent.length).toBe(1)
    await row(page, 'กมล').getByRole('button', { name: 'ส่งใหม่' }).click()
    await expect.poll(() => sent.map((s) => s.path)).toEqual([
      '/staffs/mentor-invitations/p/cancel',
      '/staffs/mentor-invitations/e/send',
    ])
  })

  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await staff(page, 'mentors', { '/staffs/mentor-invitations': INVITATIONS })
    await expect(row(page, 'สมพร')).toBeVisible()
    await noSidewaysScroll(page)
  })
})

// -- staff: the controls the guide does not draw ------------------------------

const openChange = async (page: Page) => {
  await page.getByRole('button', { name: 'เปลี่ยน อาจารย์ของ ฟ้า รุ่งเรือง' }).click()
  const box = page.getByRole('dialog', { name: 'เปลี่ยนอาจารย์ที่ปรึกษา' })
  await box.getByLabel('อาจารย์คนใหม่').selectOption('ad-2')
  await box.getByLabel('เหตุผล').fill(' ลาศึกษาต่อ ')
  return box
}

test.describe('staff change what was assigned', () => {
  test('changing to a full advisor asks, then sends the confirmed flag', async ({ page }) => {
    await staff(page, 'advisors')
    const sent = await writes(page, (_path, body) =>
      body?.over_quota_confirmed
        ? {}
        : { status: 409, json: { detail: { code: 'over_quota', message: 'เกิน', student_count: 12, quota: 12, adding: 1 } } }
    )
    const box = await openChange(page)
    expect(await violations(page, '[role=dialog]')).toEqual([])
    await box.getByRole('button', { name: 'เปลี่ยนอาจารย์' }).click()
    const quota = page.getByRole('dialog', { name: 'อาจารย์ครบโควตา' })
    await expect(quota).toContainText('วิชัย ดีงาม ดูแล 12 คน เท่าโควตา 12 คน มอบหมายต่อจะเป็น 13 คน')
    await quota.getByRole('button', { name: 'มอบหมายต่อ' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(sent.map((s) => [s.path, s.body?.reason, s.body?.over_quota_confirmed])).toEqual([
      ['/staffs/advisor-assignments/as-1/change', 'ลาศึกษาต่อ', false],
      ['/staffs/advisor-assignments/as-1/change', 'ลาศึกษาต่อ', true],
    ])
  })

  test('a refused change says so and stays open', async ({ page }) => {
    await staff(page, 'advisors')
    await writes(page, () => ({ status: 409, json: { detail: 'This assignment is no longer current' } }))
    const box = await openChange(page)
    await box.getByRole('button', { name: 'เปลี่ยนอาจารย์' }).click()
    await expect(box.getByRole('alert')).toContainText('ข้อมูลเปลี่ยนไปแล้ว')
    await expect(box.getByRole('button', { name: 'เปลี่ยนอาจารย์' })).toBeEnabled()
  })

  test('ending a mentor needs a reason', async ({ page }) => {
    await staff(page, 'mentors', { '/staffs/mentor-invitations': INVITATIONS })
    const sent = await writes(page, () => ({ status: 204 }))
    await page.getByRole('button', { name: 'จบการดูแล' }).click()
    const box = page.getByRole('dialog')
    await expect(box.getByRole('button', { name: 'จบการดูแล' })).toBeDisabled()
    await box.getByLabel('เหตุผล').fill('ย้ายแผนก')
    await box.getByRole('button', { name: 'จบการดูแล' }).click()
    await expect(page.getByText('จบการดูแลแล้ว')).toBeVisible()
    expect(sent).toEqual([{ path: '/staffs/mentor-assignments/ma-1/end', body: { reason: 'ย้ายแผนก' } }])
  })

  test('the advisor quota is read and saved; empty turns the warning off', async ({ page }) => {
    await staff(page, 'settings', {
      '/staffs/advisor-assignments/settings': { advisor_student_quota: 12 },
      '/staffs/application-settings': { max_concurrent_applications: 3 },
    })
    const sent = await writes(page)
    const card = page.getByRole('region', { name: 'อาจารย์ที่ปรึกษา' })
    const box = card.getByLabel('จำนวนนักศึกษาสูงสุดต่ออาจารย์หนึ่งคน')
    await expect(box).toHaveValue('12')
    await box.fill('')
    await card.getByRole('button', { name: 'บันทึก', exact: true }).click()
    await expect.poll(() => sent).toEqual([
      { path: '/staffs/advisor-assignments/settings', body: { advisor_student_quota: null } },
    ])
  })
})

// -- student -----------------------------------------------------------------

async function student(page: Page, mentor: object) {
  signedInAs(page, 'student')
  await stubApi(page, {
    '/students/me': { id: 1, student_id: '6500000000001', email: 'student@email.kmutnb.ac.th', first_name: 'Test', last_name: 'Student', major: 'CS' },
    '/students/me/advisor': {},
    '/students/me/timesheets': [],
    '/documents/me': [],
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/companies/browse': [],
    '/me/company-proposals': [],
    '/me/company-proposals/job-fields': [],
    '/matching/me': { active_applications: [], internship: null, application_history: [] },
    '/students/me/mentor': mentor,
  })
  await page.goto('/student?tab=matching')
  await expect(page.getByRole('heading', { name: 'ยืนยันที่ฝึกและใบสมัคร' })).toBeVisible()
}

const card = (page: Page) => page.locator('#student-mentor')

test.describe('a student names their mentor', () => {
  test('no card before a placement', async ({ page }) => {
    await student(page, { eligible: false, mentor: null, invitation: null })
    await expect(page.getByText('ยังไม่มีใบสมัคร')).toBeVisible()
    await expect(card(page)).toHaveCount(0)
  })

  test('every field is needed, then it waits for review', async ({ page }) => {
    await student(page, { eligible: true, mentor: null, invitation: null })
    const details = { first_name: 'สมพร', last_name: 'รักงาน', job_title: 'Senior Developer', email: 'somporn@example.co.th' }
    const sent = await writes(page, () => ({
      status: 201,
      json: { eligible: true, mentor: null, invitation: { ...details, status: 'pending_review', expires_at: null } },
    }))
    await card(page).getByRole('button', { name: 'ส่งให้เจ้าหน้าที่ตรวจ' }).click()
    await expect(card(page).getByRole('alert')).toContainText('กรอกข้อมูลให้ครบ')
    expect(sent).toEqual([])

    await card(page).getByLabel('ชื่อ', { exact: true }).fill(' สมพร ')
    await card(page).getByLabel('นามสกุล').fill('รักงาน')
    await card(page).getByLabel('ตำแหน่ง').fill('Senior Developer')
    await card(page).getByLabel('อีเมล').fill('somporn@example.co.th')
    expect(await violations(page, '#student-mentor')).toEqual([])
    await card(page).getByRole('button', { name: 'ส่งให้เจ้าหน้าที่ตรวจ' }).click()

    await expect(card(page)).toContainText('รอตรวจ')
    await expect(card(page)).toContainText(details.email)
    await expect(card(page).getByRole('textbox')).toHaveCount(0)
    expect(sent).toEqual([{ path: '/students/me/mentor', body: details }])
  })

  test('an accepted mentor is shown, on a phone too', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    await student(page, { eligible: true, invitation: null, mentor: { name: 'สมพร รักงาน', job_title: 'Dev', email: 'somporn@example.co.th' } })
    await expect(card(page)).toContainText('พี่เลี้ยงตอบรับแล้ว')
    await noSidewaysScroll(page)
  })
})

// -- the emailed link --------------------------------------------------------

const OPEN = {
  state: 'open',
  mentor_name: 'สมพร รักงาน',
  email: 'somporn@example.co.th',
  student_name: 'ภูมิ ใจดี',
  student_code: '6704062611234',
  company_name: 'บริษัท ตัวอย่าง จำกัด',
  start_date: '2027-01-05',
  end_date: '2027-04-30',
  advisor_name: 'มาลี สุขใจ',
}

async function link(page: Page, view: object, answer: Parameters<typeof writes>[1] = () => ({}), hash = '#token=secret-token') {
  await stubApi(page, { '/public/otp-policy': { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 60 } })
  const sent = await writes(page, (path, body) =>
    path === '/public/mentor-invitations/view' ? { json: view } : answer(path, body)
  )
  await page.goto(`/mentor-invitation${hash}`)
  return sent
}

test.describe('the invitation link', () => {
  test('shows who and where, takes the token out of the address, and accepts only on the button', async ({ page }) => {
    const errors = collectPageErrors(page)
    let accepted = false
    const sent = await link(page, OPEN, () => {
      accepted = true
      signedInAs(page, 'mentor')
      return { json: { accepted: true, new_account: true } }
    })
    await expect(page.getByRole('heading', { name: 'ตอบรับเป็นพี่เลี้ยง' })).toBeVisible()
    await expect(page.getByRole('main')).toContainText('สวัสดี คุณสมพร รักงาน')
    await expect(page.getByRole('main')).toContainText('ภูมิ ใจดี · 6704062611234')
    await expect(page.getByRole('main')).toContainText('5 ม.ค. – 30 เม.ย. 2570')
    await expect(page).toHaveURL(/\/mentor-invitation$/)
    // Looking is all that opening does (the dev server runs effects twice).
    expect([...new Set(sent.map((s) => JSON.stringify(s)))]).toEqual([
      JSON.stringify({ path: '/public/mentor-invitations/view', body: { token: 'secret-token' } }),
    ])
    expect(accepted).toBe(false)
    expect(await violations(page, 'body')).toEqual([])

    // The session the server just set is what /auth/me answers from now on.
    await page.route(/:8000\/auth\/me$/, (route) =>
      route.fulfill({
        json: { user: { email: OPEN.email, role: 'mentor', active_role: 'mentor', roles: ['mentor'], profile_id: '9', permissions: [] } },
        headers: corsFor(route),
      })
    )
    await page.getByRole('button', { name: 'ตอบรับ', exact: true }).click()
    await expect(page).toHaveURL(/\/mentor$/)
    expect(sent.at(-1)).toEqual({ path: '/public/mentor-invitations/accept', body: { token: 'secret-token' } })
    expect(errors).toEqual([])
  })

  test('a mentor with an account confirms a code first', async ({ page }) => {
    const sent = await link(page, OPEN, (path) =>
      path === '/public/mentor-invitations/accept'
        ? { status: 409, json: { detail: { code: 'otp_required', message: 'ยืนยัน OTP ของอีเมลนี้ก่อน' } } }
        : { json: { success: true, requests_remaining: 2 } }
    )
    await page.getByRole('button', { name: 'ตอบรับ', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'มีบัญชีพี่เลี้ยงอยู่แล้ว' })).toBeVisible()
    await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(sent.at(-1)).toEqual({ path: '/auth/request-otp', body: { email: OPEN.email } })
    // Not the "session expired" popup.
    await expect(page.getByRole('dialog')).toHaveCount(1)
  })

  test('after the code, the same button press finishes and goes to the mentor home', async ({ page }) => {
    let verified = false
    const sent = await link(page, OPEN, (path) => {
      if (path === '/auth/verify-otp') {
        verified = true
        signedInAs(page, 'mentor')
        return { json: { role: 'mentor', active_role: 'mentor', profile_id: '9' } }
      }
      if (path === '/public/mentor-invitations/accept') {
        return verified
          ? { json: { accepted: true, new_account: false } }
          : { status: 409, json: { detail: { code: 'otp_required', message: 'ยืนยัน OTP ของอีเมลนี้ก่อน' } } }
      }
      return { json: { success: true, requests_remaining: 2 } }
    })
    await page.getByRole('button', { name: 'ตอบรับ', exact: true }).click()
    await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
    await page.route(/:8000\/auth\/me$/, (route) =>
      route.fulfill({
        json: { user: { email: OPEN.email, role: 'mentor', active_role: 'mentor', roles: ['mentor'], profile_id: '9', permissions: [] } },
        headers: corsFor(route),
      })
    )
    await page.getByTestId('otp-dialog').locator('input').first().click()
    await page.keyboard.type('123456')
    await page.getByTestId('otp-dialog').getByRole('button', { name: 'ยืนยัน' }).click()
    await expect(page).toHaveURL(/\/mentor$/)
    expect(sent.filter((s) => s.path === '/public/mentor-invitations/accept')).toHaveLength(2)
  })

  test('an expired link asks staff for a new one', async ({ page }) => {
    const sent = await link(page, { state: 'expired' }, () => ({ status: 204, json: {} }))
    await expect(page.getByRole('heading', { name: 'ลิงก์หมดอายุ' })).toBeVisible()
    await page.getByRole('button', { name: 'ขอลิงก์ใหม่' }).click()
    await expect(page.getByRole('button', { name: 'ขอลิงก์ใหม่' })).toBeDisabled()
    expect(sent.at(-1)?.path).toBe('/public/mentor-invitations/new-link')
  })

  test('a used link offers to sign in', async ({ page }) => {
    await link(page, { state: 'used' })
    await expect(page.getByRole('heading', { name: 'ลิงก์ใช้แล้ว' })).toBeVisible()
    await expect(page.getByRole('main').getByRole('link', { name: 'เข้าสู่ระบบ' })).toHaveAttribute('href', '/login')
  })

  test('an address without a token asks the server nothing', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 })
    const sent = await link(page, OPEN, undefined, '')
    await expect(page.getByRole('heading', { name: 'ลิงก์ใช้ไม่ได้' })).toBeVisible()
    expect(sent).toEqual([])
    await noSidewaysScroll(page)
  })
})
