import { expect, test } from '@playwright/test'
import { collectPageErrors, stubApi } from './helpers'

test('landing page renders', async ({ page }) => {
  const errors = collectPageErrors(page)
  await stubApi(page)

  const response = await page.goto('/')

  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(errors).toEqual([])
})

test('login with an email OTP reaches the student area', async ({ page }) => {
  const errors = collectPageErrors(page)
  await stubApi(page, {
    '/auth/request-otp': { message: 'sent' },
    '/auth/verify-otp': { access_token: 'test-token', role: 'student', profile_id: '1' },
  })

  // The labels below are the English ones; Thai is the default.
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'))
  await page.goto('/login')
  await page.locator('input[type="email"]').fill('s0000000000000@email.kmutnb.ac.th')
  await page.locator('form button[type="submit"]').click()

  const digits = page.locator('input[inputmode="numeric"]')
  await expect(digits).toHaveCount(6)
  await digits.first().click()
  await page.keyboard.type('123456')
  // Checked before leaving: the dashboard behind the redirect only sees stub data.
  expect(errors).toEqual([])
  await page.getByRole('button', { name: 'Verify', exact: true }).click()

  await page.waitForURL('**/student**')
  expect(await page.evaluate(() => localStorage.getItem('cis_cwie_token'))).toBe('test-token')
})
