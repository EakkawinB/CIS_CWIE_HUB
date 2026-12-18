import { expect, test, type Locator, type Page } from '@playwright/test'
import { stubApi } from './helpers'

// docs/ui-guide.html .lp: sizes at phone and desktop widths, and the motion layer.
const LANDING = {
  positions: [{ position_id: 'p1', position_name: 'นักพัฒนาเว็บ', company_name: 'ไทยซอฟต์', province: 'กรุงเทพฯ', application_deadline: null }],
  companies: [{ company_id: 'c1', company_name: 'ไทยซอฟต์', logo_url: null }],
  eligibility: { min_gpax: 2.25, min_earned_credits: 78, max_earned_credits: 110 },
}

async function open(page: Page) {
  await stubApi(page, { '/public/landing': LANDING })
  await page.goto('/')
  await expect(page.locator('#positions').getByText('นักพัฒนาเว็บ')).toBeVisible()
}

const style = (target: Locator, property: string) => target.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property)

test.describe('sizes of the guide', () => {
  test('desktop: 980px content, 64px above and below, 16px role cards', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await open(page)

    expect(await style(page.locator('#roles'), 'padding')).toBe('64px 40px')
    expect(Math.round((await page.locator('#roles > div').boundingBox())!.width)).toBe(980)
    expect(await style(page.locator('#roles h2'), 'font-size')).toBe('30px')
    expect(await style(page.locator('#roles li .tilt-card').first(), 'border-top-left-radius')).toBe('16px')
    expect(await style(page.locator('#roles li .tilt-card > span').first(), 'border-top-left-radius')).toBe('12px')
    expect(Math.round((await page.locator('footer > div').boundingBox())!.width)).toBe(980)
  })

  test('phone: 44px by 18px sections, 20px headings, 15px hero lead, no sideways scroll in dark', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.setViewportSize({ width: 360, height: 800 })
    await open(page)

    expect(await style(page.locator('#roles'), 'padding')).toBe('44px 18px')
    expect(await style(page.locator('#roles h2'), 'font-size')).toBe('20px')
    expect(await style(page.locator('#cta h2'), 'font-size')).toBe('20px')
    expect(await style(page.locator('#hero h1 + p'), 'font-size')).toBe('15px')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  })
})

test.describe('motion of the guide', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
  })

  test('a press sends a ring out from the pointer, then removes it', async ({ page }) => {
    await open(page)
    const button = page.locator('#hero a[href="/login?mode=register"]')
    const box = (await button.boundingBox())!
    await page.mouse.move(box.x + 20, box.y + box.height / 2)
    await page.mouse.down()
    await expect(button.locator('.press-ripple-dot')).toHaveCount(1)
    await page.mouse.move(0, 0)
    await page.mouse.up()
    await expect(button.locator('.press-ripple-dot')).toHaveCount(0)
  })

  test('the underline follows the section being read and leaves at the top', async ({ page }) => {
    await open(page)
    const ink = page.locator('header [data-nav-ink]')
    await expect(ink).toHaveCSS('opacity', '0')
    await page.locator('#steps').evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }))
    await expect(ink).toHaveCSS('opacity', '1')
    const link = (await page.locator('header nav a[href="#steps"]').boundingBox())!
    await expect.poll(async () => Math.abs((await ink.boundingBox())!.x - (link.x + 10))).toBeLessThan(2)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
    await expect(ink).toHaveCSS('opacity', '0')
  })

  test('the title arrives word by word, keeps its name and keeps สหกิจ whole', async ({ page }) => {
    await open(page)
    const title = page.locator('#hero h1')
    await expect(title).toHaveText('ทุกขั้นตอนสหกิจ อยู่ในที่เดียว')
    const words = title.locator('.reveal-word')
    expect(await words.count()).toBeGreaterThan(2)
    expect(await words.allTextContents()).toContain('สหกิจ')
  })

  test('the hero card rows rise in turn and role icons are wired to pop', async ({ page }) => {
    await open(page)
    const rows = page.locator('[data-preview-card] li')
    expect(await rows.evaluateAll((items) => items.map((item) => getComputedStyle(item).animationName))).toEqual(Array(4).fill('landing-rise'))
    await expect(page.locator('#roles [data-pop-icon]')).toHaveCount(4)
  })

  test('the light runs over every sign-in button', async ({ page }) => {
    await open(page)
    for (const button of [page.locator('header a[href="/login"]'), page.locator('#hero a[href="/login"]'), page.locator('#cta a[href="/login"]')]) {
      await expect(button).toHaveClass(/light-sweep/)
    }
  })

  test('a button held at its lower edge lifts and stays lifted', async ({ page }) => {
    await open(page)
    const button = page.locator('#cta a[href="/login"]')
    await button.scrollIntoViewIfNeeded()
    await page.waitForTimeout(800)
    const box = (await button.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height - 0.5)
    // Under load the transition can take longer than a fixed wait.
    await expect.poll(() => style(button, 'translate')).toBe('0px -2px')
    const seen = new Set<string>()
    for (let i = 0; i < 8; i += 1) {
      seen.add(await style(button, 'translate'))
      await page.waitForTimeout(40)
    }
    expect([...seen]).toEqual(['0px -2px'])
    expect(await style(button, 'transition-property')).toContain('translate')
  })

  test('the theme button still switches the theme', async ({ page }) => {
    await open(page)
    const html = page.locator('html')
    await expect(html).not.toHaveClass(/dark/)
    await page.locator('header button[aria-label="ใช้ธีมมืด"]').click()
    await expect(html).toHaveClass(/dark/)
    await expect(html).not.toHaveClass(/theme-circle/)
  })

  test('an opened answer rises into place', async ({ page }) => {
    await open(page)
    await page.locator('#faq [data-slot="accordion-trigger"]').first().click()
    await expect(page.locator('#faq [data-faq-answer]').first()).toHaveCSS('animation-name', 'landing-rise')
  })

  test('reduced motion: no ring, no underline, no rising words', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    const button = page.locator('#hero a[href="/login?mode=register"]')
    const box = (await button.boundingBox())!
    await page.mouse.move(box.x + 20, box.y + box.height / 2)
    await page.mouse.down()
    await expect(button.locator('.press-ripple-dot')).toHaveCount(0)
    await page.mouse.move(0, 0)
    await page.mouse.up()
    await expect(page.locator('header [data-nav-ink]')).toBeHidden()
    expect(await style(page.locator('#hero h1 .reveal-word').first(), 'animation-name')).toBe('none')
    expect(await style(page.locator('[data-preview-card] li').first(), 'animation-name')).toBe('none')
  })
})

test.describe('details of the guide found in review', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
  })

  test('the cursor light stays dark until the mouse moves', async ({ page }) => {
    await open(page)
    await expect(page.locator('.landing-spot')).toHaveCSS('opacity', '0')
  })

  test('the light runs over the Check button, on the guide timing', async ({ page }) => {
    await open(page)
    const check = page.locator('#eligibility button[type="submit"]')
    await expect(check).toHaveClass(/light-sweep/)
    const timing = await check.evaluate((el) => {
      const s = getComputedStyle(el, '::after')
      return [s.animationDuration, s.animationDelay, s.animationFillMode]
    })
    expect(timing).toEqual(['4s', '1s', 'both'])
  })

  test('reduced motion: a pressed button does not shrink', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    const button = page.locator('#hero a[href="/login?mode=register"]')
    const box = (await button.boundingBox())!
    await page.mouse.move(box.x + 20, box.y + box.height / 2)
    await page.mouse.down()
    await page.waitForTimeout(300)
    expect(await style(button, 'scale')).toBe('none')
    await page.mouse.move(0, 0)
    await page.mouse.up()
  })
})
