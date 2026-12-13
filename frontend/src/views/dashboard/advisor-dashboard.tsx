'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  UserRound,
  Users,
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
  getCurrentAuthMe,
  getMyAdvisorProfile,
  getMyAdvisorStudents,
  type AdvisorProfileResponseDto,
  type AdvisorStudentDto,
} from '@/src/services/api'

import { AdvisorDashboardOverview } from './advisor/advisor-dashboard-overview'
import {
  AdvisorCoopVisitModule,
  AdvisorDiaryReviewModule,
  AdvisorDocumentsModule,
  AdvisorExaminationModule,
} from './advisor/advisor-empty-modules'
import { AdvisorProfileModule } from './advisor/advisor-profile-module'
import { AdvisorStudentsModule } from './advisor/advisor-students-module'
import type { AdvisorTab } from './advisor/advisor-types'

type AdvisorNavigationItem = DashboardNavigationItem & {
  tab: AdvisorTab
}

const advisorNavigation: AdvisorNavigationItem[] = [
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
    id: 'documents',
    tab: 'documents',
    label: { en: 'Documents', th: 'เอกสาร' },
    icon: FileText,
  },
  {
    id: 'diary-review',
    tab: 'diary-review',
    label: { en: 'Diary review', th: 'ตรวจบันทึกประจำสัปดาห์' },
    icon: BookOpen,
  },
  {
    id: 'coop-visit',
    tab: 'coop-visit',
    label: { en: 'Co-op visits', th: 'การนิเทศงาน' },
    icon: Calendar,
  },
  {
    id: 'examination',
    tab: 'examination',
    label: { en: 'Examination', th: 'การสอบและประเมิน' },
    icon: ClipboardCheck,
  },
  {
    id: 'profile',
    tab: 'profile',
    label: { en: 'Profile', th: 'ข้อมูลส่วนตัว' },
    icon: UserRound,
  },
]

type AdvisorDashboardData = {
  profile: AdvisorProfileResponseDto
  students: AdvisorStudentDto[]
  authEmail: string
  permissions: string[]
}

export function AdvisorDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<AdvisorTab>('dashboard')
  const [data, setData] = useState<AdvisorDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [profile, students, authMe] = await Promise.all([
        getMyAdvisorProfile(),
        getMyAdvisorStudents(),
        getCurrentAuthMe(),
      ])
      const authUser = authMe.user
      if (!authUser?.email) {
        throw new Error('Authenticated identity is missing from /auth/me')
      }
      const permissions = authUser.permissions ?? authMe.permissions ?? []
      setData({
        profile,
        students,
        authEmail: authUser.email,
        permissions: Array.isArray(permissions) ? permissions : [],
      })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดพื้นที่อาจารย์ที่ปรึกษาได้ กรุณาลองใหม่'
          : 'The advisor workspace could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads advisor data on mount; restructure when module 6 rebuilds this screen
    void loadDashboard()
  }, [loadDashboard])

  const currentNavigationItem =
    advisorNavigation.find((item) => item.tab === activeTab) ?? advisorNavigation[0]
  const headerTitle = currentNavigationItem.label[language]
  const navigation: DashboardNavigationItem[] = advisorNavigation

  const handleItemChange = (id: string) => {
    const nextItem = advisorNavigation.find((item) => item.id === id)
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
        onRetry={loadDashboard}
      />
    )
  } else if (data) {
    switch (activeTab) {
      case 'dashboard':
        content = (
          <AdvisorDashboardOverview
            profile={data.profile}
            students={data.students}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'students':
        content = <AdvisorStudentsModule students={data.students} />
        break
      case 'documents':
        content = <AdvisorDocumentsModule students={data.students} />
        break
      case 'diary-review':
        content = <AdvisorDiaryReviewModule />
        break
      case 'coop-visit':
        content = <AdvisorCoopVisitModule students={data.students} />
        break
      case 'examination':
        content = <AdvisorExaminationModule students={data.students} />
        break
      case 'profile':
        content = (
          <AdvisorProfileModule
            profile={data.profile}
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
      role="advisor"
      navigation={navigation}
      activeItemId={activeTab}
      onItemChange={handleItemChange}
      headerTitle={headerTitle}
      headerMeta={data?.authEmail}
      brandCaption={isThai ? 'พื้นที่อาจารย์ที่ปรึกษา' : 'Advisor Workspace'}
    >
      {content}
    </DashboardShell>
  )
}
