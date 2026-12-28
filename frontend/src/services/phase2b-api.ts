import axios from 'axios'

import api from './api'

export interface MentorStudentDto {
  student_id: number
  student_code: string | null
  student_name: string
  email: string
  internship_id: string
  company_name: string
  position_name: string
  internship_status: string
  start_date: string | null
  end_date: string | null
}

export interface EvaluationDto {
  evaluation_id: string
  student_id: number
  student_code: string | null
  student_name: string
  internship_id: string
  company_name: string
  position_name: string
  mentor_id: string
  period: string
  criteria_scores: Record<string, number>
  total_score: number
  comments: string | null
  created_at: string
  updated_at: string
}

export interface EvaluationCreateDto {
  student_id: number
  period: string
  criteria_scores: Record<string, number>
  total_score: number
  comments?: string | null
}

export async function getMentorStudents(): Promise<MentorStudentDto[]> {
  const response = await api.get<MentorStudentDto[]>('/mentors/me/students')
  return Array.isArray(response.data) ? response.data : []
}

export async function getMentorEvaluations(): Promise<EvaluationDto[]> {
  const response = await api.get<EvaluationDto[]>('/mentors/me/evaluations')
  return Array.isArray(response.data) ? response.data : []
}

export async function createMentorEvaluation(
  data: EvaluationCreateDto
): Promise<EvaluationDto> {
  const response = await api.post<EvaluationDto>(
    '/mentors/me/evaluations',
    data
  )
  return response.data
}

export function getPhase2BErrorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? error.response?.status ?? null : null
}

export function getPhase2BErrorDetail(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null
  const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const first = detail[0] as { msg?: unknown } | undefined
    return typeof first?.msg === 'string' ? first.msg : null
  }
  return null
}

export function getPhase2BErrorMessage(
  error: unknown,
  language: 'en' | 'th'
): string {
  const status = getPhase2BErrorStatus(error)
  const detail = getPhase2BErrorDetail(error) ?? ''

  if (status === 409) {
    if (detail.includes('overlaps an existing entry')) {
      return language === 'th'
        ? 'สัปดาห์นี้มีใบลงเวลาอยู่แล้ว กรุณาเลือกช่วงเวลาอื่น'
        : 'This week already has a timesheet. Choose another week.'
    }
    if (detail.includes('already been reviewed')) {
      return language === 'th'
        ? 'ใบลงเวลานี้ถูกตรวจแล้ว ไม่สามารถตรวจซ้ำได้'
        : 'This timesheet has already been reviewed.'
    }
    if (detail.includes('timesheet for this week already exists')) {
      return language === 'th'
        ? 'สัปดาห์นี้มีใบลงเวลาอยู่แล้ว กรุณาเลือกช่วงเวลาอื่น'
        : 'This week already has a timesheet. Choose another week.'
    }
    if (detail.includes('already exists')) {
      return language === 'th'
        ? 'มีผลการประเมินของรอบนี้แล้ว'
        : 'An evaluation for this period already exists.'
    }
    if (detail.includes('outside the internship period')) {
      return language === 'th'
        ? 'ช่วงสัปดาห์อยู่นอกระยะเวลาฝึกงาน'
        : 'The selected week is outside the internship period.'
    }
  }

  if (status === 403) {
    if (detail.includes('Not your assigned student')) {
      return language === 'th'
        ? 'ไม่สามารถตรวจใบลงเวลาของนักศึกษาที่ไม่ได้อยู่ในความดูแลของคุณได้'
        : 'You cannot review a timesheet outside your assigned students.'
    }
    if (detail.includes('not under your company')) {
      return language === 'th'
        ? 'นักศึกษาที่เลือกไม่ได้อยู่ในบริษัทของคุณ'
        : 'The selected student is not under your company.'
    }
    if (detail.includes('not assigned to a company')) {
      return language === 'th'
        ? 'บัญชีพี่เลี้ยงยังไม่ได้ผูกกับบริษัท'
        : 'This mentor account is not assigned to a company.'
    }
    return language === 'th'
      ? 'คุณไม่มีสิทธิ์ดำเนินการกับข้อมูลรายการนี้'
      : 'You are not allowed to perform this action.'
  }

  if (status === 422) {
    return language === 'th'
      ? 'ข้อมูลที่ส่งไม่ถูกต้อง กรุณาตรวจสอบช่วงวันที่ ชั่วโมง และคะแนนอีกครั้ง'
      : 'The submitted data is invalid. Check the dates, hours, and scores.'
  }

  return language === 'th'
    ? 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่อีกครั้ง'
    : 'The action could not be completed. Please try again.'
}
