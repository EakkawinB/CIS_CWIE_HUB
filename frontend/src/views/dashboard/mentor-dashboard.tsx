'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Award,
  Clock,
  LayoutDashboard,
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
  getCurrentAuthMe,
  getMyMentorProfile,
  type MentorProfileResponseDto,
} from '@/src/services/api'

import { MentorDashboardOverview } from './mentor/mentor-dashboard-overview'
import {
  MentorEvaluationModule,
  MentorStudentsModule,
  MentorTimesheetReviewModule,
} from './mentor/mentor-empty-modules'
import { MentorProfileModule } from './mentor/mentor-profile-module'
import type { MentorTab } from './mentor/mentor-types'

type MentorNavigationItem = DashboardNavigationItem & {
  tab: MentorTab
}

const mentorNavigation: MentorNavigationItem[] = [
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
    id: 'timesheets-review',
    tab: 'timesheets-review',
    label: { en: 'Timesheet review', th: 'ตรวจใบลงเวลา' },
    icon: Clock,
  },
  {
    id: 'evaluation',
    tab: 'evaluation',
    label: { en: 'Evaluation', th: 'การประเมิน' },
    icon: Award,
  },
  {
    id: 'profile',
    tab: 'profile',
    label: { en: 'Profile', th: 'ข้อมูลส่วนตัว' },
    icon: UserRound,
  },
]

type MentorDashboardData = {
  profile: MentorProfileResponseDto
  authEmail: string
  permissions: string[]
}

export function MentorDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<MentorTab>('dashboard')
  const [data, setData] = useState<MentorDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [profile, authMe] = await Promise.all([
        getMyMentorProfile(),
        getCurrentAuthMe(),
      ])
      const authUser = authMe.user
      if (!authUser?.email) {
        throw new Error('Authenticated identity is missing from /auth/me')
      }
      const permissions = authUser.permissions ?? authMe.permissions ?? []
      setData({
        profile,
        authEmail: authUser.email,
        permissions: Array.isArray(permissions) ? permissions : [],
      })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดพื้นที่พี่เลี้ยงได้ กรุณาตรวจสอบ API แล้วลองใหม่'
          : 'The mentor workspace could not be loaded. Check the API connection and try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const currentNavigationItem =
    mentorNavigation.find((item) => item.tab === activeTab) ?? mentorNavigation[0]
  const headerTitle = currentNavigationItem.label[language]
  const navigation: DashboardNavigationItem[] = mentorNavigation

  const handleItemChange = (id: string) => {
    const nextItem = mentorNavigation.find((item) => item.id === id)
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
          <MentorDashboardOverview
            profile={data.profile}
            authEmail={data.authEmail}
            permissions={data.permissions}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'students':
        content = <MentorStudentsModule />
        break
      case 'timesheets-review':
        content = <MentorTimesheetReviewModule />
        break
      case 'evaluation':
        content = <MentorEvaluationModule />
        break
      case 'profile':
        content = (
          <MentorProfileModule
            profile={data.profile}
            authEmail={data.authEmail}
            permissions={data.permissions}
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
      role="mentor"
      navigation={navigation}
      activeItemId={activeTab}
      onItemChange={handleItemChange}
      headerTitle={headerTitle}
      headerMeta={data?.authEmail}
      brandCaption={isThai ? 'พื้นที่พี่เลี้ยง' : 'Mentor Workspace'}
    >
      {content}
    </DashboardShell>
  )
}
