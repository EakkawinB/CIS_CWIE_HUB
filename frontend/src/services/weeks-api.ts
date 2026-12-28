// Module 6 (R4, R12, R39): a placement's weeks, their diary and timesheet.
import api from './api'

export interface DiaryEntry {
  diary_id: string
  work_content: string
  problems: string | null
  status: 'draft' | 'submitted' | 'acknowledged' | 'returned'
  submitted_at: string | null
  late: boolean
  review_note: string | null
  updated_at: string
}

export interface TimesheetEntry {
  timesheet_id: string
  status: 'draft' | 'submitted' | 'approved' | 'revision_requested'
  reported_hours: number | null
  approved_hours: number | null
  submitted_at: string | null
  late: boolean
  review_note: string | null
  updated_at: string
}

export interface Week {
  period_id: string
  week_no: number
  start_date: string
  end_date: string
  due_at: string
  open: boolean
  diary: DiaryEntry | null
  timesheet: TimesheetEntry | null
}

export interface Weeks {
  internship_id: string | null
  writable: boolean
  confirmed_hours: number
  min_total_hours: number | null
  weeks: Week[]
}

/** What a reviewer's list adds to an entry. */
export interface WeekOwner {
  student_code: string
  student_name: string
  company_name: string
  week_no: number
  start_date: string
  end_date: string
  due_at: string
}
export type DiaryRow = DiaryEntry & WeekOwner
export type TimesheetRow = TimesheetEntry & WeekOwner

export interface DiaryText {
  work_content: string
  problems: string
}

export interface WeekStudent {
  student_id: number
  student_code: string
  student_name: string
  company_name: string
}

type Link = { download_url: string }

const id = encodeURIComponent
const week = (periodId: string) => `/students/me/weeks/${id(periodId)}`

/** A list that is not one is shown as empty, not as a broken page. */
const list = <T>(data: T[]) => (Array.isArray(data) ? data : [])

export const weeksApi = {
  mine: async () => (await api.get<Weeks>('/students/me/weeks')).data,
  saveDiary: async (periodId: string, body: DiaryText) =>
    (await api.put<DiaryEntry>(`${week(periodId)}/diary`, body)).data,
  sendDiary: async (periodId: string, body: DiaryText) =>
    (await api.post<DiaryEntry>(`${week(periodId)}/diary/submit`, body)).data,
  attachTimesheet: async (periodId: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return (
      await api.put<TimesheetEntry>(`${week(periodId)}/timesheet`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data
  },
  sendTimesheet: async (periodId: string, hours: number) =>
    (await api.post<TimesheetEntry>(`${week(periodId)}/timesheet/submit`, { reported_hours: hours })).data,
  myTimesheetFile: async (timesheetId: string) =>
    (await api.get<Link>(`/students/me/timesheets/${id(timesheetId)}/file`)).data,

  advisorDiaries: async () => list((await api.get<DiaryRow[]>('/advisors/me/diaries')).data),
  reviewDiary: async (diaryId: string, body: { decision: 'acknowledged' | 'returned'; updated_at: string; note?: string }) =>
    (await api.patch<DiaryEntry>(`/advisors/me/diaries/${id(diaryId)}`, body)).data,

  mentorTimesheets: async () => list((await api.get<TimesheetRow[]>('/mentors/me/timesheets')).data),
  reviewTimesheet: async (
    timesheetId: string,
    body: { decision: 'approved' | 'revision_requested'; updated_at: string; approved_hours?: number; note?: string }
  ) => (await api.patch<TimesheetEntry>(`/mentors/me/timesheets/${id(timesheetId)}`, body)).data,
  mentorTimesheetFile: async (timesheetId: string) =>
    (await api.get<Link>(`/mentors/me/timesheets/${id(timesheetId)}/file`)).data,

  students: async () => list((await api.get<WeekStudent[]>('/staffs/weeks/students')).data),
  studentWeeks: async (studentId: number) => (await api.get<Weeks>(`/staffs/students/${studentId}/weeks`)).data,
  staffTimesheetFile: async (timesheetId: string) =>
    (await api.get<Link>(`/staffs/timesheets/${id(timesheetId)}/file`)).data,
  reopen: async (kind: 'diaries' | 'timesheets', entryId: string, reason: string) =>
    (await api.post(`/staffs/${kind}/${id(entryId)}/reopen`, { reason })).data,
  hours: async () => (await api.get<{ min_total_hours: number | null }>('/staffs/hours-settings')).data,
  saveHours: async (min_total_hours: number | null) =>
    (await api.put('/staffs/hours-settings', { min_total_hours })).data,
}
