import { expect, test, type Page } from '@playwright/test'
import { stubApi } from './helpers'

const LANDING = { positions: [], companies: [], eligibility: { min_gpax: 2.25, min_earned_credits: 78 } }

async function open(page: Page) {
  await stubApi(page, { '/public/landing': LANDING })
  await page.goto('/')
}

test('a light follows the mouse and the hero card leans toward it', async ({ page }) => {
  await open(page)
  const spot = page.locator('.landing-spot')
  const card = page.locator('#hero [data-preview-card]')
  await expect(card).toBeVisible()

  await expect(async () => {
    await page.mouse.move(200, 200)
    await page.mouse.move(260, 240)
    await expect(spot).toHaveAttribute('data-hot', 'true', { timeout: 500 })
  }).toPass()
  await expect.poll(() => spot.evaluate((node) => node.style.transform)).toContain('260px, 240px')

  await expect(async () => {
    const box = (await card.boundingBox())!
    await page.mouse.move(box.x + 30, box.y + 30)
    await page.mouse.move(box.x + 40, box.y + 40)
    await expect(card).toHaveAttribute('data-tilting', 'true', { timeout: 500 })
  }).toPass()
  expect(await card.evaluate((node) => node.style.transform)).toContain('rotate3d')

  await page.mouse.move(5, 890)
  await expect(card).not.toHaveAttribute('data-tilting', 'true')
})

test('under reduced motion there is no light and no tilt', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page)
  const card = page.locator('#hero [data-preview-card]')
  await expect(card).toBeVisible()
  const box = (await card.boundingBox())!
  await page.mouse.move(box.x + 30, box.y + 30)
  await page.mouse.move(box.x + 60, box.y + 60)
  await page.waitForTimeout(300)

  await expect(page.locator('.landing-spot')).toBeHidden()
  await expect(card).not.toHaveAttribute('data-tilting', 'true')
})
