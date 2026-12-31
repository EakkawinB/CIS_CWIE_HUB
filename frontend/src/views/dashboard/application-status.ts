// The eight application statuses (R7): wording and badge colours of docs/ui-guide.html
// pages p-apps and p-appstaff.
import type { DashboardTone } from '@/components/dashboard/dashboard-primitives'
import { getApiRefusal, type ApplicationResponseDto, type ApplicationStatus } from '@/src/services/api'

type Language = 'th' | 'en'

const STUDENT: Record<ApplicationStatus, Record<Language, string>> = {
  pending_review: { th: 'รอผลการสัมภาษณ์', en: 'Waiting for interview result' },
  interview_passed: { th: 'ผ่านสัมภาษณ์ รอบริษัทเลือก', en: 'Interview passed · waiting for company' },
  interview_rejected: { th: 'ไม่ผ่านสัมภาษณ์', en: 'Interview not passed' },
  placement_offered: { th: 'ผ่าน · รอยืนยันที่ฝึก', en: 'Passed · confirm placement' },
  placement_rejected: { th: 'ไม่ผ่าน', en: 'Not passed' },
  confirmed: { th: 'ยืนยันที่ฝึกแล้ว', en: 'Confirmed' },
  declined: { th: 'ปฏิเสธที่ฝึก', en: 'Declined' },
  withdrawn: { th: 'ถอนแล้ว', en: 'Withdrawn' },
}

// Where the guide words a status differently on the staff page.
const STAFF: Partial<Record<ApplicationStatus, Record<Language, string>>> = {
  interview_passed: { th: 'ผ่านสัมภาษณ์', en: 'Interview passed' },
  placement_offered: { th: 'ได้รับเลือก · รอนักศึกษายืนยัน', en: 'Offered · awaiting student' },
}

const NO_APPOINTMENT = { th: 'รอนัดสัมภาษณ์', en: 'Waiting for an interview' }

const TONES: Record<ApplicationStatus, DashboardTone> = {
  pending_review: 'warning',
  interview_passed: 'info',
  interview_rejected: 'destructive',
  placement_offered: 'success',
  placement_rejected: 'destructive',
  confirmed: 'success',
  declined: 'neutral',
  withdrawn: 'neutral',
}

export const OPEN_STATUSES: readonly ApplicationStatus[] = ['pending_review', 'interview_passed', 'placement_offered']

export function applicationBadge(
  application: Pick<ApplicationResponseDto, 'status' | 'interview_at'>,
  language: Language,
  audience: 'student' | 'staff'
) {
  const { status } = application
  const label =
    status === 'pending_review' && !application.interview_at
      ? NO_APPOINTMENT[language]
      : ((audience === 'staff' ? STAFF[status]?.[language] : undefined) ?? STUDENT[status]?.[language] ?? status)
  return { label, tone: TONES[status] ?? ('neutral' as DashboardTone) }
}

const THAI_DAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']

/** "พฤ 17 ธ.ค. 2569 10:00 น." / "Thu 17 Dec 2026 10:00", always in Bangkok time (R8). */
export function interviewTime(iso: string, language: Language) {
  const parts = new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Bangkok',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  // The browser's short Thai weekdays are whole words ("จันทร์"); the guide writes "พฤ".
  const weekday =
    language === 'th' ? THAI_DAYS[new Date(Date.parse(iso) + 7 * 3600_000).getUTCDay()] : get('weekday')
  const day = `${weekday} ${get('day')} ${get('month')} ${get('year')}`
  return `${day} ${get('hour')}:${get('minute')}${language === 'th' ? ' น.' : ''}`
}

// The server explains a refusal in Thai; these are the same reasons in English.
const REFUSALS_EN: Record<string, string> = {
  wrong_status: 'This has already moved to another status',
  already_open: 'There is already an application in progress for this position',
  closed: 'This position is no longer taking applications',
  has_internship: 'A placement has already been confirmed',
  position_full: 'Every place in this position is taken',
  applied_before: 'This position cannot be applied to again',
  limit_reached: 'The number of applications allowed at once has been reached',
  company_unavailable: 'The company is blocked or removed',
  confirm_closed: 'The department has not opened confirming in the system yet',
  documents_not_set: 'The department has not listed the documents yet, so nothing can be confirmed',
  documents_missing: 'Some required documents are not approved yet',
  file: 'This file type or size is not accepted',
  approved: 'This document is approved and cannot be replaced. Ask department staff',
  changed: 'This changed after you opened it. Look again before deciding',
  confirmed: 'The student has confirmed a placement, so the approval cannot be undone',
  name_taken: 'A document with this name already exists',
  template_not_required: 'A template is only for download and cannot be required',
  no_resume: 'There is no resume on your profile yet',
  start_passed: 'The start date has passed. Ask department staff to change the dates first',
  dates_missing: 'This application has no start and end dates. Ask department staff',
  already_started: 'The internship has started, so it cannot be cancelled',
  no_capacity: 'Enter the number of places for this position first',
  no_dates: 'Enter the start and end dates of this position first',
  pending_exists: 'A proposal is already waiting',
  already_decided: 'This proposal has already been decided or cancelled',
  company_not_active: 'Choose a company that is in business',
  job_field: 'Choose a job field that is still in use',
  attachment: 'Attach a PDF, JPG or PNG within the size limit',
  no_current_year: 'No current academic year is set',
  no_placement: 'There is no confirmed placement for this',
  has_mentor: 'This student already has a mentor. Ask department staff to change it',
  invitation_open: 'Mentor details were already sent',
  email_taken: 'This email belongs to a student, advisor or staff account',
  invalid: 'This link does not work',
  used: 'This link was already used',
  expired: 'This link has expired',
  otp_required: 'Confirm a one-time code for this email first',
  retry: 'That could not be saved. Please try again',
  week_not_open: 'That week has not started yet',
  locked: 'This was already sent and cannot be edited',
  read_only: 'The internship has ended. Read only',
  no_file: 'Attach a file before sending',
  reason_required: 'Please give a reason',
  week_has_work: 'That week already has a diary or a timesheet, so it cannot be shortened or removed',
  outside_placement: 'The visit must be inside the internship dates',
  round_order: 'Round 1 comes first and round 2 must be later. Cancel round 2 before round 1',
  outside_window: 'This date is outside the round window. Please give a reason',
  already_scheduled: 'This round is already scheduled',
  no_request: 'No request to move is waiting',
  too_early: 'The report can be sent after the appointment time',
  incomplete: "Fill in the findings and the student's progress before sending",
  too_late: 'The appointment time has passed, so it cannot be moved',
  already_requested: 'Only one request per round',
  not_completed: 'Only a sent report can be reopened',
  too_many_files: 'At most 5 files can be attached',
}

export function refusalText(error: unknown, language: Language, fallback: string) {
  const refusal = getApiRefusal(error)
  if (!refusal) return fallback
  return language === 'th' ? refusal.message : (REFUSALS_EN[refusal.code] ?? fallback)
}

/** Only web addresses become links; anything else typed there stays text. */
export const isWebLink = (value: string) => /^https?:\/\//i.test(value)
