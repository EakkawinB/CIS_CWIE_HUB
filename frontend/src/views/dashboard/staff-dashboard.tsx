'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  Settings,
  UserCog,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'

import {
  DashboardError,
  DashboardSkeleton,
} from '@/components/dashboard/dashboard-primitives'
import {
  DashboardShell,
  type DashboardNavigationItem,
} from '@/components/dashboard/dashboard-shell'
import { useLanguage } from '@/lib/language-context'
import {
  getActiveAdvisors,
  getAdvisorAssignments,
  getAllCompanies,
  getAllPositions,
  getCurrentAuthMe,
  getEligibleAdvisorStudents,
  getMyStaffProfile,
  getRegistrationRequests,
  getStaffApplications,
} from '@/src/services/api'

import {
  StaffAdvisorsModule,
  StaffCompaniesModule,
  StaffMentorsModule,
  StaffStudentsModule,
} from './staff/staff-directory-modules'
import { StaffDashboardOverview } from './staff/staff-dashboard-overview'
import { StaffDocumentsModule } from './staff/staff-documents-module'
import {
  StaffEvaluationModule,
  StaffExaminationModule,
  StaffReportsModule,
  StaffSettingsModule,
} from './staff/staff-operations-modules'
import { StaffProfileModule } from './staff/staff-profile-module'
import { StaffUserManagementModule } from './staff/staff-user-management-module'
import type { StaffTab, StaffWorkspaceData } from './staff/staff-types'

type StaffNavigationItem = DashboardNavigationItem & {
  tab: StaffTab
  icon: LucideIcon
}

const staffNavigation: StaffNavigationItem[] = [
  {
    id: 'dashboard',
    tab: 'dashboard',
    label: { en: 'Dashboard', th: 'ภาพรวม' },
    icon: LayoutDashboard,
  },
  {
    id: 'students',
    tab: 'students',
    label: { en: 'Students', th: 'นักศึกษา' },
    icon: Users,
  },
  {
    id: 'companies',
    tab: 'companies',
    label: { en: 'Companies', th: 'บริษัทและตำแหน่ง' },
    icon: Building2,
  },
  {
    id: 'mentors',
    tab: 'mentors',
    label: { en: 'Mentors', th: 'พี่เลี้ยง' },
    icon: UserRound,
  },
  {
    id: 'advisors',
    tab: 'advisors',
    label: { en: 'Advisors', th: 'อาจารย์ที่ปรึกษา' },
    icon: GraduationCap,
  },
  {
    id: 'documents',
    tab: 'documents',
    label: { en: 'Documents', th: 'เอกสาร' },
    icon: FileText,
  },
  {
    id: 'examination',
    tab: 'examination',
    label: { en: 'Examination', th: 'การสอบ' },
    icon: ClipboardCheck,
  },
  {
    id: 'evaluation',
    tab: 'evaluation',
    label: { en: 'Evaluation', th: 'การประเมิน' },
    icon: ClipboardCheck,
  },
  {
    id: 'reports',
    tab: 'reports',
    label: { en: 'Reports', th: 'รายงาน' },
    icon: BarChart3,
  },
  {
    id: 'user-management',
    tab: 'user-management',
    label: { en: 'User management', th: 'จัดการผู้ใช้และคำขอ' },
    icon: UserCog,
  },
  {
    id: 'settings',
    tab: 'settings',
    label: { en: 'Settings', th: 'ตั้งค่าระบบ' },
    icon: Settings,
  },
  {
    id: 'profile',
    tab: 'profile',
    label: { en: 'Profile', th: 'ข้อมูลส่วนตัว' },
    icon: UserRound,
  },
]

async function capture<T>(
  key: string,
  promise: Promise<T>,
  language: 'en' | 'th'
): Promise<{ value: T | null; error?: string }> {
  try {
    return { value: await promise }
  } catch (error) {
    const detail =
      typeof error === 'object' && error !== null && 'response' in error
        ? (error as { response?: { data?: { detail?: unknown } } }).response?.data
            ?.detail
        : null
    return {
      value: null,
      error:
        typeof detail === 'string'
          ? detail
          : language === 'th'
            ? `ไม่สามารถโหลด${key}ได้ กรุณาลองใหม่`
            : `Unable to load ${key}. Please try again.`,
    }
  }
}

export function StaffDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<StaffTab>('dashboard')
  const [data, setData] = useState<StaffWorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [
      profile,
      assignments,
      activeAdvisors,
      eligibleStudents,
      placedStudents,
      applications,
      registrations,
      companies,
      positions,
      authMe,
    ] = await Promise.all([
      capture('staff profile', getMyStaffProfile(), language),
      capture('advisor assignments', getAdvisorAssignments(), language),
      capture('active advisors', getActiveAdvisors(), language),
      capture('eligible students', getEligibleAdvisorStudents(), language),
      capture('placed students', getEligibleAdvisorStudents(true), language),
      capture('applications', getStaffApplications(1, 100), language),
      capture('registration requests', getRegistrationRequests('pending'), language),
      capture('companies', getAllCompanies(), language),
      capture('positions', getAllPositions(), language),
      capture('identity', getCurrentAuthMe(), language),
    ])

    const errors: StaffWorkspaceData['errors'] = {}
    if (profile.error) errors.profile = profile.error
    if (assignments.error) errors.assignments = assignments.error
    if (activeAdvisors.error) errors.activeAdvisors = activeAdvisors.error
    if (eligibleStudents.error) errors.eligibleStudents = eligibleStudents.error
    if (placedStudents.error) errors.placedStudents = placedStudents.error
    if (applications.error) errors.applications = applications.error
    if (registrations.error) errors.registrations = registrations.error
    if (companies.error) errors.companies = companies.error
    if (positions.error) errors.positions = positions.error
    if (authMe.error) errors.auth = authMe.error

    const authUser = authMe.value?.user
    setData({
      profile: profile.value,
      assignments: assignments.value,
      activeAdvisors: activeAdvisors.value,
      eligibleStudents: eligibleStudents.value,
      placedStudents: placedStudents.value,
      applications: applications.value,
      registrations: registrations.value,
      companies: companies.value,
      positions: positions.value,
      authEmail: authUser?.email ?? '—',
      permissions:
        authUser?.permissions ?? authMe.value?.permissions ?? [],
      errors,
    })
    setLoading(false)
  }, [language])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads staff data on mount; restructure when module 4 rebuilds this screen
    void loadDashboard()
  }, [loadDashboard])

  const currentNavigationItem =
    staffNavigation.find((item) => item.tab === activeTab) ?? staffNavigation[0]
  const headerTitle = currentNavigationItem.label[language]
  const navigation: DashboardNavigationItem[] = staffNavigation

  const handleItemChange = (id: string) => {
    const nextItem = staffNavigation.find((item) => item.id === id)
    if (nextItem) setActiveTab(nextItem.tab)
  }

  let content: React.ReactNode
  if (loading && !data) {
    content = <DashboardSkeleton />
  } else if (error) {
    content = (
      <DashboardError
        title={isThai ? 'เชื่อมต่อข้อมูลไม่สำเร็จ' : 'Data connection failed'}
        description={error}
        onRetry={loadDashboard}
      />
    )
  } else if (data) {
    switch (activeTab) {
      case 'dashboard':
        content = (
          <StaffDashboardOverview
            data={data}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'students':
        content = <StaffStudentsModule data={data} />
        break
      case 'companies':
        content = <StaffCompaniesModule data={data} />
        break
      case 'mentors':
        content = <StaffMentorsModule />
        break
      case 'advisors':
        content = <StaffAdvisorsModule data={data} onRefresh={loadDashboard} />
        break
      case 'documents':
        content = <StaffDocumentsModule data={data} />
        break
      case 'examination':
        content = (
          <StaffExaminationModule eligibleStudents={data.placedStudents ?? []} />
        )
        break
      case 'evaluation':
        content = <StaffEvaluationModule />
        break
      case 'reports':
        content = <StaffReportsModule />
        break
      case 'user-management':
        content = (
          <StaffUserManagementModule
            data={data}
            onRefresh={loadDashboard}
          />
        )
        break
      case 'settings':
        content = <StaffSettingsModule />
        break
      case 'profile':
        content = <StaffProfileModule data={data} />
        break
      default:
        content = null
    }
  } else {
    content = null
  }

  return (
    <DashboardShell
      role="staff"
      navigation={navigation}
      activeItemId={activeTab}
      onItemChange={handleItemChange}
      headerTitle={headerTitle}
      headerMeta={data?.authEmail}
      brandCaption={isThai ? 'ศูนย์ควบคุมเจ้าหน้าที่' : 'Staff Control Center'}
    >
      {content}
    </DashboardShell>
  )
}
