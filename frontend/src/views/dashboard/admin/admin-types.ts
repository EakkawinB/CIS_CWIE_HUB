export type AdminTab =
  | 'dashboard'
  | 'users'
  | 'academic-year'
  | 'system-config'
  | 'announcements'
  | 'audit-logs'
  | 'backup-restore'
  | 'profile'

export type AdminAuthUser = {
  email: string
  role: string
  profile_id: string | number
  permissions: string[]
}
