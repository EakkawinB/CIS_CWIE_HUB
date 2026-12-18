// The R3 form on the register side (docs/ui-guide.html #register).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, corsFor, fadedIn, reply, signedInAs, stubApi } from './helpers'

const RULES = { min_gpax: 2.25, min_earned_credits: 78, max_earned_credits: 110 }
const FORM = {
  eligibility_status: 'not_registered',
  student_code: '6704062611234',
  first_name: 'ภูมิ',
  last_name: 'ใจดี',
  first_name_en: 'Phum',
  last_name_en: 'Jaidee',
  window: { is_open: true, opens_at: '2026-12-01T00:00:00+07:00', closes_at: '2027-01-15T23:59:00+07:00' },
  rules: RULES,
  max_upload_mb: 10,
  latest: null,
}
const LATEST = {
  status: 'submitted',
  submitted_at: '2026-12-17T10:00:00+07:00',
  gpax: 3.42,
  earned_credits: 96,
  auto_check_passed: true,
  checks: [
    { rule: 'min_earned_credits', passed: true, value: 96, limit: 78 },
    { rule: 'min_gpax', passed: true, value: 3.42, limit: 2.25 },
  ],
  review_note: null,
}
const PENDING = { ...FORM, eligibility_status: 'pending', latest: LATEST }
const PDF = { name: 'transcript_6704062611234.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n' + 'x'.repeat(230_000)) }

const card = (page: Page) => page.locator('[data-registration]')
const gpax = (page: Page) => card(page).getByLabel('เกรดเฉลี่ยสะสม (GPAX)')
const credits = (page: Page) => card(page).getByLabel('หน่วยกิตสะสม')
const file = (page: Page) => card(page).locator('input[type="file"]')
const send = (page: Page) => card(page).getByRole('button', { name: 'ลงทะเบียน', exact: true })

/** `posted` collects what the page sends; `answer` is the reply to the POST. */
async function open(page: Page, form: unknown = FORM, answer: { status?: number; json: unknown } = { status: 201, json: PENDING }) {
  const posted: { body: string; headers: Record<string, string> }[] = []
  signedInAs(page, 'student')
  await stubApi(page, { '/me/registration': form })
  await page.route(/:8000\/me\/registration$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    posted.push({ body: route.request().postDataBuffer()?.toString('utf8') ?? '', headers: route.request().headers() })
    return route.fulfill({ status: answer.status ?? 200, json: answer.json, headers: corsFor(route) })
  })
  await page.context().addCookies([{ name: 'cwie_csrf', value: 'csrf-value', domain: 'localhost', path: '/' }])
  await page.goto('/login?mode=register')
  return posted
}

test('a signed-in student gets the form, with name and ID from the roster', async ({ page }) => {
  const errors = collectPageErrors(page)
  await open(page)

  await expect(card(page)).toContainText('ยืนยันอีเมลมหาวิทยาลัยด้วย OTP ก่อน แล้วกรอกข้อมูลที่เหลือ')
  for (const [label, value] of [['ชื่อ', 'ภูมิ'], ['นามสกุล', 'ใจดี'], ['รหัสนักศึกษา', '6704062611234']]) {
    const input = card(page).getByRole('textbox', { name: label, exact: true })
    await expect(input).toHaveValue(value)
    await expect(input).toHaveAttribute('readonly', '')
  }
  await expect(card(page)).toContainText('ลากไฟล์มาวาง หรือ')
  await expect(card(page)).toContainText('PDF ไม่เกิน 10 MB')
  // The address that was verified stays in the form, locked, with a badge instead of the button.
  await expect(card(page).getByLabel('อีเมล')).toHaveValue('student@email.kmutnb.ac.th')
  await expect(card(page).getByLabel('อีเมล')).toHaveAttribute('readonly', '')
  await expect(card(page)).toContainText('ยืนยันอีเมลแล้ว')
  await expect(card(page).getByRole('button', { name: 'ส่งรหัส OTP' })).toHaveCount(0)
  expect(errors).toEqual([])
})

test('before the code is verified every field is on the page, and nothing can be sent', async ({ page }) => {
  // Not signed in: /auth/me answers 401 and the roster is never asked.
  await stubApi(page, { '/public/otp-policy': { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 30 } })
  await page.goto('/login?mode=register')
  await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()

  // E-mail with its button beside it.
  const email = card(page).getByLabel('อีเมล')
  await expect(email).toBeEditable()
  await expect(card(page).getByRole('button', { name: 'ส่งรหัส OTP' })).toBeVisible()
  // Name and ID are locked and empty until the roster is read.
  for (const label of ['ชื่อ', 'นามสกุล', 'รหัสนักศึกษา']) {
    const field = card(page).getByRole('textbox', { name: label, exact: true })
    await expect(field).toHaveValue('')
    await expect(field).toHaveAttribute('readonly', '')
  }
  // The rest can be filled at once, and the button still waits for the code.
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await expect(card(page)).toContainText('transcript_6704062611234.pdf')
  await expect(send(page)).toBeDisabled()
  await expect(card(page)).toContainText('ยืนยันอีเมลด้วย OTP ก่อน')
})

test('with university OTP off the form shows SSO in place of the e-mail row', async ({ page }) => {
  await stubApi(page, { '/public/otp-policy': { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 30, internal_otp_enabled: false } })
  await page.goto('/login?mode=register')
  await expect(card(page).getByRole('button', { name: /ICIT Account/ })).toBeVisible()
  await expect(card(page).getByLabel('อีเมล')).toHaveCount(0)
  await expect(gpax(page)).toBeVisible()
  await expect(send(page)).toBeDisabled()
})

test('English shows the English name from the roster', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: /เปลี่ยนเป็นภาษาอังกฤษ/ }).click()
  await expect(card(page).getByRole('textbox', { name: 'First name' })).toHaveValue('Phum')
  await expect(card(page).getByRole('textbox', { name: 'Last name' })).toHaveValue('Jaidee')
})

test('says what is wrong and sends nothing until it is right', async ({ page }) => {
  const posted = await open(page)

  // Night, 2026-12-18: the button waits until the code is verified and everything is filled in.
  await expect(send(page)).toBeDisabled()

  await gpax(page).fill('4.5')
  await credits(page).fill('111')
  await credits(page).blur()
  await expect(card(page)).toContainText('GPAX เกิน 4.00 ไม่ได้')
  await expect(card(page)).toContainText('หน่วยกิตสะสมก่อนออกสหกิจมีได้ไม่เกิน 110')

  await file(page).setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('\x89PNG') })
  await expect(card(page)).toContainText('ไฟล์ต้องเป็น PDF เท่านั้น')
  // A .pdf name is not enough: the file itself must be a PDF.
  await file(page).setInputFiles({ name: 'fake.pdf', mimeType: 'application/pdf', buffer: Buffer.from('hello') })
  await expect(card(page)).toContainText('ไฟล์ต้องเป็น PDF เท่านั้น')
  await file(page).setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-' + 'x'.repeat(10 * 1024 * 1024)) })
  await expect(card(page)).toContainText('ไฟล์ใหญ่เกิน 10 MB')

  await expect(send(page)).toBeDisabled()
  expect(posted).toEqual([])
})

test('sends the two numbers and the file, then shows what was checked', async ({ page }) => {
  const posted = await open(page)
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)

  await expect(card(page)).toContainText(PDF.name)
  await expect(card(page)).toContainText('225 KB')
  await expect(card(page)).toContainText('ไฟล์ PDF ขนาด 0.2 MB (ไม่เกิน 10 MB)')
  await expect(card(page)).toContainText('ระบบตรวจแค่ชนิดไฟล์และขนาด')

  await send(page).click()

  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
  await expect(card(page)).toContainText('รอเจ้าหน้าที่ภาควิชาอนุมัติ')
  await expect(card(page)).toContainText('ชื่อและรหัสตรงกับรายชื่อที่นำเข้า')
  await expect(card(page)).toContainText('ไฟล์ transcript เป็น PDF ไม่เกิน 10 MB')
  await expect(card(page)).toContainText('หน่วยกิตสะสม 96 ไม่ต่ำกว่า 78')
  await expect(card(page)).toContainText('GPAX 3.42 ไม่ต่ำกว่า 2.25')
  await expect(file(page)).toHaveCount(0)

  expect(posted).toHaveLength(1)
  const [{ body, headers }] = posted
  expect(headers['content-type']).toContain('multipart/form-data; boundary=')
  expect(headers['x-csrf-token']).toBe('csrf-value')
  expect([...body.matchAll(/; name="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(['earned_credits', 'gpax', 'transcript'])
})

test('the result marks a rule that was not met', async ({ page }) => {
  const latest = { ...LATEST, gpax: 2, auto_check_passed: false, checks: [LATEST.checks[0], { rule: 'min_gpax', passed: false, value: 2, limit: 2.25 }] }
  await open(page, FORM, { status: 201, json: { ...PENDING, latest } })
  await gpax(page).fill('2.00')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await send(page).click()
  await expect(card(page)).toContainText('GPAX 2.00 ต่ำกว่า 2.25')
  await expect(file(page)).toHaveCount(0)
})

// R23 item 23: a waiting student is not signed in.
test('after sending, the result stays, and a reload is signed out', async ({ page }) => {
  await open(page)
  let ended = false
  await page.route(/:8000\/auth\/me$/, (route) =>
    ended ? route.fulfill({ status: 401, json: { detail: 'Not authenticated' }, headers: corsFor(route) }) : route.fallback(),
  )
  const later: string[] = []
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await send(page).click()
  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
  page.on('request', (request) => {
    if (request.url().includes(':8000/me/')) later.push(request.url())
  })
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await page.waitForTimeout(500)
  expect(later).toEqual([])

  ended = true
  await page.reload()
  await expect(page.getByRole('button', { name: 'ส่งรหัส OTP' })).toBeVisible()
  // Signed out: the result card is gone and the form is back, empty, with nothing to send.
  await expect(card(page)).not.toContainText('ส่งคำขอลงทะเบียนแล้ว')
  await expect(card(page).getByRole('textbox', { name: 'รหัสนักศึกษา', exact: true })).toHaveValue('')
  await expect(send(page)).toBeDisabled()
})

test('someone still signed in while waiting sees only that', async ({ page }) => {
  await open(page, PENDING)
  await expect(card(page)).toHaveText('คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ')
  await expect(file(page)).toHaveCount(0)
})

test('outside the window the form cannot be used', async ({ page }) => {
  await open(page, { ...FORM, window: { is_open: false, opens_at: null, closes_at: null } })
  await expect(card(page)).toContainText('ขณะนี้ไม่อยู่ในช่วงเปิดรับลงทะเบียน')
  await expect(gpax(page)).toBeDisabled()
  await expect(credits(page)).toBeDisabled()
  await expect(file(page)).toBeDisabled()
  await expect(send(page)).toBeDisabled()
})

test('a rejected student sees the reason and may send again', async ({ page }) => {
  await open(page, { ...FORM, eligibility_status: 'rejected', latest: { ...LATEST, status: 'rejected', review_note: 'ไฟล์ไม่ชัด' } })
  await expect(card(page)).toContainText('คำขอครั้งก่อนไม่ผ่านการอนุมัติ')
  await expect(card(page)).toContainText('ไฟล์ไม่ชัด')
  await expect(send(page)).toBeDisabled()
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await expect(send(page)).toBeEnabled()
})

test('a refusal from the server is shown in words', async ({ page }) => {
  await open(page, FORM, { status: 409, json: { detail: { code: 'already_submitted', message: 'คุณส่งคำขอแล้ว รอเจ้าหน้าที่ภาควิชาอนุมัติ' } } })
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await send(page).click()
  await expect(card(page).getByRole('alert')).toContainText('คุณส่งคำขอแล้ว')
})

test('an account that is not on the roster is told so', async ({ page }) => {
  await open(page, reply({ detail: { code: 'not_on_roster', message: 'x' } }, 404))
  await expect(card(page)).toContainText('ไม่พบรายชื่อของคุณในรอบปีการศึกษานี้')
})

test('verifying the code on the register side stays on the card', async ({ page }) => {
  let signedIn = false
  await stubApi(page, {
    '/public/otp-policy': { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 30 },
    '/auth/request-otp': { message: 'sent' },
    '/me/registration': FORM,
  })
  await page.route(/:8000\/auth\/(me|verify-otp)$/, (route) => {
    const verify = route.request().url().endsWith('verify-otp')
    if (verify) signedIn = true
    const email = 's6704062611234@email.kmutnb.ac.th'
    if (verify) return route.fulfill({ json: { role: 'student', active_role: 'student', profile_id: '1' }, headers: corsFor(route) })
    return route.fulfill(
      signedIn
        ? { json: { user: { email, role: 'student', active_role: 'student', roles: ['student'], profile_id: '1' } }, headers: corsFor(route) }
        : { status: 401, json: { detail: 'Not authenticated' }, headers: corsFor(route) },
    )
  })
  await page.goto('/login?mode=register')
  // The server renders the sign-in side first; wait for the switch before typing.
  await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()
  // Everything the student can type is typed before the code; only name and ID wait for it.
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await expect(send(page)).toBeDisabled()
  await page.getByLabel('อีเมล').fill('s6704062611234@email.kmutnb.ac.th')
  await page.getByRole('button', { name: 'ส่งรหัส OTP' }).click()
  const dialog = page.getByTestId('otp-dialog')
  await dialog.locator('input').first().click()
  await page.keyboard.type('123456')
  await dialog.getByRole('button', { name: 'ยืนยัน' }).click()

  await expect(card(page).getByLabel('รหัสนักศึกษา')).toHaveValue('6704062611234')
  await expect(card(page).getByRole('textbox', { name: 'ชื่อ', exact: true })).toHaveValue('ภูมิ')
  await expect(gpax(page)).toHaveValue('3.42')
  await expect(credits(page)).toHaveValue('96')
  await expect(send(page)).toBeEnabled()
  expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/login?mode=register')
})

test('the SSO return can land back on the register side', async ({ page }) => {
  await page.addInitScript(() => {
    if (window.location.pathname === '/login/sso') sessionStorage.setItem('cwie_after_login', '/login?mode=register')
  })
  signedInAs(page, 'student')
  await stubApi(page, { '/me/registration': FORM })
  await page.goto('/login/sso#role=student')
  await page.waitForURL('**/login?mode=register')
  await expect(card(page).getByLabel('รหัสนักศึกษา')).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`phone ${colorScheme}: the form fits and passes WCAG checks`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.emulateMedia({ colorScheme })
    await open(page)
    await file(page).setInputFiles(PDF)
    await expect(card(page)).toContainText(PDF.name)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await fadedIn(page)
    // the card eases to its new height and the check rows fade in
    await page.waitForTimeout(2200)
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])
  })
}

// The transcript box: empty at first, filled by dropping or browsing, and it refuses the wrong file.
const zone = (page: Page) => card(page).getByRole('button', { name: /ลากไฟล์มาวาง/ })
const box = (page: Page) => card(page).locator('[data-dropzone]')
const limit = 10 * 1024 * 1024
const pdfOf = (size: number) => ({ name: 'size.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-' + 'x'.repeat(size - 5)) })
const PNG = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('\x89PNG\r\n') }

/** A browser cannot be told to drag a real file, so the page makes the drag data itself. */
const dragData = (page: Page, name: string, type: string, content: string) =>
  page.evaluateHandle(
    ([fileName, fileType, text]) => {
      const data = new DataTransfer()
      data.items.add(new File([text], fileName, { type: fileType }))
      return data
    },
    [name, type, content],
  )

async function browse(page: Page, chosen: { name: string; mimeType: string; buffer: Buffer }, press: () => Promise<void>) {
  const chooser = page.waitForEvent('filechooser')
  await press()
  await (await chooser).setFiles(chosen)
}

async function emptyBox(page: Page) {
  await expect(zone(page)).toContainText('ลากไฟล์มาวาง หรือ เลือกไฟล์')
  await expect(zone(page)).toContainText('PDF ไม่เกิน 10 MB')
  await expect(box(page).locator('strong')).toHaveCount(0)
  await expect(box(page).locator('.transcript-frame')).toHaveCount(0)
  await expect(box(page).getByRole('progressbar')).toHaveCount(0)
  await expect(card(page).locator('.transcript-check')).toHaveCount(0)
  expect(await file(page).evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0)
}

test('the transcript box starts empty', async ({ page }) => {
  await open(page)
  await emptyBox(page)
})

test('a file dropped on the box is taken, with a preview', async ({ page }) => {
  await open(page)
  const data = await dragData(page, 'dropped.pdf', 'application/pdf', '%PDF-1.7 dropped')

  await zone(page).dispatchEvent('dragenter', { dataTransfer: data })
  await zone(page).dispatchEvent('dragover', { dataTransfer: data })
  await expect(zone(page)).toHaveAttribute('data-over', 'true')
  // the colour eases in
  await expect(zone(page)).toHaveCSS('background-color', 'rgb(246, 233, 238)')
  const results = await new AxeBuilder({ page }).include('[data-dropzone]').analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await zone(page).dispatchEvent('dragleave', { dataTransfer: data })
  await expect(zone(page)).toHaveAttribute('data-over', 'false')

  await zone(page).dispatchEvent('dragover', { dataTransfer: data })
  await zone(page).dispatchEvent('drop', { dataTransfer: data })

  await expect(box(page)).toContainText('dropped.pdf')
  await expect(box(page)).toContainText('KB')
  await expect(box(page).locator('.transcript-frame')).toBeVisible()
  await expect(card(page)).toContainText('ไฟล์ PDF ขนาด 0.0 MB (ไม่เกิน 10 MB)')
})

test('a file chosen with the file window can be replaced or removed', async ({ page }) => {
  await open(page)
  await browse(page, PDF, () => zone(page).click())
  await expect(box(page)).toContainText(PDF.name)

  await browse(page, { ...PDF, name: 'second.pdf' }, () => card(page).getByRole('button', { name: 'เปลี่ยนไฟล์' }).click())
  await expect(box(page)).toContainText('second.pdf')
  await expect(box(page)).not.toContainText(PDF.name)

  await card(page).getByRole('button', { name: 'ลบไฟล์' }).click()
  await emptyBox(page)
  await expect(zone(page)).toBeFocused()
})

test('a file of the wrong type is refused, dropped or chosen', async ({ page }) => {
  await open(page)
  const data = await dragData(page, 'photo.png', 'image/png', 'png')
  await zone(page).dispatchEvent('drop', { dataTransfer: data })

  const refused = box(page).getByRole('alert')
  await expect(refused).toContainText('photo.png')
  await expect(refused).toContainText('ไฟล์ต้องเป็น PDF เท่านั้น')
  await expect(box(page).locator('.transcript-frame')).toHaveCount(0)
  await expect(card(page).locator('.transcript-check')).toHaveCount(0)
  await fadedIn(page)
  const results = await new AxeBuilder({ page }).include('[data-registration]').analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([])

  await browse(page, PNG, () => card(page).getByRole('button', { name: 'เลือกใหม่' }).click())
  await expect(refused).toContainText('ไฟล์ต้องเป็น PDF เท่านั้น')
  await browse(page, PDF, () => card(page).getByRole('button', { name: 'เลือกใหม่' }).click())
  await expect(box(page)).toContainText(PDF.name)
  await expect(refused).toHaveCount(0)
})

test('a file over 10 MB is refused and one of exactly 10 MB is taken', async ({ page }) => {
  await open(page)
  await browse(page, pdfOf(limit + 1), () => zone(page).click())
  await expect(box(page).getByRole('alert')).toContainText('ไฟล์ใหญ่เกิน 10 MB')
  await expect(card(page).locator('.transcript-check')).toHaveCount(0)

  await browse(page, pdfOf(limit), () => card(page).getByRole('button', { name: 'เลือกใหม่' }).click())
  await expect(card(page)).toContainText('ไฟล์ PDF ขนาด 10.0 MB (ไม่เกิน 10 MB)')
})

for (const key of ['Enter', ' ']) {
  test(`the box is reached with Tab and opened with ${key === ' ' ? 'Space' : key}`, async ({ page }) => {
    await open(page)
    await credits(page).focus()
    await page.keyboard.press('Tab')
    await expect(zone(page)).toBeFocused()

    await browse(page, PDF, () => page.keyboard.press(key))
    await expect(box(page)).toContainText(PDF.name)
    await expect(card(page).getByRole('button', { name: 'เปลี่ยนไฟล์' })).toBeFocused()
  })
}

test('shows a progress bar only while the file is being sent', async ({ page }) => {
  await open(page)
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route(/:8000\/me\/registration$/, async (route) => {
    if (route.request().method() === 'POST') await held
    return route.fallback()
  })
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await expect(card(page).getByRole('progressbar')).toHaveCount(0)

  await send(page).click()
  await expect(card(page).getByRole('progressbar', { name: 'กำลังส่งไฟล์' })).toBeVisible()
  await expect(card(page).getByRole('button', { name: 'ลบไฟล์' })).toBeDisabled()
  release()
  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
})

test('a file the server refuses is shown as refused', async ({ page }) => {
  await open(page, FORM, { status: 422, json: { detail: { code: 'transcript_not_pdf', message: 'x' } } })
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await send(page).click()
  await expect(box(page).getByRole('alert')).toContainText('ไฟล์ต้องเป็น PDF เท่านั้น')
  await expect(box(page).getByRole('alert')).toContainText(PDF.name)
})

test('a GPAX without a leading digit is sent the way the server reads it', async ({ page }) => {
  const posted = await open(page)
  await gpax(page).fill('03.5')
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
  await send(page).click()
  await expect.poll(() => posted.length).toBe(1)
  expect(posted[0].body).toMatch(/name="gpax"\r\n\r\n3\.50\r\n/)
})
