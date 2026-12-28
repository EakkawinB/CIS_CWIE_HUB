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
  getStatisticsOverview,
  type StatisticsOverviewDto,
} from '@/src/services/api'
import {
  getAdminUsers,
  getAnnouncements,
  getAuditLogs,
} from '@/src/services/phase2b-b5-api'

import { AdminAcademicYearModule } from './admin/admin-academic-year-module'
import { AdminAnnouncementsModule } from './admin/admin-announcements-module'
import { AdminAuditLogsModule } from './admin/admin-audit-logs-module'
import { AdminBackupRestoreModule } from './admin/admin-backup-restore-module'
import { AdminDashboardOverview } from './admin/admin-dashboard-overview'
import { AdminProfileModule } from './admin/admin-profile-module'
import { AdminSystemConfigModule } from './admin/admin-system-config-module'
import { AdminUsersModule } from './admin/admin-users-module'
import type { AdminAuthUser, AdminTab } from './admin/admin-types'
import { usePageLoading } from '@/components/feedback/page-loading'

type AdminSummary = {
  users: number
  announcements: number
  auditLogs: number
}

type AdminDashboardData = {
  statistics: StatisticsOverviewDto
  authUser: AdminAuthUser
  summary: AdminSummary
}

async function captureSummary<T>(promise: Promise<T>) {
  try {
    return { data: await promise, error: null }
  } catch (error) {
    return { data: null, error }
  }
}

export function AdminDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard')
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  usePageLoading(loading)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [statistics, authMe, usersResult, announcementsResult, auditLogsResult] =
        await Promise.all([
          getStatisticsOverview(),
          getCurrentAuthMe(),
          captureSummary(getAdminUsers({ pageSize: 1 })),
          captureSummary(getAnnouncements({ pageSize: 1 })),
          captureSummary(getAuditLogs({ pageSize: 1 })),
        ])
      const user = authMe.user
      if (!user?.email || !user.role) {
        throw new Error('Admin identity is missing from /auth/me')
      }
      const permissions = user.permissions ?? authMe.permissions ?? []
      setData({
        statistics,
        authUser: {
          email: user.email,
          role: user.role,
          profile_id: user.profile_id ?? '—',
          permissions: Array.isArray(permissions) ? permissions : [],
        },
        summary: {
          users: usersResult.data?.total ?? 0,
          announcements: announcementsResult.data?.total ?? 0,
          auditLogs: auditLogsResult.data?.total ?? 0,
        },
      })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลผู้ดูแลระบบได้ กรุณาลองใหม่'
          : 'The administration workspace could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads admin data on mount; restructure when module 10 rebuilds this screen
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
          <AdminDashboardOverview
            statistics={data.statistics}
            summary={data.summary}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'users':
        content = <AdminUsersModule authUser={data.authUser} />
        break
      case 'academic-year':
        content = <AdminAcademicYearModule />
        break
      case 'system-config':
        content = <AdminSystemConfigModule />
        break
      case 'announcements':
        content = <AdminAnnouncementsModule />
        break
      case 'audit-logs':
        content = <AdminAuditLogsModule />
        break
      case 'backup-restore':
        content = <AdminBackupRestoreModule />
        break
      case 'profile':
        content = <AdminProfileModule authUser={data.authUser} />
        break
      default:
        content = null
    }
  } else {
    content = null
  }

  return (
    <DashboardShell
      role="admin"
      navigation={navigationByRole.admin}
      activeItemId={activeTab}
      onItemChange={(id) => setActiveTab(id as AdminTab)}
      headerMeta={data?.authUser.email}
    >
      {content}
    </DashboardShell>
  )
}
