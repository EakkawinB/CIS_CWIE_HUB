// The public registration form on the register side (docs/ui-guide.html #register, R25).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, corsFor, fadedIn, stubApi } from './helpers'

const RULES = { min_gpax: 2.25, min_earned_credits: 78, max_earned_credits: 110 }
const FORM = {
  window: { is_open: true, opens_at: '2026-12-01T00:00:00+07:00', closes_at: '2027-01-15T23:59:00+07:00' },
  rules: RULES,
  max_upload_mb: 10,
}
const RECEIPT = {
  submitted_at: '2026-12-20T10:00:00+07:00',
  gpax: 3.42,
  earned_credits: 96,
  checks: [
    { rule: 'min_earned_credits', passed: true, value: 96, limit: 78 },
    { rule: 'min_gpax', passed: true, value: 3.42, limit: 2.25 },
  ],
  max_upload_mb: 10,
}
const PDF = { name: 'transcript_6704062611234.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\n' + 'x'.repeat(230_000)) }

const card = (page: Page) => page.locator('[data-registration]')
const box_ = (page: Page, name: string) => card(page).getByRole('textbox', { name, exact: true })
const email = (page: Page) => card(page).getByLabel('อีเมล')
const studentId = (page: Page) => card(page).getByLabel('รหัสนักศึกษา')
const gpax = (page: Page) => card(page).getByLabel('เกรดเฉลี่ยสะสม (GPAX)')
const credits = (page: Page) => card(page).getByLabel('หน่วยกิตสะสม')
const file = (page: Page) => card(page).locator('input[type="file"]')
const send = (page: Page) => card(page).getByRole('button', { name: 'ลงทะเบียน', exact: true })

/** Everything typed, without the two numbers or the file. */
async function who(page: Page) {
  await email(page).fill('s6704062611234@email.kmutnb.ac.th')
  await box_(page, 'ชื่อ').fill('ภูมิ')
  await box_(page, 'นามสกุล').fill('ใจดี')
  await studentId(page).fill('6704062611234')
}

async function complete(page: Page, gpaxValue = '3.42') {
  await who(page)
  await gpax(page).fill(gpaxValue)
  await credits(page).fill('96')
  await file(page).setInputFiles(PDF)
}

/** Nobody is signed in. `posted` collects what the page sends; `answer` is the reply to the POST. */
async function open(page: Page, form: unknown = FORM, answer: { status?: number; json: unknown } = { status: 201, json: RECEIPT }) {
  const posted: { body: string }[] = []
  await stubApi(page, { '/public/registration': form })
  await page.route(/:8000\/public\/registration$/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    posted.push({ body: route.request().postDataBuffer()?.toString('utf8') ?? '' })
    return route.fulfill({ status: answer.status ?? 200, json: answer.json, headers: corsFor(route) })
  })
  // On from the start: subscribed only just before a key press, Chromium can miss the file chooser.
  page.on('filechooser', () => {})
  await page.goto('/login?mode=register')
  // The server renders the sign-in side first; wait for the switch before typing.
  await expect(page.getByRole('heading', { name: 'ลงทะเบียนเข้าใช้งาน' })).toBeVisible()
  return posted
}

test('anyone gets the whole form, every field typable and no code to enter', async ({ page }) => {
  const errors = collectPageErrors(page)
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await open(page)

  await expect(card(page)).toContainText('กรอกข้อมูลให้ครบ แล้วรอเจ้าหน้าที่ภาควิชาอนุมัติ อนุมัติแล้วจึง login ด้วยอีเมลมหาวิทยาลัยได้')
  await expect(card(page)).toContainText('กรอกชื่อและรหัสให้ตรงกับทะเบียนนักศึกษา')
  for (const field of [email(page), box_(page, 'ชื่อ'), box_(page, 'นามสกุล'), studentId(page), gpax(page), credits(page)]) {
    await expect(field).toBeEditable()
    await expect(field).toHaveValue('')
  }
  await expect(card(page).getByRole('button', { name: 'ส่งรหัส OTP' })).toHaveCount(0)
  await expect(send(page)).toBeDisabled()
  // R25: nothing is looked up about the person who is typing.
  expect(asked.filter((url) => url.includes(':8000/me/'))).toEqual([])
  expect(errors).toEqual([])
})

test('says what is wrong and sends nothing until it is right', async ({ page }) => {
  const posted = await open(page)
  await who(page)

  await studentId(page).fill('12345')
  await studentId(page).blur()
  await expect(card(page)).toContainText('รหัสนักศึกษาต้องเป็นตัวเลข 13 หลัก')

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

test('the transcript is required', async ({ page }) => {
  await open(page)
  await who(page)
  await gpax(page).fill('3.42')
  await credits(page).fill('96')
  await expect(send(page)).toBeDisabled()
  await file(page).setInputFiles(PDF)
  await expect(send(page)).toBeEnabled()
})

test('sends what was typed and the file, then shows the checks without any roster line', async ({ page }) => {
  const posted = await open(page)
  await complete(page)

  await expect(card(page)).toContainText(PDF.name)
  await expect(card(page)).toContainText('225 KB')
  await expect(card(page)).toContainText('ไฟล์ PDF ขนาด 0.2 MB (ไม่เกิน 10 MB)')
  await expect(card(page)).toContainText('ระบบตรวจแค่ชนิดไฟล์และขนาด')

  await send(page).click()

  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
  await expect(card(page)).toContainText('รอเจ้าหน้าที่ภาควิชาอนุมัติ')
  await expect(card(page)).toContainText('ไฟล์ transcript เป็น PDF ไม่เกิน 10 MB')
  await expect(card(page)).toContainText('หน่วยกิตสะสม 96 ไม่ต่ำกว่า 78')
  await expect(card(page)).toContainText('GPAX 3.42 ไม่ต่ำกว่า 2.25')
  // The sender is not verified: the page must not say whether they are on the roster.
  await expect(card(page)).not.toContainText('รายชื่อ')
  await expect(file(page)).toHaveCount(0)

  expect(posted).toHaveLength(1)
  const [{ body }] = posted
  expect([...body.matchAll(/; name="([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([
    'earned_credits', 'email', 'first_name', 'gpax', 'last_name', 'student_code', 'transcript',
  ])
})

test('the result marks a rule that was not met', async ({ page }) => {
  const checks = [RECEIPT.checks[0], { rule: 'min_gpax', passed: false, value: 2, limit: 2.25 }]
  await open(page, FORM, { status: 201, json: { ...RECEIPT, gpax: 2, checks } })
  await complete(page, '2.00')
  await send(page).click()
  await expect(card(page)).toContainText('GPAX 2.00 ต่ำกว่า 2.25')
  await expect(file(page)).toHaveCount(0)
})

test('the result stays when the tabs are switched, and a reload starts an empty form', async ({ page }) => {
  await open(page)
  await complete(page)
  await send(page).click()
  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
  await page.getByRole('radio', { name: 'เข้าสู่ระบบ' }).check()
  await page.getByRole('radio', { name: 'ลงทะเบียน' }).check()
  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
  await page.reload()
  await expect(studentId(page)).toHaveValue('')
  await expect(card(page)).not.toContainText('ส่งคำขอลงทะเบียนแล้ว')
})

test('outside the window the form cannot be used', async ({ page }) => {
  await open(page, { ...FORM, window: { is_open: false, opens_at: null, closes_at: null } })
  await expect(card(page)).toContainText('ขณะนี้ไม่อยู่ในช่วงเปิดรับลงทะเบียน')
  for (const field of [email(page), studentId(page), gpax(page), credits(page), file(page)]) await expect(field).toBeDisabled()
  await expect(send(page)).toBeDisabled()
})

test('an address outside the university is refused under the e-mail field', async ({ page }) => {
  await open(page, FORM, { status: 422, json: { detail: { code: 'email', message: 'x' } } })
  await complete(page)
  await email(page).fill('phum@gmail.com')
  await send(page).click()
  await expect(card(page)).toContainText('ใช้อีเมลมหาวิทยาลัยเท่านั้น')
  await expect(email(page)).toHaveAttribute('aria-invalid', 'true')
})

test('too many requests are said in words', async ({ page }) => {
  await open(page, FORM, { status: 429, json: { detail: { code: 'too_many', message: 'x' } } })
  await complete(page)
  await send(page).click()
  await expect(card(page).getByRole('alert')).toContainText('ส่งคำขอบ่อยเกินไป')
})

test('an answer of the wrong shape shows the load error, not a broken page', async ({ page }) => {
  await open(page, {})
  await expect(card(page).getByRole('alert')).toContainText('โหลดข้อมูลไม่สำเร็จ')
  await expect(card(page).getByRole('button', { name: 'ลองใหม่' })).toBeVisible()
  await expect(email(page)).toBeEditable()
})

test('the form is the same when university OTP is off', async ({ page }) => {
  await stubApi(page, {
    '/public/registration': FORM,
    '/public/otp-policy': { expires_seconds: 300, max_attempts: 5, lock_seconds: 600, resend_seconds: 30, internal_otp_enabled: false },
  })
  await page.goto('/login?mode=register')
  await expect(email(page)).toBeEditable()
  await expect(card(page).getByRole('button', { name: /ICIT Account/ })).toHaveCount(0)
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`phone ${colorScheme}: the form fits and passes WCAG checks`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.emulateMedia({ colorScheme })
    await open(page)
    await complete(page)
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
  await page.route(/:8000\/public\/registration$/, async (route) => {
    if (route.request().method() === 'POST') await held
    return route.fallback()
  })
  await complete(page)
  await expect(card(page).getByRole('progressbar')).toHaveCount(0)

  await send(page).click()
  await expect(card(page).getByRole('progressbar', { name: 'กำลังส่งไฟล์' })).toBeVisible()
  await expect(card(page).getByRole('button', { name: 'ลบไฟล์' })).toBeDisabled()
  release()
  await expect(card(page)).toContainText('ส่งคำขอลงทะเบียนแล้ว')
})

test('a file the server refuses is shown as refused', async ({ page }) => {
  await open(page, FORM, { status: 422, json: { detail: { code: 'transcript_not_pdf', message: 'x' } } })
  await complete(page)
  await send(page).click()
  await expect(box(page).getByRole('alert')).toContainText('ไฟล์ต้องเป็น PDF เท่านั้น')
  await expect(box(page).getByRole('alert')).toContainText(PDF.name)
})

test('a GPAX without a leading digit is sent the way the server reads it', async ({ page }) => {
  const posted = await open(page)
  await complete(page, '03.5')
  await send(page).click()
  await expect.poll(() => posted.length).toBe(1)
  expect(posted[0].body).toMatch(/name="gpax"\r\n\r\n3\.50\r\n/)
})
