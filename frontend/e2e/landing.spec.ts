import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { collectPageErrors, reply, stubApi } from './helpers'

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

test('checks eligibility against the thresholds from the server', async ({ page }) => {
  await open(page)
  const section = page.locator('#eligibility')

  await section.getByLabel('GPAX').fill('2.20')
  await section.getByLabel('หน่วยกิตสะสม').fill('100')
  await expect(section.getByRole('status')).toContainText('ยังไม่ผ่านเกณฑ์เบื้องต้น')

  await section.getByLabel('GPAX').fill('3.00')
  await expect(section.getByRole('status')).toContainText('ผ่านเกณฑ์เบื้องต้น (GPAX ≥ 2.25 และหน่วยกิต ≥ 90)')
})

test('checks only the thresholds that are set and says which are not', async ({ page }) => {
  await open(page, { ...LANDING, eligibility: { min_gpax: 2.25, min_earned_credits: null } })
  const section = page.locator('#eligibility')

  await expect(section.getByText('เกณฑ์หน่วยกิตยังไม่ประกาศ')).toBeVisible()
  await section.getByLabel('GPAX').fill('2.50')
  await expect(section.getByRole('status')).toContainText('ผ่านเกณฑ์เบื้องต้น (GPAX ≥ 2.25)')
})

test('never claims a pass when no threshold is set', async ({ page }) => {
  await open(page, EMPTY)
  const section = page.locator('#eligibility')

  await expect(section.getByText('เกณฑ์นี้ยังไม่ประกาศ')).toBeVisible()
  await expect(section.getByRole('status')).toHaveCount(0)
  await expect(section.getByText(/ผ่านเกณฑ์/)).toHaveCount(0)
})

test('sends new students to the register side of the login page', async ({ page }) => {
  await open(page)

  await expect(page.locator('#hero').getByRole('link', { name: 'ลงทะเบียน' })).toHaveAttribute('href', '/login?mode=register')
})

test('offers the dashboard instead of registering to a signed-in visitor', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cis_cwie_auth', JSON.stringify({ email: 's@email.kmutnb.ac.th', role: 'student', profile_id: '1' }))
    localStorage.setItem('cis_cwie_token', 'fake')
  })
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
      }
      await page.waitForTimeout(500)
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()

      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
    })
  }
})
