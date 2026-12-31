import { expect, test, type Page } from '@playwright/test'
import { reply, signedInAs, stubApi } from './helpers'

// Sidebar names and order follow docs/ui-guide.html; working tabs the guide does not
// have stay at the end (R23 item 24).
const MENUS: Record<string, string[]> = {
  student: ['หน้าหลัก', 'ตำแหน่งงาน', 'ใบสมัคร', 'Timesheet', 'การสอบ', 'เอกสาร', 'ประกาศ', 'บันทึกประจำสัปดาห์', 'ข้อมูลส่วนตัว'],
  staff: ['หน้าหลัก', 'นักศึกษา', 'ที่ฝึกและพี่เลี้ยง', 'การสอบ', 'เกรด', 'ตั้งค่า', 'เอกสาร', 'รายงาน', 'ข้อมูลส่วนตัว'],
  advisor: ['หน้าหลัก', 'นักศึกษา', 'การนิเทศ', 'การสอบ', 'เอกสาร', 'ตรวจบันทึกประจำสัปดาห์', 'ข้อมูลส่วนตัว'],
  mentor: ['หน้าหลัก', 'Timesheet', 'แบบประเมิน', 'นักศึกษา', 'ข้อมูลส่วนตัว'],
}

const menu = (page: Page) => page.getByRole('navigation', { name: 'Dashboard navigation' }).getByRole('button')

async function open(page: Page, role: string, path: string) {
  signedInAs(page, role)
  await stubApi(page, {
    '/me/profile': { email: `${role}@email.kmutnb.ac.th`, phone: null, roles: [role], active_role: role },
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/staffs/applications': { items: [], total: 0, page: 1, page_size: 100 },
    '/staffs/advisor-assignments': [],
    '/staffs/advisor-assignments/eligible-students': [],
    '/staffs/advisor-assignments/active-advisors': [],
    '/companies': [],
    '/positions': [],
    '/staffs/mentors': [],
  })
  await page.goto(path)
}

for (const [role, labels] of Object.entries(MENUS)) {
  test(`the ${role} sidebar has the guide's names in the guide's order`, async ({ page }) => {
    await open(page, role, '/profile')
    await expect(menu(page)).toHaveText(labels)
  })
}

test('the profile page sits inside the sidebar layout with no entry marked', async ({ page }) => {
  await open(page, 'staff', '/profile')
  await expect(page.getByRole('heading', { name: 'โปรไฟล์ของฉัน' })).toBeVisible()
  await expect(menu(page)).toHaveCount(MENUS.staff.length)
  await expect(page.locator('[aria-current="page"]')).toHaveCount(0)
  await expect(page).toHaveURL(/\/profile$/)

  await menu(page).filter({ hasText: 'เกรด' }).click()
  await expect(page).toHaveURL(/\/staff\?tab=evaluation$/)
})

test('placements is one menu entry with a tab for each screen it holds', async ({ page }) => {
  await open(page, 'staff', '/staff?tab=advisors')
  const tabs = page.getByRole('tablist', { name: 'ที่ฝึกและพี่เลี้ยง' }).getByRole('tab')
  await expect(tabs).toHaveText(['ใบสมัคร', 'อาจารย์ที่ปรึกษา', 'พี่เลี้ยง', 'ชั่วโมงและบันทึก', 'การนิเทศ', 'บริษัท', 'ข้อเสนอบริษัท'])
  await expect(tabs.filter({ hasText: 'อาจารย์ที่ปรึกษา' })).toHaveAttribute('aria-selected', 'true')
  await expect(menu(page).filter({ hasText: 'ที่ฝึกและพี่เลี้ยง' })).toHaveAttribute('aria-current', 'page')

  await tabs.filter({ hasText: /^บริษัท$/ }).click()
  await expect(page).toHaveURL(/tab=companies/)
})

// docs/ui-guide.html, "เมนูหน้าทำงาน": phone = bottom menu of four plus "เพิ่มเติม",
// tablet = the 56px icon rail, desktop = the 236px sidebar.
const bottom = (page: Page) => page.getByRole('navigation', { name: 'เมนูหลัก' }).getByRole('button')

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 780 } })

  test('the bottom menu holds four entries and the rest open from เพิ่มเติม', async ({ page }) => {
    await open(page, 'staff', '/staff')
    await expect(page.getByRole('navigation', { name: 'Dashboard navigation' })).toBeHidden()
    await expect(bottom(page)).toHaveText(['หน้าหลัก', 'นักศึกษา', 'ที่ฝึกและพี่เลี้ยง', 'การสอบ', 'เพิ่มเติม'])

    await bottom(page).filter({ hasText: 'เพิ่มเติม' }).click()
    const sheet = page.getByRole('dialog', { name: 'เพิ่มเติม' })
    await expect(sheet.getByRole('button')).toHaveText(['เกรด', 'ตั้งค่า', 'เอกสาร', 'รายงาน', 'ข้อมูลส่วนตัว'])

    await sheet.getByRole('button', { name: 'ตั้งค่า' }).click()
    await expect(sheet).toBeHidden()
    await expect(page).toHaveURL(/tab=settings/)
    // the fourth place follows the current screen, as in the guide's mocks
    await expect(bottom(page)).toHaveText(['หน้าหลัก', 'นักศึกษา', 'ที่ฝึกและพี่เลี้ยง', 'ตั้งค่า', 'เพิ่มเติม'])
    await expect(bottom(page).filter({ hasText: 'ตั้งค่า' })).toHaveAttribute('aria-current', 'page')
  })

  test('a mentor has the three entries of the guide', async ({ page }) => {
    await open(page, 'mentor', '/mentor')
    await expect(bottom(page)).toHaveText(['หน้าหลัก', 'Timesheet', 'แบบประเมิน', 'เพิ่มเติม'])
  })
})

for (const [name, width, sidebar] of [['tablet', 800, 56], ['desktop', 1280, 236]] as const) {
  test(`the ${name} sidebar is ${sidebar}px wide and there is no bottom menu`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await open(page, 'staff', '/staff')
    await expect(menu(page)).toHaveCount(MENUS.staff.length)
    const box = await page.locator('#dashboard-sidebar').boundingBox()
    expect(box?.width).toBe(sidebar)
    // the role caption is not cut off
    const cut = await page
      .locator('#dashboard-sidebar')
      .evaluate((aside) => [...aside.querySelectorAll('.truncate')].some((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1))
    expect(cut).toBe(false)
    await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toBeHidden()
  })
}
