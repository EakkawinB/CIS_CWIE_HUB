import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, fadedIn, reply, signedInAs, stubApi } from './helpers'

const company = (index: number, name = `บริษัทที่ ${index}`) => ({ company_id: `c${index}`, company_name: name, logo_url: null })

const LANDING = {
  positions: [
    { position_id: 'p1', position_name: 'นักพัฒนาเว็บ Front-end', company_name: 'บริษัท ไทยซอฟต์ จำกัด', province: 'กรุงเทพฯ', application_deadline: '2027-01-15' },
    { position_id: 'p2', position_name: 'ผู้ช่วยนักวิเคราะห์ข้อมูล', company_name: 'ดาต้าเวิร์คส์', province: null, application_deadline: null },
  ],
  companies: [company(1, 'บริษัท ไทยซอฟต์ จำกัด'), company(2, 'ดาต้าเวิร์คส์')],
  eligibility: { min_gpax: 2.25, min_earned_credits: 90 },
}

const EMPTY = { positions: [], companies: [], eligibility: { min_gpax: null, min_earned_credits: null } }

async function open(page: Page, landing: unknown = LANDING) {
  await stubApi(page, { '/public/landing': landing })
  await page.goto('/')
}

test('shows the eight sections of the guide and no statistics', async ({ page }) => {
  const errors = collectPageErrors(page)
  const requested: string[] = []
  page.on('request', (request) => requested.push(new URL(request.url()).pathname))

  await open(page)

  await expect(page.locator('main > section')).toHaveCount(8)
  expect(await page.locator('main > section').evaluateAll((nodes) => nodes.map((node) => node.id))).toEqual([
    'hero', 'roles', 'steps', 'positions', 'companies', 'eligibility', 'faq', 'cta',
  ])
  expect(requested).not.toContain('/statistics/overview')
  expect(errors).toEqual([])
})

test('navbar has the guide\'s five links, an EN | TH switch and a sign-in button with an icon', async ({ page }) => {
  await open(page)
  const bar = page.locator('header nav')
  await page.setViewportSize({ width: 1280, height: 800 })
  expect(await bar.locator('a[href^="#"]').allTextContents()).toEqual(['บทบาท', 'ขั้นตอน', 'ตำแหน่งงาน', 'เช็กคุณสมบัติ', 'FAQ'])
  await expect(bar.getByRole('link', { name: 'เข้าสู่ระบบ' }).locator('svg')).toHaveCount(1)
  await expect(bar.getByRole('button', { name: 'TH' })).toHaveAttribute('aria-pressed', 'true')
  await bar.getByRole('button', { name: 'EN' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(bar.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true')
  await expect(bar.getByRole('link', { name: 'Sign in' })).toBeVisible()
})

test('shows real positions and companies', async ({ page }) => {
  await open(page)

  const positions = page.locator('#positions')
  await expect(positions.getByText('นักพัฒนาเว็บ Front-end')).toBeVisible()
  await expect(positions.getByText('ปิดรับ 15 ม.ค. 2570')).toBeVisible()
  await expect(positions.getByText('ไม่กำหนดวันปิดรับ')).toBeVisible()
  await expect(page.locator('#companies').getByText('ดาต้าเวิร์คส์')).toBeVisible()
})

test('shows a logo from another host', async ({ page }) => {
  const errors = collectPageErrors(page)
  // a 1x1 PNG, so the test does not leave the machine
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  await page.route('https://logos.example.org/**', (route) => route.fulfill({ body: pixel, contentType: 'image/png' }))

  await open(page, { ...LANDING, companies: [{ company_id: 'c1', company_name: 'ดาต้าเวิร์คส์', logo_url: 'https://logos.example.org/dataworks.png' }] })

  const logo = page.locator('#companies').getByRole('img', { name: 'ดาต้าเวิร์คส์' })
  await logo.scrollIntoViewIfNeeded()
  await expect(logo).toHaveAttribute('src', 'https://logos.example.org/dataworks.png')
  await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('keeps both data sections when there is nothing to show', async ({ page }) => {
  await open(page, EMPTY)

  await expect(page.locator('#positions').getByText('ยังไม่มีตำแหน่งที่เปิดรับในขณะนี้')).toBeVisible()
  await expect(page.locator('#companies').getByText('ยังไม่มีสถานประกอบการที่จะแสดง')).toBeVisible()
})

test('says when loading failed, lets the visitor retry, and still offers sign-in', async ({ page }) => {
  await stubApi(page, { '/public/landing': reply({ detail: 'down' }, 500) })
  await page.goto('/')

  const positions = page.locator('#positions')
  await expect(positions.getByText('โหลดข้อมูลไม่สำเร็จ')).toBeVisible()
  await expect(page.locator('#hero').getByRole('link', { name: 'เข้าสู่ระบบ' })).toBeVisible()

  await page.unrouteAll()
  await stubApi(page, { '/public/landing': LANDING })
  await positions.getByRole('button', { name: 'ลองใหม่' }).click()

  await expect(positions.getByText('นักพัฒนาเว็บ Front-end')).toBeVisible()
})

test('treats an answer of the wrong shape as a load failure', async ({ page }) => {
  const errors = collectPageErrors(page)
  await open(page, {})

  await expect(page.locator('#positions').getByText('โหลดข้อมูลไม่สำเร็จ')).toBeVisible()
  expect(errors).toEqual([])
})

const signIn = async (page: Page) => signedInAs(page, 'student')

const ONE_RULE = { ...LANDING, eligibility: { min_gpax: 2.25, min_earned_credits: null } }

async function checkEligibility(page: Page, gpax: string, credits?: string) {
  const section = page.locator('#eligibility')
  await section.getByLabel('GPAX').fill(gpax)
  if (credits !== undefined) await section.getByLabel('หน่วยกิตสะสม').fill(credits)
  // The pointer may still rest where "edit" was. On a button's lower edge the 2px hover lift
  // jitters, and Playwright then never finds the button still.
  await page.mouse.move(0, 0)
  await section.getByRole('button', { name: 'ตรวจสอบ' }).click()
  return section
}

test('shows no result until Check is pressed', async ({ page }) => {
  await open(page)
  const section = page.locator('#eligibility')

  await section.getByLabel('GPAX').fill('3.00')
  await section.getByLabel('หน่วยกิตสะสม').fill('100')

  await expect(section.getByRole('status')).not.toContainText('ผ่านเกณฑ์')
})

test('enables Check only when both fields hold a usable value', async ({ page }) => {
  await open(page)
  const section = page.locator('#eligibility')
  const check = section.getByRole('button', { name: 'ตรวจสอบ' })

  await expect(check).toBeDisabled()
  await expect(section.getByText('กรอกให้ครบทั้ง 2 ช่องก่อน')).toBeVisible()
  await section.getByLabel('GPAX').fill('4.50')
  await section.getByLabel('หน่วยกิตสะสม').fill('100')
  await expect(check).toBeDisabled()
  await expect(section.getByText('GPAX เกิน 4.00 ไม่ได้ ตรวจตัวเลขอีกครั้ง')).toBeVisible()
  await expect(section.getByText('แก้ช่องที่ขึ้นสีแดงก่อน')).toBeVisible()
  await section.getByLabel('GPAX').fill('3.999')
  await expect(check).toBeDisabled()
  await expect(section.locator('#check-gpax-note')).toContainText('ทศนิยมไม่เกิน 2 ตำแหน่ง')
  await section.getByLabel('GPAX').fill('3,5')
  await expect(section.getByText('ใส่ได้เฉพาะตัวเลขและจุด เช่น 3.25')).toBeVisible()
  // A half-typed number is only called out once the visitor leaves the field.
  await section.getByLabel('GPAX').fill('3.')
  await expect(section.getByLabel('GPAX')).not.toHaveAttribute('aria-invalid', 'true')
  await section.getByLabel('GPAX').blur()
  await expect(section.getByText('ใส่ GPAX ให้ครบ เช่น 3.25')).toBeVisible()
  await section.getByLabel('GPAX').fill('3.50')
  await section.getByLabel('หน่วยกิตสะสม').fill('90.5')
  await expect(check).toBeDisabled()
  await expect(section.getByText('ใส่เป็นเลขจำนวนเต็ม ไม่มีจุดทศนิยม')).toBeVisible()
  await section.getByLabel('หน่วยกิตสะสม').fill('90')
  await expect(check).toBeEnabled()
})

test('names the short rule and by how much, then lets the visitor edit and pass', async ({ page }) => {
  await open(page)
  const section = await checkEligibility(page, '2.20', '80')
  const result = section.getByRole('status')

  await expect(result).toContainText('ยังไม่ผ่านเกณฑ์')
  await expect(result).toContainText('GPAX ไม่ต่ำกว่า 2.25')
  await expect(result).toContainText('ขาดอีก 0.05')
  await expect(result).toContainText('หน่วยกิตสะสมไม่ต่ำกว่า 90')
  await expect(result).toContainText('ขาดอีก 10 หน่วยกิต')
  await expect(section.getByRole('link', { name: 'ลงทะเบียน' })).toHaveCount(0)

  await section.getByRole('button', { name: 'แก้ไขแล้วลองใหม่' }).click()
  await expect(section.getByLabel('GPAX')).toBeFocused()
  await expect(section.getByLabel('GPAX')).toHaveValue('2.20')

  await checkEligibility(page, '2.25', '90')
  await expect(result).toContainText('ผ่านเกณฑ์เบื้องต้น')
  await expect(result).toContainText('ลงทะเบียนได้เลย เจ้าหน้าที่ภาควิชาจะตรวจอีกครั้ง')
  await expect(result).not.toContainText('ขาดอีก')
  await expect(section.getByRole('link', { name: 'ลงทะเบียน' })).toHaveAttribute('href', '/login?mode=register')
})

test('checks only the thresholds that are set and says which are not', async ({ page }) => {
  await open(page, ONE_RULE)
  const section = page.locator('#eligibility')

  await expect(section.getByText('เกณฑ์หน่วยกิตยังไม่ประกาศ')).toBeVisible()
  await expect(section.getByText('กรอก GPAX ก่อน')).toBeVisible()
  await checkEligibility(page, '2.50')

  const result = section.getByRole('status')
  await expect(result).toContainText('ผ่านเกณฑ์เบื้องต้น')
  await expect(result).toContainText('GPAX ไม่ต่ำกว่า 2.25')
  await expect(result).toContainText('เกณฑ์หน่วยกิตยังไม่ประกาศ')
  await expect(result).not.toContainText('หน่วยกิตสะสมไม่ต่ำกว่า')
  await expect(result).toContainText('เจ้าหน้าที่ภาควิชาจะตรวจอีกครั้ง')
  await expect(result).not.toContainText('ลงทะเบียนได้เลย')
  await expect(section.getByRole('link', { name: 'ลงทะเบียน' })).toHaveAttribute('href', '/login?mode=register')
})

test('never claims a pass when no threshold is set', async ({ page }) => {
  await open(page, EMPTY)
  const section = page.locator('#eligibility')

  await expect(section.getByText('เกณฑ์นี้ยังไม่ประกาศ')).toBeVisible()
  await expect(section.getByRole('button', { name: 'ตรวจสอบ' })).toHaveCount(0)
  await expect(section.getByRole('status')).toHaveCount(0)
  await expect(section.getByText(/ผ่านเกณฑ์/)).toHaveCount(0)
})

test('moves focus to the result and back with the keyboard alone', async ({ page }) => {
  await open(page)
  const section = page.locator('#eligibility')

  await section.getByLabel('GPAX').fill('3.00')
  await section.getByLabel('หน่วยกิตสะสม').fill('100')
  await page.keyboard.press('Enter')

  await expect(section.getByRole('heading', { name: 'ผ่านเกณฑ์เบื้องต้น' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(section.getByRole('link', { name: 'ลงทะเบียน' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(section.getByLabel('GPAX')).toBeFocused()
})

test('gives a signed-in visitor the dashboard, not Register, on a pass', async ({ page }) => {
  await signIn(page)
  await open(page)
  const section = await checkEligibility(page, '3.00', '100')

  await expect(section.getByRole('link', { name: 'เข้าสู่ Dashboard' })).toBeVisible()
  await expect(section.getByRole('link', { name: 'ลงทะเบียน' })).toHaveCount(0)
})

test('shows the ticket in place of the form on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)
  const section = await checkEligibility(page, '3.00', '100')

  await expect(section.getByRole('status')).toContainText('ผ่านเกณฑ์เบื้องต้น')
  await expect(section.getByLabel('GPAX')).toBeHidden()
})

test.describe('on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!

  test('keeps one centred column and drops the ticket over the form', async ({ page }) => {
    await open(page)
    const section = page.locator('#eligibility')
    const panel = (await section.locator('[data-checker]').boundingBox())!
    expect(panel.width).toBeLessThanOrEqual(640)
    expect(Math.abs(panel.x + panel.width / 2 - 640)).toBeLessThanOrEqual(10)
    await expect(section.locator('h2')).toHaveCSS('text-align', 'center')

    await checkEligibility(page, '3.00', '100')

    await expect(section.getByRole('status')).toContainText('ผ่านเกณฑ์เบื้องต้น')
    await expect(section.getByLabel('GPAX')).toBeHidden()
    const edit = section.getByRole('button', { name: 'แก้ไขข้อมูล' })
    const [border, fill] = await edit.evaluate((node) => [getComputedStyle(node).borderTopColor, getComputedStyle(node).backgroundColor])
    expect(border).not.toBe(fill)
  })

  test('drops the result when the visitor goes back to edit', async ({ page }) => {
    await open(page)
    const section = await checkEligibility(page, '3.00', '100')

    await section.getByRole('button', { name: 'แก้ไขข้อมูล' }).click()
    await section.getByLabel('GPAX').fill('1.00')

    await expect(section.getByRole('status')).not.toContainText('ผ่านเกณฑ์')
  })

  test('puts the "What is CWIE Hub?" card beside the title', async ({ page }) => {
    await open(page)
    const card = page.locator('#hero [data-preview-card]')

    await expect(card).toBeVisible()
    const title = await box(page, '#hero h1')
    const preview = (await card.boundingBox())!
    expect(title.x + title.width).toBeLessThanOrEqual(preview.x)
    await expect(card).toContainText('ภาควิชา CIS')
    await expect(card).toContainText('ดูวันเวลาสอบนำเสนอ')
    await expect(card).toContainText('เข้าด้วยรหัส OTP ทางอีเมล หรือ SSO ICIT ไม่ต้องตั้งรหัสผ่าน')
    await expect(card.locator('li')).toHaveCount(4)
    await expect(card).not.toContainText('จองเวลาสอบ')
    await expect(page.locator('#hero').getByRole('img', { name: 'CWIE Hub คืออะไร' })).toBeVisible()
  })

  test('keeps the "What is CWIE Hub?" card readable with text at twice the size', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 })
    await open(page)
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    const card = page.locator('#hero [data-preview-card]')
    await expect(card).toBeVisible()

    // The sign-in line must sit below every item, and no item may spill out of the card.
    // All boxes are read in one go: the card floats, so two separate reads can disagree.
    const boxes = await card.evaluate((node) => {
      const items = [...node.querySelectorAll('li')].map((item) => item.getBoundingClientRect())
      const line = [...node.querySelectorAll('*')]
        .filter((el) => el.textContent?.trim().startsWith('เข้าด้วยรหัส OTP ทางอีเมล'))
        .pop()!
      return {
        frameRight: node.getBoundingClientRect().right,
        itemRight: Math.max(...items.map((item) => item.right)),
        lastBottom: Math.max(...items.map((item) => item.bottom)),
        lineTop: line.getBoundingClientRect().top,
      }
    })
    expect(boxes.itemRight).toBeLessThanOrEqual(boxes.frameRight)
    expect(boxes.lineTop).toBeGreaterThanOrEqual(boxes.lastBottom)
  })

  test('lays the steps out in one row, and FAQ and the closing banner side by side', async ({ page }) => {
    await open(page)

    const numbers = page.locator('#steps li [data-step-dot]')
    await expect(numbers).toHaveCount(6)
    for (const id of ['steps', 'faq', 'cta']) await page.locator(`#${id}`).scrollIntoViewIfNeeded()
    await page.waitForTimeout(1200)
    const tops = await numbers.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)))
    expect(new Set(tops).size).toBe(1)

    const faqTitle = await box(page, '#faq h2')
    const answers = await box(page, '#faq [data-faq-list]')
    expect(faqTitle.x + faqTitle.width).toBeLessThan(answers.x)

    const ctaTitle = await box(page, '#cta h2')
    const register = (await page.locator('#cta').getByRole('link', { name: 'ลงทะเบียน' }).boundingBox())!
    expect(ctaTitle.x + ctaTitle.width).toBeLessThan(register.x)
    await expect(page.locator('#faq').getByText('ยังสงสัยอะไรอยู่ ดูคำตอบสั้นๆ ตรงนี้')).toBeVisible()
  })

  for (const colorScheme of ['light', 'dark'] as const) {
    for (const [outcome, gpax] of [['pass', '3.00'], ['fail', '1.00']] as const) {
      test(`has no WCAG A or AA violation on a ${outcome} ticket in ${colorScheme}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
        await open(page)
        await checkEligibility(page, gpax, '100')
        await fadedIn(page.locator('#eligibility'))

        const { violations } = await new AxeBuilder({ page }).include('#eligibility').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()

        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
      })
    }
  }
})

for (const width of [320, 390, 768, 1024, 1280]) {
  test(`never splits the word สหกิจ across two lines at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page)
    await expect(page.locator('#positions').getByText('นักพัฒนาเว็บ Front-end')).toBeVisible()

    const split = await page.locator('main').evaluate((main) => {
      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
      const found: string[] = []
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of (node.textContent ?? '').matchAll(/สหกิจ/g)) {
          const range = document.createRange()
          range.setStart(node, match.index)
          range.setEnd(node, match.index + match[0].length)
          const lines = new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top)))
          if (lines.size > 1) found.push(`${node.parentElement?.closest('section')?.id}: ${node.textContent}`)
        }
      }
      return found
    })

    expect(split).toEqual([])
  })
}

test('keeps the phone layout: no preview card and steps in one column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await open(page)

  await expect(page.locator('#hero [data-preview-card]')).toBeHidden()
  const numbers = page.locator('#steps li [data-step-dot]')
  const lefts = await numbers.evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)))
  expect(new Set(lefts).size).toBe(1)
})

test('sends new students to the register side of the login page', async ({ page }) => {
  await open(page)

  await expect(page.locator('#hero').getByRole('link', { name: 'ลงทะเบียน' })).toHaveAttribute('href', '/login?mode=register')
})

test('offers the dashboard instead of registering to a signed-in visitor', async ({ page }) => {
  signedInAs(page, 'student')
  await open(page)

  await expect(page.locator('#hero').getByRole('link', { name: 'เข้าสู่ Dashboard' })).toHaveAttribute('href', '/student')
  await expect(page.getByRole('link', { name: 'ลงทะเบียน' })).toHaveCount(0)
})

test('does not scroll sideways on a 320px phone with long names', async ({ page }) => {
  const long = 'บริษัทที่มีชื่อยาวมากเป็นพิเศษสำหรับทดสอบการตัดบรรทัดบนหน้าจอขนาดเล็กจำกัดมหาชน'
  await page.setViewportSize({ width: 320, height: 700 })
  await open(page, {
    ...LANDING,
    positions: [{ ...LANDING.positions[0], company_name: long, position_name: long.replaceAll(' ', '') }],
    companies: [company(1, long)],
  })
  await expect(page.locator('#positions').getByText(long).first()).toBeVisible()

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
})

test('moves the company strip only when it does not fit', async ({ page }) => {
  await open(page)
  await expect(page.locator('#companies [data-marquee]')).toHaveAttribute('data-marquee', 'static')

  await page.unrouteAll()
  await open(page, { ...LANDING, companies: Array.from({ length: 20 }, (_, index) => company(index)) })
  await expect(page.locator('#companies [data-marquee]')).toHaveAttribute('data-marquee', 'moving')
})

test.describe('with reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('keeps the first rotating word and a still company strip', async ({ page }) => {
    const errors = collectPageErrors(page)
    await open(page, { ...LANDING, companies: Array.from({ length: 20 }, (_, index) => company(index)) })

    await expect(page.locator('#companies [data-marquee]')).toHaveAttribute('data-marquee', 'static')
    await page.waitForTimeout(3200)
    await expect(page.locator('[data-rotating-word]')).toHaveText('สมัครตำแหน่ง')
    expect(errors).toEqual([])
  })

  test('settles into one wrapped layout when the logos do not fit', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await open(page, { ...LANDING, companies: Array.from({ length: 8 }, (_, index) => company(index)) })
    const strip = page.locator('#companies [data-marquee] ul').first()
    await strip.waitFor()

    // Count layout flips: a measure that depends on its own result never stops.
    const changes = await strip.evaluate(
      (list) =>
        new Promise<number>((resolve) => {
          let count = 0
          const observer = new MutationObserver((records) => (count += records.length))
          observer.observe(list, { attributes: true, attributeFilter: ['class'] })
          setTimeout(() => {
            observer.disconnect()
            resolve(count)
          }, 800)
        })
    )

    expect(changes).toBe(0)
  })

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no WCAG A or AA violation in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await open(page)
      await expect(page.locator('#positions').getByText('นักพัฒนาเว็บ Front-end')).toBeVisible()

      // Sections fade in when scrolled to; visit them all before checking.
      for (const id of ['roles', 'steps', 'positions', 'companies', 'eligibility', 'faq', 'cta']) {
        await page.locator(`#${id}`).scrollIntoViewIfNeeded()
        await fadedIn(page.locator(`#${id}`))
      }
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()

      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
    })
  }
})

test('position cards follow the guide: no sign-in button under them and a company icon', async ({ page }) => {
  await open(page)
  const positions = page.locator('#positions')
  const card = positions.locator('li').first()
  await expect(card).toContainText('นักพัฒนาเว็บ Front-end')

  await expect(positions.getByRole('link')).toHaveCount(0)
  await expect(card.locator('svg.lucide-briefcase')).toHaveCount(1)
})

// Night, 2026-12-16: unlike the guide, position cards do not lean or move; a coloured border runs round them on hover.
const ring = (node: Element) => {
  const style = getComputedStyle(node, '::before')
  return { opacity: style.opacity, animation: style.animationName }
}

test('a hovered position card stays still while a coloured border runs round it', async ({ page }) => {
  await open(page)
  const card = page.locator('#positions li .ring-card').first()
  await card.scrollIntoViewIfNeeded()
  await expect(page.locator('#positions .tilt-card')).toHaveCount(0)
  await expect.poll(() => card.evaluate(ring)).toEqual({ opacity: '0', animation: 'none' })

  await card.hover()
  await expect.poll(() => card.evaluate(ring)).toEqual({ opacity: '1', animation: 'ring-run' })
  expect(await card.evaluate((node) => [getComputedStyle(node).transform, getComputedStyle(node).translate])).toEqual(['none', 'none'])
})

test('under reduced motion the border shows on hover but does not run', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const card = page.locator('#positions li .ring-card').first()
  await card.hover()

  await expect.poll(() => card.evaluate(ring)).toEqual({ opacity: '1', animation: 'none' })
})

test('company chips carry a building icon, without the designer note from the guide', async ({ page }) => {
  await open(page)
  const companies = page.locator('#companies')
  const chip = companies.locator('li').filter({ hasText: 'ดาต้าเวิร์คส์' })

  await expect(chip.locator('svg.lucide-building')).toHaveCount(1)
  await expect(companies).not.toContainText('เลื่อนวนอัตโนมัติ')
})

test('the moving company strip loops in 28 seconds and speeds up while the page scrolls', async ({ page }) => {
  await open(page, { ...LANDING, companies: Array.from({ length: 20 }, (_, index) => company(index)) })
  const track = page.locator('#companies [data-marquee="moving"] > div')
  await page.locator('#companies h2').scrollIntoViewIfNeeded()
  await expect(track).toHaveCSS('animation-duration', '28s')

  await expect(async () => {
    const fastest = await track.evaluate(
      (node) =>
        new Promise<number>((resolve) => {
          let top = 1
          let frames = 0
          const start = window.scrollY
          const sample = () => {
            top = Math.max(top, node.getAnimations()[0]?.playbackRate ?? 1)
            // Far and instant, so the speed stays high even when a busy machine drops frames.
            window.scrollTo({ top: frames % 2 ? start : start - 600, behavior: 'instant' })
            if (++frames < 20) requestAnimationFrame(sample)
            else resolve(top)
          }
          requestAnimationFrame(sample)
        })
    )
    expect(fastest).toBeGreaterThan(1.5)
  }).toPass()

  // It settles back to its normal pace once the scrolling stops.
  await expect.poll(() => track.evaluate((node) => node.getAnimations()[0]?.playbackRate)).toBe(1)
})

test('position cards and company chips use the corners of the guide', async ({ page }) => {
  await open(page)
  await expect(page.locator('#positions li .ring-card').first()).toHaveCSS('border-top-left-radius', '16px')
  await expect(page.locator('#companies li > span').first()).toHaveCSS('border-top-left-radius', '12px')
})

test('answers the seven questions of the guide, one at a time, none open on load', async ({ page }) => {
  await open(page)
  const faq = page.locator('#faq [data-faq-list]')
  const questions = faq.getByRole('button')

  await expect(questions).toHaveCount(7)
  const open_ = faq.locator('button[aria-expanded="true"]')
  await expect(open_).toHaveCount(0)

  await faq.getByRole('button', { name: 'ใครใช้ระบบนี้ได้บ้าง' }).click()
  await expect(faq).toContainText('นักศึกษาต้องมีชื่อในรายชื่อที่เจ้าหน้าที่ภาควิชานำเข้าก่อน')
  await faq.getByRole('button', { name: 'ต้องใช้ไฟล์ transcript แบบไหน' }).click()
  await expect(faq).toContainText('ไฟล์ PDF เท่านั้น ขนาดไม่เกิน 10 MB')
  await expect(open_).toHaveText(['ต้องใช้ไฟล์ transcript แบบไหน'])
  await expect(faq).not.toContainText('นักศึกษาต้องมีชื่อในรายชื่อ')
})

test('closes with the banner of the guide above the contact block', async ({ page }) => {
  await open(page)
  const banner = page.locator('#cta')

  await expect(banner).toContainText('นักศึกษาใหม่ลงทะเบียนก่อน แล้ว login ด้วยอีเมลมหาวิทยาลัย')
  await expect(banner.getByRole('link', { name: 'ลงทะเบียน' }).locator('svg')).toHaveCount(0)
  await expect(banner.locator('.tilt-card, .lift-card')).toHaveCount(0)
  await expect(page.locator('footer address')).toContainText('cis@kmutnb.ac.th')
})

// Night, 2026-12-16: unlike the guide's card, the closing banner stays still under the mouse.
test('the closing banner does not lean or lift, only its border lights up', async ({ page }) => {
  await open(page)
  const card = page.locator('#cta .still-card')
  await card.scrollIntoViewIfNeeded()
  const before = await card.evaluate((node) => getComputedStyle(node).borderTopColor)
  await card.hover()

  await expect.poll(() => card.evaluate((node) => getComputedStyle(node).borderTopColor)).not.toBe(before)
  expect(await card.evaluate((node) => [getComputedStyle(node).transform, getComputedStyle(node).translate])).toEqual(['none', 'none'])
})

test('caps the credits at what staff set, and says so', async ({ page }) => {
  // 100, not the interim 110: the number must come from the API.
  await open(page, { ...LANDING, eligibility: { min_gpax: 2.25, min_earned_credits: 78, max_earned_credits: 100 } })
  const section = page.locator('#eligibility')
  const credits = section.getByLabel('หน่วยกิตสะสม')
  const note = section.locator('#check-credits-note')
  await expect(note).toHaveText('เลขจำนวนเต็ม ไม่เกิน 100 (หน่วยกิตที่มีได้ก่อนออกสหกิจ)')

  await section.getByLabel('GPAX').fill('3.00')
  await credits.fill('101')
  await expect(note).toHaveText('หน่วยกิตสะสมก่อนออกสหกิจมีได้ไม่เกิน 100 ตรวจตัวเลขอีกครั้ง')
  await expect(credits).toHaveAttribute('aria-invalid', 'true')
  await expect(section.getByRole('button', { name: 'ตรวจสอบ' })).toBeDisabled()
  await expect(section).toContainText('แก้ช่องที่ขึ้นสีแดงก่อน')

  await credits.fill('100')
  await expect(credits).not.toHaveAttribute('aria-invalid', 'true')
  await expect(section.getByRole('button', { name: 'ตรวจสอบ' })).toBeEnabled()
})

test('has no credits cap until one is set', async ({ page }) => {
  await open(page, { ...LANDING, eligibility: { min_gpax: 2.25, min_earned_credits: 78, max_earned_credits: null } })
  const section = page.locator('#eligibility')

  await expect(section.locator('#check-credits-note')).toHaveText('เลขจำนวนเต็ม')
  await section.getByLabel('GPAX').fill('3.00')
  await section.getByLabel('หน่วยกิตสะสม').fill('999')
  await expect(section.getByRole('button', { name: 'ตรวจสอบ' })).toBeEnabled()
})
