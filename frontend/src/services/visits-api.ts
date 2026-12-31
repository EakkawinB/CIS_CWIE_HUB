// Module 7 (R10, R12, R40): the two co-op visit rounds of a placement.
import api from './api'

/** Every role sees this much of an appointment. */
export interface Visit {
  visit_id: string
  round_no: number
  status: 'scheduled' | 'completed' | 'cancelled'
  visit_at: string
  location: string
  waiting_new_date: boolean
}

interface Answered {
  acknowledged_at: string | null
  reschedule_reason: string | null
  reschedule_requested_at: string | null
  reschedule_answered_at: string | null
}

export interface StudentVisit extends Visit, Answered {
  locked: boolean
  can_request: boolean
}

export interface VisitFile {
  file_id: string
  file_name: string
}

export interface AdvisorVisit extends Visit, Answered {
  outside_window_reason: string | null
  findings: string | null
  mentor_notes: string | null
  student_progress: string | null
  submitted_at: string | null
  author_name: string | null
  files: VisitFile[]
  updated_at: string
  /** True when an e-mail about this change did not go out. */
  email_failed?: boolean
}

export interface Round<V = Visit> {
  round_no: number
  visit: V | null
}

export interface AdvisorRound extends Round<AdvisorVisit> {
  window_starts_on: string | null
  window_ends_on: string | null
}

interface Placed {
  internship_id: string
  student_id: number
  student_code: string | null
  student_name: string
  company_name: string
  start_date: string | null
  end_date: string | null
  complete: boolean
}

export interface MentorStudentVisits extends Placed {
  advisor_name: string | null
  rounds: Round[]
}

export interface AdvisorStudentVisits extends Placed {
  writable: boolean
  advisor_name: string | null
  student_email: string | null
  student_phone: string | null
  rounds: AdvisorRound[]
}

export interface StudentVisits {
  advisor_name: string | null
  advisor_email: string | null
  complete: boolean
  rounds: Round<StudentVisit>[]
}

export interface VisitWindows {
  round1_starts_on: string | null
  round1_ends_on: string | null
  round2_starts_on: string | null
  round2_ends_on: string | null
}

export interface Appointment {
  /** With the +07:00 offset: the server takes no time without one. */
  visit_at: string
  location: string
  outside_window_reason?: string
}

export interface ReportText {
  findings: string
  mentor_notes: string
  student_progress: string
}

type Link = { download_url: string }
/** What the student had on screen, so a change made meanwhile is noticed. */
type Seen = Pick<Visit, 'visit_id' | 'visit_at' | 'location'>

const id = encodeURIComponent
const advisorVisit = (visitId: string) => `/advisors/me/visits/${id(visitId)}`
const seen = (visit: Seen) => `/students/me/visits/${id(visit.visit_id)}`

/** A list that is not one is shown as empty, not as a broken page. */
const list = <T>(data: T[] | undefined) => (Array.isArray(data) ? data : [])
const withRounds = <T extends { rounds: unknown[] }>(data: T[]) => list(data).filter((row) => Array.isArray(row.rounds))

export const visitsApi = {
  mine: async (): Promise<StudentVisits> => {
    const { data } = await api.get<StudentVisits>('/students/me/visits')
    return { ...data, rounds: list(data?.rounds) }
  },
  acknowledge: async (visit: Seen) =>
    (await api.post<StudentVisit>(`${seen(visit)}/acknowledge`, { visit_at: visit.visit_at, location: visit.location })).data,
  requestReschedule: async (visit: Seen, reason: string) =>
    (
      await api.post<StudentVisit>(`${seen(visit)}/reschedule-request`, {
        visit_at: visit.visit_at,
        location: visit.location,
        reason,
      })
    ).data,

  mentorVisits: async () => withRounds((await api.get<MentorStudentVisits[]>('/mentors/me/visits')).data),

  advisorVisits: async () => withRounds((await api.get<AdvisorStudentVisits[]>('/advisors/me/visits')).data),
  schedule: async (internshipId: string, roundNo: number, body: Appointment) =>
    (
      await api.post<AdvisorVisit>(`/advisors/me/internships/${id(internshipId)}/visits`, {
        round_no: roundNo,
        ...body,
      })
    ).data,
  change: async (visitId: string, body: Appointment & { updated_at: string }) =>
    (await api.patch<AdvisorVisit>(advisorVisit(visitId), body)).data,
  cancel: async (visitId: string, reason: string, updatedAt: string) =>
    (await api.post<AdvisorVisit>(`${advisorVisit(visitId)}/cancel`, { reason, updated_at: updatedAt })).data,
  keepDate: async (visitId: string, updatedAt: string) =>
    (await api.post<AdvisorVisit>(`${advisorVisit(visitId)}/keep-date`, { updated_at: updatedAt })).data,
  saveReport: async (visitId: string, body: ReportText) =>
    (await api.put<AdvisorVisit>(`${advisorVisit(visitId)}/report`, body)).data,
  sendReport: async (visitId: string, body: ReportText) =>
    (await api.post<AdvisorVisit>(`${advisorVisit(visitId)}/report/submit`, body)).data,
  attach: async (visitId: string, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return (
      await api.post<VisitFile>(`${advisorVisit(visitId)}/files`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    ).data
  },
  removeFile: async (visitId: string, fileId: string) => {
    await api.delete(`${advisorVisit(visitId)}/files/${id(fileId)}`)
  },
  advisorFile: async (fileId: string) => (await api.get<Link>(`/advisors/me/visit-files/${id(fileId)}`)).data,

  staffVisits: async () => withRounds((await api.get<AdvisorStudentVisits[]>('/staffs/visits')).data),
  reopen: async (visitId: string, reason: string) =>
    (await api.post(`/staffs/visits/${id(visitId)}/reopen`, { reason })).data,
  staffFile: async (fileId: string) => (await api.get<Link>(`/staffs/visit-files/${id(fileId)}`)).data,
  windows: async (): Promise<VisitWindows> => {
    const { data } = await api.get<VisitWindows>('/staffs/visit-settings')
    return {
      round1_starts_on: data?.round1_starts_on ?? null,
      round1_ends_on: data?.round1_ends_on ?? null,
      round2_starts_on: data?.round2_starts_on ?? null,
      round2_ends_on: data?.round2_ends_on ?? null,
    }
  },
  saveWindows: async (body: VisitWindows) => (await api.put<VisitWindows>('/staffs/visit-settings', body)).data,
}
