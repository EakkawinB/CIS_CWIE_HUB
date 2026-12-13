import { expect, test, type Page } from '@playwright/test'
import { stubApi } from './helpers'

const SETTINGS = {
  maintenance_mode: false,
  otp_ttl_seconds: 180,
  max_upload_size_mb: 10,
  updated_by: null,
  updated_at: null,
}

async function openSystemConfig(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('cis_cwie_auth', JSON.stringify({ email: 'admin@kmutnb.ac.th', role: 'admin', profile_id: '1' }))
    localStorage.setItem('cis_cwie_token', 'fake')
  })
  // The admin workspace loads its overview before it shows any module.
  await stubApi(page, {
    '/statistics/overview': { total_students: 0, total_advisors: 0, total_companies: 0, completion_rate: 0 },
    '/auth/me': { user: { email: 'admin@kmutnb.ac.th', role: 'admin', profile_id: '1' }, permissions: [] },
    '/admin/settings': SETTINGS,
    '/system/status': { maintenance_mode: false },
  })
  await page.goto('/dashboard?tab=system-config')
}

const SAVED = 'บันทึกค่าแล้ว แต่ยังไม่มีผลกับระบบที่ทำงานอยู่'

test('saving settings leaves the OTP value alone and shows a toast that closes itself', async ({ page }) => {
  await openSystemConfig(page)
  await expect(page.locator('input[type="number"][readonly]')).toHaveValue('180')

  const patch = page.waitForRequest((request) => request.method() === 'PATCH')
  await page.locator('#admin-system-config-module button[type="submit"]').click()

  expect((await patch).postDataJSON()).not.toHaveProperty('otp_ttl_seconds')
  const toast = page.getByText(SAVED)
  await expect(toast).toBeVisible()
  // docs/ui-guide.md: success closes after 4 seconds, bottom right on desktop.
  const box = await toast.boundingBox()
  expect(box!.x).toBeGreaterThan(page.viewportSize()!.width / 2)
  await expect(toast).toBeHidden({ timeout: 4_700 })
})

test('on a phone the toast sits at the bottom centre', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await openSystemConfig(page)

  await page.locator('#admin-system-config-module button[type="submit"]').click()

  const box = await page.getByText(SAVED).boundingBox()
  expect(box!.y).toBeGreaterThan(600)
  expect(box!.x + box!.width / 2).toBeGreaterThan(120)
  expect(box!.x + box!.width / 2).toBeLessThan(270)
})
