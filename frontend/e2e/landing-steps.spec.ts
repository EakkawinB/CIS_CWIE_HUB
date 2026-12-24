// docs/ui-guide.html "steps timeline": numbered dots and a line that follows the scroll
// (/* steps timeline */ and #steps-dots-js, Night 2026-12-24).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { stubApi } from './helpers'

const LANDING = { positions: [], companies: [], eligibility: { min_gpax: 2.25, min_earned_credits: 78 } }
const DESKTOP = { width: 1280, height: 800 }
const PHONE = { width: 390, height: 844 }

const dots = (page: Page) => page.locator('#steps [data-step-dot]')
const line = (page: Page) => page.locator('#steps [data-steps-line]')
const reached = (page: Page) => page.locator('#steps li.sd-on')
const textOpacity = (page: Page) =>
  page.locator('#steps li h3').evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).opacity))

async function open(page: Page, viewport = DESKTOP) {
  await page.setViewportSize(viewport)
  await stubApi(page, { '/public/landing': LANDING })
  await page.goto('/')
  await expect(page.locator('#hero')).toHaveAttribute('data-mounted', 'true')
}

/** Puts the top of the list `fromTop` of the way down the screen. */
const scrollList = (page: Page, fromTop: number) =>
  page.locator('#steps [data-steps-timeline]').evaluate((node, at) => {
    window.scrollTo({ top: window.scrollY + node.getBoundingClientRect().top - window.innerHeight * at, behavior: 'instant' })
  }, fromTop)

const centres = (page: Page) =>
  dots(page).evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect()
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    })
  )

test('six numbered dots stand in one row on a desktop, with the line through their centres', async ({ page }) => {
  await open(page)
  await scrollList(page, 0.1)

  await expect(dots(page)).toHaveText(['1', '2', '3', '4', '5', '6'])
  await expect(reached(page)).toHaveCount(6)
  const at = await centres(page)
  expect(new Set(at.map((dot) => Math.round(dot.y))).size).toBe(1)
  await expect.poll(async () => Math.abs((await line(page).boundingBox())!.width - (at[5].x - at[0].x))).toBeLessThan(2)
  const box = (await line(page).boundingBox())!
  expect(Math.abs(box.x - at[0].x)).toBeLessThan(2)
  expect(Math.abs(box.y + box.height / 2 - at[0].y)).toBeLessThan(2)
})

test('the line draws slowly down the scroll and draws back on the way up', async ({ page }) => {
  await open(page)

  // Still below the screen: nothing is reached and the words are faint.
  await expect(reached(page)).toHaveCount(0)
  await expect.poll(() => textOpacity(page)).toEqual(Array(6).fill('0.38'))

  // A jump does not finish the line at once: a full line takes about 1.6 s.
  await scrollList(page, 0.1)
  await page.waitForTimeout(400)
  expect(await reached(page).count()).toBeLessThan(6)
  await expect(reached(page)).toHaveCount(6)
  await expect(page.locator('#steps li.sd-cur')).toHaveCount(1)
  await expect(page.locator('#steps li').last()).toHaveClass(/sd-cur/)
  await expect.poll(() => textOpacity(page)).toEqual(Array(6).fill('1'))

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await expect(reached(page)).toHaveCount(0)
  await expect.poll(() => textOpacity(page)).toEqual(Array(6).fill('0.38'))
})

test('stops part way, with the ring on the latest step only', async ({ page }) => {
  await open(page)
  // On a desktop the line is half drawn when the list is 62% of the way down the screen.
  await scrollList(page, 0.625)

  await expect(reached(page)).toHaveCount(3)
  await page.waitForTimeout(1000)
  await expect(reached(page)).toHaveCount(3)
  await expect(page.locator('#steps li').nth(2)).toHaveClass(/sd-cur/)
})

test('runs down the side on a phone', async ({ page }) => {
  await open(page, PHONE)
  await scrollList(page, -0.3)

  await expect(reached(page)).toHaveCount(6)
  const at = await centres(page)
  expect(new Set(at.map((dot) => Math.round(dot.x))).size).toBe(1)
  await expect.poll(async () => Math.abs((await line(page).boundingBox())!.height - (at[5].y - at[0].y))).toBeLessThan(2)
  const box = (await line(page).boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - at[0].x)).toBeLessThan(2)
  expect(Math.abs(box.y - at[0].y)).toBeLessThan(2)
})

for (const [name, viewport] of [['desktop', DESKTOP], ['phone', PHONE]] as const) {
  test(`is complete and still under reduced motion (${name})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, viewport)

    // Not scrolled to, and already whole: line from the first dot to the last, words solid.
    expect(await textOpacity(page)).toEqual(Array(6).fill('1'))
    await expect(dots(page).first()).toHaveCSS('background-color', await dots(page).last().evaluate((node) => getComputedStyle(node).backgroundColor))
    await expect(dots(page).first()).toHaveCSS('color', 'rgb(255, 255, 255)')
    const at = await centres(page)
    const box = (await line(page).boundingBox())!
    const [length, span] = name === 'desktop' ? [box.width, at[5].x - at[0].x] : [box.height, at[5].y - at[0].y]
    expect(Math.abs(length - span)).toBeLessThan(2)
  })
}

test('keeps what was reached when the language is switched', async ({ page }) => {
  await open(page)
  await scrollList(page, 0.1)
  await expect(reached(page)).toHaveCount(6)

  await page.locator('header nav').getByRole('button', { name: 'EN' }).click()
  await expect(page.locator('#steps h2')).toHaveText('Co-op steps')
  await expect(reached(page)).toHaveCount(6)
  await expect.poll(() => textOpacity(page)).toEqual(Array(6).fill('1'))
})

for (const scheme of ['light', 'dark'] as const) {
  test(`has no accessibility violations once drawn (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await open(page)
    await scrollList(page, 0.1)
    await expect(reached(page)).toHaveCount(6)
    await expect.poll(() => textOpacity(page)).toEqual(Array(6).fill('1'))

    const results = await new AxeBuilder({ page }).include('#steps').analyze()
    expect(results.violations).toEqual([])
  })
}
