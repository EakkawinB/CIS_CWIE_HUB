import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { signedInAs, stubApi } from './helpers'

// The guide draws no company screen: its table, card, badge and dialog patterns are followed (R29).
const COMPANY = {
  company_id: 'c0000000-0000-4000-8000-000000000001',
  company_name: 'บริษัท ตัวอย่าง จำกัด',
  industry: 'ซอฟต์แวร์',
  description: null,
  logo_url: null,
  email: 'hr@example.com',
  phone: '02-000-0000',
  address: null,
  province: 'กรุงเทพมหานคร',
  website: null,
  is_active: true,
  status: 'active',
  status_reason: null,
  show_on_landing: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
}
const PAUSED = {
  ...COMPANY,
  company_id: 'c0000000-0000-4000-8000-000000000002',
  company_name: 'สตูดิโอ ตัวอย่าง',
  province: 'นนทบุรี',
  status: 'paused',
  status_reason: 'รอปีหน้า',
  show_on_landing: false,
}
const FIELD = { job_field_id: 'd0000000-0000-4000-8000-000000000001', name: 'พัฒนาเว็บ', is_active: true }
const POSITION = {
  position_id: 'p0000000-0000-4000-8000-000000000001',
  company_id: COMPANY.company_id,
  position_name: 'Frontend Developer Intern',
  description: null,
  requirements: null,
  salary: 300,
  project_topic: null,
  capacity: 2,
  taken: 1,
  start_date: '2027-01-04',
  end_date: '2027-05-28',
  status: 'open',
  job_field_id: FIELD.job_field_id,
  required_skills: 'React',
  application_deadline: '2026-12-31',
}
const UNDATED = {
  ...POSITION,
  position_id: 'p0000000-0000-4000-8000-000000000002',
  company_id: PAUSED.company_id,
  position_name: 'UX/UI Intern',
  capacity: null,
  taken: 0,
  status: 'closed',
  job_field_id: null,
  application_deadline: null,
}

// The menu has its own tabs above (one of them is also "บริษัท").
const views = (page: Page) => page.getByRole('tablist', { name: 'บริษัทและตำแหน่งฝึกงาน' })

async function open(page: Page, data: { companies?: unknown[]; positions?: unknown[]; fields?: unknown[] } = {}) {
  signedInAs(page, 'staff')
  await stubApi(page, {
    '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/staffs/advisor-assignments/active-advisors': [],
    '/companies': data.companies ?? [COMPANY, PAUSED],
    '/positions': data.positions ?? [POSITION, UNDATED],
    '/job-fields': data.fields ?? [FIELD],
  })
  await page.goto('/staff?tab=companies')
  await expect(views(page).getByRole('tab', { name: 'บริษัท' })).toBeVisible()
}

const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text })
const dialog = (page: Page) => page.getByRole('dialog')

test('companies show province, business status, landing flag and position count', async ({ page }) => {
  await open(page)
  await expect(row(page, COMPANY.company_name)).toContainText('กรุงเทพมหานคร')
  await expect(row(page, COMPANY.company_name)).toContainText('ใช้งาน')
  await expect(row(page, COMPANY.company_name)).toContainText('แสดง')
  await expect(row(page, PAUSED.company_name)).toContainText('พักรับ')
  await expect(row(page, PAUSED.company_name)).toContainText('ไม่แสดง')
  await expect(page.getByRole('button', { name: 'ลบ' })).toHaveCount(0)
})

test('the search narrows the company list', async ({ page }) => {
  await open(page)
  await page.getByRole('searchbox').fill('นนทบุรี')
  await expect(row(page, PAUSED.company_name)).toBeVisible()
  await expect(row(page, COMPANY.company_name)).toHaveCount(0)
})

test('the company dialog asks for a reason only when the company is not active', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'เพิ่มบริษัท' }).click()
  await expect(dialog(page).getByLabel('ชื่อบริษัท')).toBeVisible()
  await expect(dialog(page).getByLabel('เหตุผล')).toHaveCount(0)
  await dialog(page).getByLabel('สถานะ').selectOption('blocked')
  await expect(dialog(page).getByLabel('เหตุผล')).toBeVisible()
})

test('a save that cannot go through keeps the dialog and what was typed', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'เพิ่มบริษัท' }).click()
  await dialog(page).getByLabel('ชื่อบริษัท').fill('บริษัท ใหม่')
  await dialog(page).getByRole('button', { name: 'บันทึก' }).click()
  await expect(dialog(page).getByRole('alert')).toContainText('บันทึกไม่สำเร็จ')
  await expect(dialog(page).getByLabel('ชื่อบริษัท')).toHaveValue('บริษัท ใหม่')
})

test('editing a company starts from what it holds', async ({ page }) => {
  await open(page)
  await row(page, PAUSED.company_name).getByRole('button', { name: 'แก้ไข' }).click()
  await expect(dialog(page).getByLabel('ชื่อบริษัท')).toHaveValue(PAUSED.company_name)
  await expect(dialog(page).getByLabel('เหตุผล')).toHaveValue('รอปีหน้า')
})

test('positions show places taken, the closing day in Buddhist years and the job field', async ({ page }) => {
  await open(page)
  await views(page).getByRole('tab', { name: 'ตำแหน่ง' }).click()
  await expect(row(page, POSITION.position_name)).toContainText('1/2')
  await expect(row(page, POSITION.position_name)).toContainText('31 ธ.ค. 2569')
  await expect(row(page, POSITION.position_name)).toContainText(FIELD.name)
  await expect(row(page, UNDATED.position_name)).toContainText('ไม่กำหนดวันปิดรับ')
})

test('with no job field yet the tab and the position form both say so', async ({ page }) => {
  await open(page, { fields: [] })
  await views(page).getByRole('tab', { name: 'สายงาน' }).click()
  await expect(page.getByText('ยังไม่มีสายงาน', { exact: true })).toBeVisible()
  await views(page).getByRole('tab', { name: 'ตำแหน่ง' }).click()
  await page.getByRole('button', { name: 'เพิ่มตำแหน่ง' }).click()
  await expect(dialog(page).getByText('ยังไม่มีสายงาน เพิ่มได้ที่แท็บสายงาน')).toBeVisible()
})

test('empty lists say so', async ({ page }) => {
  await open(page, { companies: [], positions: [] })
  await expect(page.getByText('ยังไม่มีบริษัท', { exact: true })).toBeVisible()
  await views(page).getByRole('tab', { name: 'ตำแหน่ง' }).click()
  await expect(page.getByText('ยังไม่มีตำแหน่ง', { exact: true })).toBeVisible()
})

for (const theme of ['light', 'dark'] as const) {
  test(`fits 360px and passes the accessibility scan in ${theme}`, async ({ page }) => {
    await page.addInitScript((value) => window.localStorage.setItem('cwie_theme', value), theme)
    await page.setViewportSize({ width: 360, height: 800 })
    await open(page)
    await expect(page.locator('html')).toHaveClass(theme === 'dark' ? /dark/ : /^((?!dark).)*$/)
    for (const tab of ['บริษัท', 'ตำแหน่ง', 'สายงาน']) {
      await views(page).getByRole('tab', { name: tab }).click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
      const { violations } = await new AxeBuilder({ page }).include('#staff-companies-module').analyze()
      expect(violations).toEqual([])
    }
    for (const [tab, button] of [['บริษัท', 'เพิ่มบริษัท'], ['ตำแหน่ง', 'เพิ่มตำแหน่ง']]) {
      await views(page).getByRole('tab', { name: tab }).click()
      await page.getByRole('button', { name: button }).click()
      await expect(dialog(page)).toBeVisible()
      // Scanned once the dialog has finished fading in.
      await dialog(page).evaluate((node) => Promise.all(node.getAnimations({ subtree: true }).map((a) => a.finished)))
      expect(await dialog(page).evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0)
      const { violations } = await new AxeBuilder({ page }).include('[role="dialog"]').analyze()
      expect(violations).toEqual([])
      await page.keyboard.press('Escape')
    }
  })
}
