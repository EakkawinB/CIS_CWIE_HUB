'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Award,
  Clock,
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
  getMyMentorProfile,
  type MentorProfileResponseDto,
} from '@/src/services/api'
import {
  getMentorEvaluations,
  getMentorStudents,
  getMentorTimesheets,
  type EvaluationDto,
  type MentorStudentDto,
  type TimesheetDto,
} from '@/src/services/phase2b-api'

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

type MentorModuleData = {
  students: MentorStudentDto[]
  timesheets: TimesheetDto[]
  evaluations: EvaluationDto[]
  errors: {
    students: string | null
    timesheets: string | null
    evaluations: string | null
  }
}

const emptyMentorModuleData: MentorModuleData = {
  students: [],
  timesheets: [],
  evaluations: [],
  errors: {
    students: null,
    timesheets: null,
    evaluations: null,
  },
}

async function captureModuleData<T>(promise: Promise<T>) {
  try {
    return { data: await promise, error: null }
  } catch (error) {
    return { data: null, error }
  }
}

export function MentorDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<MentorTab>('dashboard')
  const [data, setData] = useState<MentorDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [moduleData, setModuleData] = useState<MentorModuleData>(emptyMentorModuleData)
  const [moduleLoading, setModuleLoading] = useState(true)

  const loadModuleData = useCallback(async () => {
    setModuleLoading(true)
    const [studentsResult, timesheetsResult, evaluationsResult] = await Promise.all([
      captureModuleData(getMentorStudents()),
      captureModuleData(getMentorTimesheets()),
      captureModuleData(getMentorEvaluations()),
    ])

    const describeError = (requestError: unknown) => {
      console.error('Mentor module data could not be loaded', requestError)
      return isThai
        ? 'ไม่สามารถโหลดข้อมูลโมดูลนี้ได้ กรุณาลองใหม่'
        : 'This module data could not be loaded. Please try again.'
    }

    setModuleData({
      students: studentsResult.data ?? [],
      timesheets: timesheetsResult.data ?? [],
      evaluations: evaluationsResult.data ?? [],
      errors: {
        students: studentsResult.error ? describeError(studentsResult.error) : null,
        timesheets: timesheetsResult.error ? describeError(timesheetsResult.error) : null,
        evaluations: evaluationsResult.error ? describeError(evaluationsResult.error) : null,
      },
    })
    setModuleLoading(false)
  }, [isThai])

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
          ? 'ไม่สามารถโหลดพื้นที่พี่เลี้ยงได้ กรุณาลองใหม่'
          : 'The mentor workspace could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads mentor data on mount; restructure when module 6 rebuilds this screen
    void loadDashboard()
    void loadModuleData()
  }, [loadDashboard, loadModuleData])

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
            studentsCount={moduleData.students.length}
            pendingTimesheetsCount={
              moduleData.timesheets.filter((item) => item.status === 'pending').length
            }
            evaluationsCount={moduleData.evaluations.length}
            moduleErrors={moduleData.errors}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'students':
        content = (
          <MentorStudentsModule
            students={moduleData.students}
            loading={moduleLoading}
            error={moduleData.errors.students}
            onRefresh={loadModuleData}
          />
        )
        break
      case 'timesheets-review':
        content = (
          <MentorTimesheetReviewModule
            timesheets={moduleData.timesheets}
            loading={moduleLoading}
            error={moduleData.errors.timesheets}
            onRefresh={loadModuleData}
          />
        )
        break
      case 'evaluation':
        content = (
          <MentorEvaluationModule
            students={moduleData.students}
            evaluations={moduleData.evaluations}
            loading={moduleLoading}
            error={moduleData.errors.evaluations}
            onRefresh={loadModuleData}
          />
        )
        break
      case 'profile':
        content = (
          <MentorProfileModule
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
