'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  BriefcaseBusiness,
  Calendar,
  Clock,
  FileText,
  LayoutDashboard,
  Megaphone,
  UserRound,
  UserRoundCheck,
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
  browseCompanies,
  getCurrentAuthMe,
  getMyAdvisor,
  getMyDocuments,
  getMyResume,
  getMyStudentProfile,
  type DocumentResponseDto,
  type ResumeResponseDto,
  type StudentAdvisorDto,
  type StudentProfileResponseDto,
} from '@/src/services/api'
import {
  getStudentTimesheets,
  type TimesheetDto,
} from '@/src/services/phase2b-api'
import type { CompanyBrowse } from '@/src/types/company'

import { StudentAnnouncementsModule } from './student/student-announcements-module'
import { StudentCompaniesModule } from './student/student-companies-module'
import { StudentDashboardOverview } from './student/student-dashboard-overview'
import { StudentDiariesModule } from './student/student-diaries-module'
import { StudentDocumentsModule } from './student/student-documents-module'
import { StudentExaminationModule } from './student/student-examination-module'
import { StudentMatchingModule } from './student/student-matching-module'
import { StudentProfileModule } from './student/student-profile-module'
import { StudentTimesheetsModule } from './student/student-timesheets-module'
import type { StudentTab } from './student/student-types'

type StudentNavigationItem = DashboardNavigationItem & {
  tab: StudentTab
}

const studentNavigation: StudentNavigationItem[] = [
  {
    id: 'dashboard',
    tab: 'dashboard',
    label: { en: 'Dashboard', th: 'ภาพรวม' },
    icon: LayoutDashboard,
  },
  {
    id: 'documents',
    tab: 'documents',
    label: { en: 'Documents', th: 'เอกสาร' },
    icon: FileText,
  },
  {
    id: 'announcements',
    tab: 'announcements',
    label: { en: 'Announcements', th: 'ประกาศ' },
    icon: Megaphone,
  },
  {
    id: 'matching',
    tab: 'matching',
    label: { en: 'Matching status', th: 'สถานะการจับคู่' },
    icon: UserRoundCheck,
  },
  {
    id: 'timesheets',
    tab: 'timesheets',
    label: { en: 'Timesheets', th: 'ใบลงเวลา' },
    icon: Clock,
  },
  {
    id: 'diaries',
    tab: 'diaries',
    label: { en: 'Weekly diaries', th: 'บันทึกประจำสัปดาห์' },
    icon: BookOpen,
  },
  {
    id: 'examination',
    tab: 'examination',
    label: { en: 'Examination', th: 'การสอบ' },
    icon: Calendar,
  },
  {
    id: 'companies',
    tab: 'companies',
    label: { en: 'Companies', th: 'บริษัทและตำแหน่ง' },
    icon: BriefcaseBusiness,
  },
  {
    id: 'profile',
    tab: 'profile',
    label: { en: 'Profile', th: 'ข้อมูลส่วนตัว' },
    icon: UserRound,
  },
]

type StudentDashboardData = {
  profile: StudentProfileResponseDto
  documents: DocumentResponseDto[]
  resume: ResumeResponseDto | null
  advisor: StudentAdvisorDto
  companies: CompanyBrowse[]
  authEmail: string
  permissions: string[]
}

export function StudentDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<StudentTab>('dashboard')
  const [data, setData] = useState<StudentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [timesheets, setTimesheets] = useState<TimesheetDto[]>([])
  const [timesheetsLoading, setTimesheetsLoading] = useState(true)
  const [timesheetsError, setTimesheetsError] = useState<string | null>(null)

  const loadTimesheets = useCallback(async () => {
    setTimesheetsLoading(true)
    setTimesheetsError(null)
    try {
      setTimesheets(await getStudentTimesheets())
    } catch (requestError) {
      console.error('Student timesheets could not be loaded', requestError)
      setTimesheets([])
      setTimesheetsError(
        isThai
          ? 'ไม่สามารถโหลดใบลงเวลาของนักศึกษาได้ กรุณาลองใหม่'
          : 'Student timesheets could not be loaded. Please try again.'
      )
    } finally {
      setTimesheetsLoading(false)
    }
  }, [isThai])

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [
        profile,
        documents,
        resume,
        advisor,
        companies,
        authMe,
      ] = await Promise.all([
        getMyStudentProfile(),
        getMyDocuments(),
        getMyResume(),
        getMyAdvisor(),
        browseCompanies({ position_status: 'open' }),
        getCurrentAuthMe(),
      ])
      const authUser = authMe.user
      if (!authUser?.email) {
        throw new Error('Authenticated identity is missing from /auth/me')
      }
      const permissions = authUser.permissions ?? authMe.permissions ?? []
      setData({
        profile,
        documents,
        resume,
        advisor,
        companies,
        authEmail: authUser.email,
        permissions: Array.isArray(permissions) ? permissions : [],
      })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดพื้นที่นักศึกษาได้ กรุณาลองใหม่'
          : 'The student workspace could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads student data on mount; restructure when module 6 rebuilds this screen
    void loadDashboard()
    void loadTimesheets()
  }, [loadDashboard, loadTimesheets])

  const currentNavigationItem =
    studentNavigation.find((item) => item.tab === activeTab) ?? studentNavigation[0]
  const headerTitle = currentNavigationItem.label[language]
  const navigation: DashboardNavigationItem[] = studentNavigation

  const handleItemChange = (id: string) => {
    const nextItem = studentNavigation.find((item) => item.id === id)
    if (nextItem) setActiveTab(nextItem.tab)
  }

  let content: React.ReactNode
  if (loading) {
    content = <DashboardSkeleton />
  } else if (error) {
    content = (
      <DashboardError
        title={isThai ? 'เชื่อมต่อข้อมูลไม่สำเร็จ' : 'Data connection failed'}
        description={error}
        retryLabel={isThai ? 'ลองใหม่' : 'Retry'}
        onRetry={loadDashboard}
      />
    )
  } else if (data) {
    switch (activeTab) {
      case 'dashboard':
        content = (
          <StudentDashboardOverview
            profile={data.profile}
            documents={data.documents}
            resume={data.resume}
            advisor={data.advisor}
            companies={data.companies}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'documents':
        content = (
          <StudentDocumentsModule
            documents={data.documents}
            resume={data.resume}
            onRefresh={loadDashboard}
          />
        )
        break
      case 'announcements':
        content = <StudentAnnouncementsModule />
        break
      case 'matching':
        content = <StudentMatchingModule />
        break
      case 'timesheets':
        content = (
          <StudentTimesheetsModule
            timesheets={timesheets}
            loading={timesheetsLoading}
            error={timesheetsError}
            onRefresh={loadTimesheets}
          />
        )
        break
      case 'diaries':
        content = <StudentDiariesModule />
        break
      case 'examination':
        content = <StudentExaminationModule />
        break
      case 'companies':
        content = <StudentCompaniesModule />
        break
      case 'profile':
        content = (
          <StudentProfileModule
            profile={data.profile}
            resume={data.resume}
            authEmail={data.authEmail}
          />
        )
        break
      default:
        content = null
    }
  } else {
    content = null
  }

  return (
    <DashboardShell
      role="student"
      navigation={navigation}
      activeItemId={activeTab}
      onItemChange={handleItemChange}
      headerTitle={headerTitle}
      headerMeta={data?.authEmail}
      brandCaption={isThai ? 'พื้นที่นักศึกษา' : 'Student Workspace'}
    >
      {content}
    </DashboardShell>
  )
}
