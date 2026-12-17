import { expect, test } from '@playwright/test'
import { reply, signedInAs, stubApi } from './helpers'

// A profile answer without `gpax` at all, not just `null`.
const profile = { id: 1, student_id: '6500000000001', email: 'student@email.kmutnb.ac.th', first_name: 'Test', last_name: 'Student', major: 'CS' }

test('a profile without a GPAX never prints "undefined"', async ({ page }) => {
  signedInAs(page, 'student')
  await stubApi(page, {
    '/students/me': profile,
    '/students/me/advisor': {},
    '/students/me/timesheets': [],
    '/documents/me': [],
    '/documents/resume/me': reply({ detail: 'not found' }, 404),
    '/companies/browse': [],
  })
  await page.goto('/student')

  const overview = page.locator('#student-dashboard-overview')
  await expect(overview).toContainText('6500000000001')
  await expect(overview).not.toContainText('GPAX')

  await page.getByRole('button', { name: 'ข้อมูลส่วนตัว' }).first().click()
  const details = page.locator('#student-profile-module')
  await expect(details).toContainText('GPAX')
  await expect(details).not.toContainText('undefined')
})
