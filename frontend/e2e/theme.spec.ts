import { expect, test } from '@playwright/test'
import { collectPageErrors, stubApi } from './helpers'

const cssVar = (name: string) => `getComputedStyle(document.documentElement).getPropertyValue('${name}').trim().toLowerCase()`

test.describe('a new visitor with an English browser', () => {
  test.use({ locale: 'en-US' })

  test('starts in Thai', async ({ page }) => {
    await stubApi(page)
    await page.goto('/')

    await expect(page.locator('html')).toHaveAttribute('lang', 'th')
  })

  test('keeps English after choosing it, without page errors', async ({ page }) => {
    const errors = collectPageErrors(page)
    await stubApi(page)
    await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))

    await page.goto('/')

    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(errors).toEqual([])
  })
})

for (const [scheme, primary] of [['light', '#7b1c3e'], ['dark', '#9b2a52']] as const) {
  test(`${scheme} theme uses the brand colour and font`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme })
    await stubApi(page)

    await page.goto('/')

    await expect.poll(() => page.evaluate(cssVar('--primary'))).toBe(primary)
    const font = await page.evaluate(() => getComputedStyle(document.body).fontFamily)
    expect(font).toMatch(/IBM.?Plex.?Sans.?Thai/i)
  })
}
