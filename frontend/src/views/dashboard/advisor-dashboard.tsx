'use client'

import { useCallback, useEffect, useState } from 'react'

import {
  DashboardError,
  DashboardSkeleton,
} from '@/components/dashboard/dashboard-primitives'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'
import { navigationByRole } from '@/components/dashboard/navigation'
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
  AdvisorDocumentsModule,
  AdvisorExaminationModule,
} from './advisor/advisor-empty-modules'
import { AdvisorDiaryReviewModule } from './advisor/advisor-diary-review'
import { AdvisorProfileModule } from './advisor/advisor-profile-module'
import { AdvisorStudentsModule } from './advisor/advisor-students-module'
import { AdvisorVisitsModule } from './advisor/advisor-visits'
import type { AdvisorTab } from './advisor/advisor-types'
import { usePageLoading } from '@/components/feedback/page-loading'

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
  usePageLoading(loading)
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
        content = <AdvisorVisitsModule />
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
      navigation={navigationByRole.advisor}
      activeItemId={activeTab}
      onItemChange={(id) => setActiveTab(id as AdvisorTab)}
      headerMeta={data?.authEmail}
    >
      {content}
    </DashboardShell>
  )
}
