import type {
  ActiveAdvisorDto,
  AdvisorAssignmentDto,
  CompanyResponseDto,
  JobFieldDto,
  EligibleAdvisorStudentDto,
  PositionResponseDto,
  RegistrationRequestDto,
  StaffApplicationListResponseDto,
  StaffProfileResponseDto,
} from '@/src/services/api'

export type StaffTab =
  | 'dashboard'
  | 'students'
  | 'companies'
  | 'proposals'
  | 'mentors'
  | 'work-log'
  | 'visits'
  | 'advisors'
  | 'documents'
  | 'examination'
  | 'evaluation'
  | 'reports'
  | 'user-management'
  | 'settings'
  | 'profile'

export type StaffWorkspaceData = {
  profile: StaffProfileResponseDto | null
  assignments: AdvisorAssignmentDto[] | null
  activeAdvisors: ActiveAdvisorDto[] | null
  eligibleStudents: EligibleAdvisorStudentDto[] | null
  /** Every placed student (with or without advisor); used by the exam form. */
  placedStudents: EligibleAdvisorStudentDto[] | null
  applications: StaffApplicationListResponseDto | null
  registrations: RegistrationRequestDto[] | null
  companies: CompanyResponseDto[] | null
  positions: PositionResponseDto[] | null
  jobFields: JobFieldDto[] | null
  authEmail: string
  permissions: string[]
  errors: Partial<Record<string, string>>
}

/** The old `registration_requests` queue: hidden until the new review queue replaces it. */
export const SHOW_LEGACY_REGISTRATION_QUEUE: boolean = false
