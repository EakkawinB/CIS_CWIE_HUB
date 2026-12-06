import axios from 'axios'

import api from './api'

export type AdminUserStatus = 'active' | 'pending' | 'suspended'
export type AnnouncementPriority = 'normal' | 'important' | 'critical'
export type AnnouncementTarget =
  | 'all'
  | 'student'
  | 'advisor'
  | 'mentor'
  | 'staff'
export type BackupStatus = 'pending' | 'running' | 'completed' | 'failed'
export type BackupArtifact = 'schema' | 'data' | 'manifest'

export interface AdminUserDto {
  user_id: string
  email: string
  user_role: string
  status: AdminUserStatus
  is_active: boolean
  created_at: string | null
}

export interface PaginatedResponseDto<T> {
  items: T[]
  page: number
  page_size: number
  total: number
}

export interface RbacRoleDto {
  role_name: string
  permissions: string[]
}

export interface RbacMatrixDto {
  roles: RbacRoleDto[]
}

export interface AuditLogDto {
  audit_id: string
  actor_user_id: string | null
  actor_role: string | null
  action_code: string
  target_type: string | null
  target_id: string | null
  ip: string | null
  status: 'success' | 'failure'
  details: Record<string, unknown> | null
  created_at: string
}

export interface AnnouncementDto {
  announcement_id: string
  title_th: string
  title_en: string
  body_th: string
  body_en: string
  priority: AnnouncementPriority
  target: AnnouncementTarget
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface AnnouncementCreateDto {
  title_th: string
  title_en: string
  body_th: string
  body_en: string
  priority: AnnouncementPriority
  target: AnnouncementTarget
  is_active: boolean
}

export type AnnouncementUpdateDto = Partial<AnnouncementCreateDto>

export interface SystemSettingsDto {
  maintenance_mode: boolean
  otp_ttl_seconds: number
  max_upload_size_mb: number
  updated_by: string | null
  updated_at: string | null
}

export interface SystemSettingsUpdateDto {
  maintenance_mode?: boolean
  otp_ttl_seconds?: number
  max_upload_size_mb?: number
}

export interface BackupSnapshotDto {
  backup_id: string
  prefix: string
  status: BackupStatus
  schema_filename: string | null
  data_filename: string | null
  manifest_filename: string | null
  size_bytes: number | null
  error_message: string | null
  created_by: string | null
  created_at: string
  started_at: string | null
  completed_at: string | null
}

export interface AdminUsersQuery {
  search?: string
  role?: string
  status?: AdminUserStatus
  page?: number
  pageSize?: number
}

export interface AuditLogsQuery {
  actorUserId?: string
  actionCode?: string
  targetType?: string
  targetId?: string
  status?: 'success' | 'failure'
  fromDate?: string
  toDate?: string
  page?: number
  pageSize?: number
}

export interface AnnouncementsQuery {
  target?: AnnouncementTarget
  priority?: AnnouncementPriority
  isActive?: boolean
  search?: string
  page?: number
  pageSize?: number
}

export interface BackupsQuery {
  status?: BackupStatus
  page?: number
  pageSize?: number
}

export async function getAdminUsers(
  query: AdminUsersQuery = {}
): Promise<PaginatedResponseDto<AdminUserDto>> {
  const response = await api.get<PaginatedResponseDto<AdminUserDto>>(
    '/admin/users',
    {
      params: {
        search: query.search || undefined,
        role: query.role || undefined,
        status: query.status || undefined,
        page: query.page ?? 1,
        page_size: query.pageSize ?? 50,
      },
    }
  )
  return response.data
}

export async function suspendAdminUser(userId: string): Promise<AdminUserDto> {
  const response = await api.patch<AdminUserDto>(
    `/admin/users/${encodeURIComponent(userId)}/suspend`
  )
  return response.data
}

export async function activateAdminUser(userId: string): Promise<AdminUserDto> {
  const response = await api.patch<AdminUserDto>(
    `/admin/users/${encodeURIComponent(userId)}/activate`
  )
  return response.data
}

export async function resetAdminUserOtp(userId: string) {
  const response = await api.post<{
    success: boolean
    message: string
    user_id: string
    email: string
  }>(`/admin/users/${encodeURIComponent(userId)}/reset-otp`)
  return response.data
}

export async function getRbacMatrix(): Promise<RbacMatrixDto> {
  const response = await api.get<RbacMatrixDto>('/admin/rbac-matrix')
  return response.data
}

export async function getAuditLogs(
  query: AuditLogsQuery = {}
): Promise<PaginatedResponseDto<AuditLogDto>> {
  const response = await api.get<PaginatedResponseDto<AuditLogDto>>(
    '/admin/audit-logs',
    {
      params: {
        actor_user_id: query.actorUserId || undefined,
        action_code: query.actionCode || undefined,
        target_type: query.targetType || undefined,
        target_id: query.targetId || undefined,
        status: query.status || undefined,
        from_date: query.fromDate || undefined,
        to_date: query.toDate || undefined,
        page: query.page ?? 1,
        page_size: query.pageSize ?? 50,
      },
    }
  )
  return response.data
}

export async function getAnnouncements(
  query: AnnouncementsQuery = {}
): Promise<PaginatedResponseDto<AnnouncementDto>> {
  const response = await api.get<PaginatedResponseDto<AnnouncementDto>>(
    '/admin/announcements',
    {
      params: {
        target: query.target || undefined,
        priority: query.priority || undefined,
        is_active: query.isActive === undefined ? undefined : query.isActive,
        search: query.search || undefined,
        page: query.page ?? 1,
        page_size: query.pageSize ?? 50,
      },
    }
  )
  return response.data
}

export async function createAnnouncement(
  data: AnnouncementCreateDto
): Promise<AnnouncementDto> {
  const response = await api.post<AnnouncementDto>('/admin/announcements', data)
  return response.data
}

export async function updateAnnouncement(
  announcementId: string,
  data: AnnouncementUpdateDto
): Promise<AnnouncementDto> {
  const response = await api.patch<AnnouncementDto>(
    `/admin/announcements/${encodeURIComponent(announcementId)}`,
    data
  )
  return response.data
}

export async function deleteAnnouncement(announcementId: string) {
  const response = await api.delete(`/admin/announcements/${encodeURIComponent(announcementId)}`)
  return response.data
}

export async function getStudentAnnouncements(
  page = 1,
  pageSize = 50
): Promise<PaginatedResponseDto<AnnouncementDto>> {
  const response = await api.get<PaginatedResponseDto<AnnouncementDto>>(
    '/students/me/announcements',
    { params: { page, page_size: pageSize } }
  )
  return response.data
}

export async function getSystemSettings(): Promise<SystemSettingsDto> {
  const response = await api.get<SystemSettingsDto>('/admin/settings')
  return response.data
}

export async function updateSystemSettings(
  data: SystemSettingsUpdateDto
): Promise<SystemSettingsDto> {
  const response = await api.patch<SystemSettingsDto>('/admin/settings', data)
  return response.data
}

export async function getPublicSystemStatus(): Promise<{ maintenance_mode: boolean }> {
  const response = await api.get<{ maintenance_mode: boolean }>('/system/status')
  return response.data
}

export async function getBackups(
  query: BackupsQuery = {}
): Promise<PaginatedResponseDto<BackupSnapshotDto>> {
  const response = await api.get<PaginatedResponseDto<BackupSnapshotDto>>(
    '/admin/backups',
    {
      params: {
        status: query.status || undefined,
        page: query.page ?? 1,
        page_size: query.pageSize ?? 50,
      },
    }
  )
  return response.data
}

export async function createBackup(): Promise<BackupSnapshotDto> {
  const response = await api.post<BackupSnapshotDto>('/admin/backups')
  return response.data
}

export async function downloadAuditCsv(query: AuditLogsQuery = {}): Promise<Blob> {
  const response = await api.get<Blob>('/admin/audit-logs/export', {
    params: {
      actor_user_id: query.actorUserId || undefined,
      action_code: query.actionCode || undefined,
      target_type: query.targetType || undefined,
      target_id: query.targetId || undefined,
      status: query.status || undefined,
      from_date: query.fromDate || undefined,
      to_date: query.toDate || undefined,
    },
    responseType: 'blob',
  })
  return response.data
}

export async function downloadBackupArtifact(
  backupId: string,
  artifact: BackupArtifact
): Promise<Blob> {
  const response = await api.get<Blob>(
    `/admin/backups/${encodeURIComponent(backupId)}/download`,
    { params: { artifact }, responseType: 'blob' }
  )
  return response.data
}

export function getB5ErrorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? error.response?.status ?? null : null
}

export function getB5ErrorDetail(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null
  const payload = error.response?.data
  if (payload instanceof Blob) return null
  const detail = (payload as { detail?: unknown } | undefined)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const first = detail[0] as { msg?: unknown } | undefined
    return typeof first?.msg === 'string' ? first.msg : null
  }
  return null
}

export function getB5ErrorMessage(
  error: unknown,
  language: 'en' | 'th'
): string {
  const status = getB5ErrorStatus(error)
  const detail = getB5ErrorDetail(error) ?? ''

  if (status === 409) {
    if (detail.includes('suspend your own account')) {
      return language === 'th'
        ? 'ไม่สามารถระงับบัญชีของผู้ดูแลเองได้'
        : 'You cannot suspend your own administrator account.'
    }
    if (detail.includes('backup is already pending or running')) {
      return language === 'th'
        ? 'มีการสำรองข้อมูลที่กำลังทำงานอยู่แล้ว'
        : 'A backup is already pending or running.'
    }
    if (detail.includes('not ready for download')) {
      return language === 'th'
        ? 'ชุดสำรองยังไม่พร้อมดาวน์โหลด'
        : 'The backup is not ready for download.'
    }
  }

  if (status === 403) {
    return language === 'th'
      ? 'คุณไม่มีสิทธิ์ดำเนินการกับข้อมูลรายการนี้'
      : 'You are not allowed to perform this action.'
  }

  if (status === 422) {
    return language === 'th'
      ? 'ข้อมูลที่ส่งไม่ถูกต้อง กรุณาตรวจสอบข้อมูลที่จำเป็นและค่าตัวเลขอีกครั้ง'
      : 'The submitted data is invalid. Check the required fields and numeric limits.'
  }

  return language === 'th'
    ? 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่หรือตรวจสอบการเชื่อมต่อ API'
    : 'The action could not be completed. Try again or check the API connection.'
}
