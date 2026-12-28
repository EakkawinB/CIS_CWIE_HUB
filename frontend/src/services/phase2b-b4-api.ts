import axios from 'axios'

import api from './api'

export type ExaminationStatus = 'scheduled' | 'completed' | 'cancelled'

export interface ExaminationDto {
  examination_id: string
  internship_id: string
  student_id: number
  student_code: string | null
  student_name: string
  company_name: string
  position_name: string
  exam_date: string
  location: string | null
  examiners: string | null
  result: string | null
  grade: string | null
  status: ExaminationStatus
  created_by_staff_id: string | null
  created_at: string
  updated_at: string
}

export interface ExaminationCreateDto {
  internship_id: string
  exam_date: string
  location?: string | null
  examiners?: string | null
  result?: string | null
  grade?: string | null
  status: ExaminationStatus
}

export type ExaminationUpdateDto = Partial<Omit<ExaminationCreateDto, 'internship_id'>>

export async function getStaffExaminations(
  status?: ExaminationStatus
): Promise<ExaminationDto[]> {
  const response = await api.get<ExaminationDto[]>('/staffs/examinations', {
    params: status ? { status } : undefined,
  })
  return Array.isArray(response.data) ? response.data : []
}

export async function scheduleStaffExamination(
  data: ExaminationCreateDto
): Promise<ExaminationDto> {
  const response = await api.post<ExaminationDto>(
    '/staffs/examinations',
    data
  )
  return response.data
}

export async function updateStaffExamination(
  examinationId: string,
  data: ExaminationUpdateDto
): Promise<ExaminationDto> {
  const response = await api.patch<ExaminationDto>(
    `/staffs/examinations/${encodeURIComponent(examinationId)}`,
    data
  )
  return response.data
}

export function getB4ErrorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? error.response?.status ?? null : null
}

export function getB4ErrorDetail(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null
  const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const first = detail[0] as { msg?: unknown } | undefined
    return typeof first?.msg === 'string' ? first.msg : null
  }
  return null
}

export function getB4ErrorMessage(
  error: unknown,
  language: 'en' | 'th'
): string {
  const status = getB4ErrorStatus(error)
  const detail = getB4ErrorDetail(error) ?? ''

  if (status === 409) {
    if (detail.includes('overlaps an existing entry')) {
      return language === 'th'
        ? 'ช่วงสัปดาห์นี้มีบันทึกอยู่แล้ว กรุณาเลือกช่วงวันที่อื่น'
        : 'This diary period overlaps an existing entry. Choose another week.'
    }
    if (detail.includes('already been reviewed')) {
      return language === 'th'
        ? 'บันทึกนี้ถูกตรวจแล้ว ไม่สามารถตรวจซ้ำได้'
        : 'This diary has already been reviewed.'
    }
    if (detail.includes('already scheduled')) {
      return language === 'th'
        ? 'มีการสอบของฝึกงานนี้กำหนดไว้แล้ว'
        : 'An examination is already scheduled for this internship.'
    }
    if (detail.includes('outside the internship period')) {
      return language === 'th'
        ? 'ช่วงวันที่อยู่นอกระยะเวลาฝึกงาน'
        : 'The selected period is outside the internship period.'
    }
    if (detail.includes('No active internship')) {
      return language === 'th'
        ? 'ยังไม่มีการฝึกงานที่สถานะ placed สำหรับส่งบันทึก'
        : 'You do not have a placed internship for this submission.'
    }
  }

  if (status === 403) {
    if (detail.includes('Not your assigned student')) {
      return language === 'th'
        ? 'ไม่สามารถตรวจบันทึกของนักศึกษาที่ไม่ได้อยู่ในความดูแลของคุณได้'
        : 'You cannot review a diary outside your assigned students.'
    }
    return language === 'th'
      ? 'คุณไม่มีสิทธิ์ดำเนินการกับข้อมูลรายการนี้'
      : 'You are not allowed to perform this action.'
  }

  if (status === 422) {
    return language === 'th'
      ? 'ข้อมูลที่ส่งไม่ถูกต้อง กรุณาตรวจสอบช่วงวันที่ ชั่วโมงงาน และข้อมูลการสอบ'
      : 'The submitted data is invalid. Check the dates, work hours, and examination details.'
  }

  if (status === 404) {
    return language === 'th'
      ? 'ไม่พบข้อมูลที่ต้องการ'
      : 'The requested record was not found.'
  }

  return language === 'th'
    ? 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่อีกครั้ง'
    : 'The action could not be completed. Please try again.'
}
