// docs/ui-guide.html: the terminal beside the hero title (#hero-term-css / #hero-term-js)
// and the "What is CIS CWIE Hub?" section right after the hero (Night, 2026-12-24).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { stubApi } from './helpers'

const LANDING = { positions: [], companies: [], eligibility: { min_gpax: 2.25, min_earned_credits: 78 } }
const DESKTOP = { width: 1280, height: 800 }
const PHONE = { width: 390, height: 844 }
// Short enough that the whole section starts below the screen.
const SHORT = { width: 1280, height: 500 }

async function open(page: Page) {
  await stubApi(page, { '/public/landing': LANDING })
  await page.goto('/')
  await expect(page.locator('#hero')).toHaveAttribute('data-mounted', 'true')
}

const scrollToY = (page: Page, y: number) => page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y)
const scrollToWhat = (page: Page) => page.locator('#what').evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
const slides = (page: Page) => page.locator('#what [data-slide]')
const styles = (page: Page, property: 'opacity' | 'translate' | 'transitionDelay') =>
  slides(page).evaluateAll((nodes, name) => nodes.map((node) => getComputedStyle(node)[name]), property)

test.describe('hero terminal', () => {
  test('sits beside the title on a desktop, is decoration only, and types its commands', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await open(page)
    const terminal = page.locator('#hero [data-terminal]')

    await expect(terminal).toBeVisible()
    await expect(page.locator('#hero [aria-hidden="true"] [data-terminal]')).toHaveCount(1)
    await expect(page.locator('#hero')).not.toContainText('CWIE Hub คืออะไร')
    const title = (await page.locator('#hero h1').boundingBox())!
    const screen = (await terminal.boundingBox())!
    expect(title.x + title.width).toBeLessThanOrEqual(screen.x)

    // Not in the text the page starts with, so it can only have been typed.
    await expect(terminal).toContainText('git status', { timeout: 30_000 })
  })

  test('is hidden on a phone', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await open(page)

    await expect(page.locator('#hero [data-terminal]')).toHaveCount(1)
    await expect(page.locator('#hero [data-terminal]')).toBeHidden()
  })

  test('stands still under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(DESKTOP)
    await open(page)
    const terminal = page.locator('#hero [data-terminal]')
    await expect(terminal).toContainText('Hello, World!')
    await expect(terminal).toContainText('press h + enter to show help')
    const before = await terminal.textContent()

    await page.waitForTimeout(1500)

    expect(await terminal.textContent()).toBe(before)
  })
})

test.describe('"What is CIS CWIE Hub?"', () => {
  for (const viewport of [DESKTOP, PHONE]) {
    test(`follows the hero and is all there at ${viewport.width}px, as a list and not a card grid`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.setViewportSize(viewport)
      await open(page)
      await expect(page.locator('#hero + #what')).toHaveCount(1)
      await scrollToWhat(page)
      const section = page.locator('#what')

      await expect(section.getByRole('heading', { name: 'CIS CWIE Hub คืออะไร' })).toBeVisible()
      for (const role of ['นักศึกษา', 'อาจารย์ที่ปรึกษา', 'พี่เลี้ยง', 'เจ้าหน้าที่ภาควิชา']) {
        await expect(section.locator('[data-roles]').getByText(role, { exact: true })).toBeVisible()
      }
      await expect(section).toContainText('เข้าด้วยรหัส OTP ทางอีเมล หรือ SSO ICIT ไม่ต้องตั้งรหัสผ่าน')
      await expect(section.getByRole('listitem')).toHaveCount(4)
      for (const item of ['สมัครตำแหน่งฝึก', 'ส่งเอกสารออนไลน์', 'เขียน diary รายสัปดาห์', 'ดูวันเวลาสอบนำเสนอ']) {
        await expect(section.getByText(item, { exact: true })).toBeVisible()
      }
      await expect(section).not.toContainText('จองเวลาสอบ')

      const lefts = await section.getByRole('listitem').evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().left)))
      expect(new Set(lefts).size).toBe(1)
    })
  }

  test('has an English side', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await open(page)
    await page.getByRole('button', { name: 'EN', exact: true }).click()

    await expect(page.locator('#what').getByRole('heading', { name: 'What is CIS CWIE Hub?' })).toBeAttached()
    await expect(page.locator('header').getByRole('link', { name: 'About' })).toHaveAttribute('href', '#what')
  })

  test('is the first link of the navbar', async ({ page }) => {
    await page.setViewportSize(DESKTOP)
    await open(page)
    const link = page.locator('header').getByRole('link', { name: 'คืออะไร' })
    await expect(link).toHaveAttribute('href', '#what')
    await expect(page.locator('header a[href^="#"]').first()).toHaveText('คืออะไร')

    await link.click()

    await expect(page.locator('#what h2')).toBeInViewport()
  })

  test('is in the phone menu', async ({ page }) => {
    await page.setViewportSize(PHONE)
    await open(page)
    await page.getByRole('button', { name: 'เมนู' }).click()

    await expect(page.getByRole('dialog').getByRole('link', { name: 'คืออะไร' })).toHaveAttribute('href', '#what')
  })

  for (const language of ['TH', 'EN']) {
    test(`leaves the ${language} navbar on one line at 1024px`, async ({ page }) => {
      await page.setViewportSize({ width: 1024, height: 768 })
      await open(page)
      await page.getByRole('button', { name: language, exact: true }).click()

      const nav = page.locator('header nav')
      expect(await nav.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0)
      const tops = await page.locator('header a[href^="#"]').evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)))
      expect(new Set(tops).size).toBe(1)
      const right = await page.locator('header a[href="/login"]').evaluate((node) => node.getBoundingClientRect().right)
      expect(right).toBeLessThanOrEqual(1024)
    })
  }
})

test.describe('"slides in from alternating sides"', () => {
  test('each piece waits off its own side, tilted, then arrives 70ms after the one before', async ({ page }) => {
    await page.setViewportSize(SHORT)
    await open(page)
    // Below the screen on arrival: hidden, odd pieces on the other side.
    await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('0'))
    // Polled: moving takes longer than fading.
    await expect.poll(async () => (await styles(page, 'translate')).slice(0, 3)).toEqual(['70px', '-70px', '70px'])
    await expect.poll(() => slides(page).first().evaluate((node) => getComputedStyle(node).rotate)).toBe('4deg')

    await scrollToWhat(page)

    await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('1'))
    expect((await styles(page, 'transitionDelay')).slice(0, 4)).toEqual(['0s', '0.07s', '0.14s', '0.21s'])
  })

  test('plays again every time, coming from above or from below, and redraws the line', async ({ page }) => {
    await page.setViewportSize(SHORT)
    await open(page)
    const line = () => page.locator('#what h2').evaluate((node) => getComputedStyle(node, '::after').scale)
    await expect.poll(line).toBe('0 1')

    for (const [away, from] of [[99_999, 'top'], [0, 'bottom'], [99_999, 'top']] as const) {
      await scrollToWhat(page)
      await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('1'))
      await expect.poll(line).toMatch(/^1( 1)?$/)

      await scrollToY(page, away)

      await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('0'))
      await expect.poll(line).toBe('0 1')
      await expect(slides(page).first()).toHaveAttribute('data-from', from)
      await expect.poll(async () => (await styles(page, 'translate'))[0]).toBe(from === 'top' ? '-70px' : '70px')
    }
  })

  test('stays in sight when the language is switched, and on the next visit in English', async ({ page }) => {
    await page.setViewportSize(SHORT)
    await open(page)
    await scrollToWhat(page)
    await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('1'))

    await page.getByRole('button', { name: 'EN', exact: true }).click()

    await expect(page.locator('#what').getByText('Weekly diary')).toBeAttached()
    await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('1'))

    await page.reload()
    await expect(page.locator('#what').getByText('Weekly diary')).toBeAttached()
    await scrollToWhat(page)
    await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('1'))
  })

  test('stands still and whole under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize(DESKTOP)
    await open(page)

    expect(await styles(page, 'opacity')).toEqual(Array(11).fill('1'))
    expect(await styles(page, 'translate')).toEqual(Array(11).fill('none'))
  })

  test('never makes a phone scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 500 })
    await open(page)
    await expect.poll(() => styles(page, 'opacity')).toEqual(Array(11).fill('0'))

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    await scrollToWhat(page)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  })
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the new section has no WCAG A or AA violation in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.setViewportSize(DESKTOP)
    await open(page)

    const { violations } = await new AxeBuilder({ page }).include('#what').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()

    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  })
}
