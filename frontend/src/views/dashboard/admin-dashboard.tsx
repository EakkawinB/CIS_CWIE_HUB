'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Calendar,
  Database,
  LayoutDashboard,
  Megaphone,
  Settings,
  ShieldAlert,
  User,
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

type AdminNavigationItem = DashboardNavigationItem & {
  tab: AdminTab
}

const adminNavigation: AdminNavigationItem[] = [
  {
    id: 'dashboard',
    tab: 'dashboard',
    label: { en: 'System Overview', th: 'ภาพรวมระบบ' },
    icon: LayoutDashboard,
  },
  {
    id: 'users',
    tab: 'users',
    label: { en: 'Users & Access (RBAC)', th: 'ผู้ใช้และสิทธิ์ (RBAC)' },
    icon: Users,
  },
  {
    id: 'academic-year',
    tab: 'academic-year',
    label: { en: 'Academic Cohort', th: 'ปีการศึกษาและหลักสูตร' },
    icon: Calendar,
  },
  {
    id: 'system-config',
    tab: 'system-config',
    label: { en: 'System Configuration', th: 'ตั้งค่าระบบ' },
    icon: Settings,
  },
  {
    id: 'announcements',
    tab: 'announcements',
    label: { en: 'Broadcasts', th: 'ประกาศระบบ' },
    icon: Megaphone,
  },
  {
    id: 'audit-logs',
    tab: 'audit-logs',
    label: { en: 'Audit Logs', th: 'บันทึกประวัติ' },
    icon: ShieldAlert,
  },
  {
    id: 'backup-restore',
    tab: 'backup-restore',
    label: { en: 'Backup & Recovery', th: 'สำรองและกู้คืน' },
    icon: Database,
  },
  {
    id: 'profile',
    tab: 'profile',
    label: { en: 'Admin Profile', th: 'ข้อมูลผู้ดูแล' },
    icon: User,
  },
]

type AdminSummary = {
  users: number
  announcements: number
  auditLogs: number
  connected: {
    users: boolean
    announcements: boolean
    auditLogs: boolean
  }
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
          connected: {
            users: !usersResult.error,
            announcements: !announcementsResult.error,
            auditLogs: !auditLogsResult.error,
          },
        },
      })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลผู้ดูแลระบบได้ กรุณาตรวจสอบ API แล้วลองใหม่'
          : 'The administration workspace could not be loaded. Check the API connection and try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const currentNavigationItem =
    adminNavigation.find((item) => item.tab === activeTab) ?? adminNavigation[0]
  const headerTitle = currentNavigationItem.label[language]
  const navigation: DashboardNavigationItem[] = adminNavigation

  const handleItemChange = (id: string) => {
    const nextItem = adminNavigation.find((item) => item.id === id)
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
          <AdminDashboardOverview
            statistics={data.statistics}
            authUser={data.authUser}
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
      navigation={navigation}
      activeItemId={activeTab}
      onItemChange={handleItemChange}
      headerTitle={headerTitle}
      headerMeta={data?.authUser.email}
      brandCaption={
        isThai ? 'ศูนย์ควบคุมผู้ดูแล' : 'Admin Control Panel'
      }
    >
      {content}
    </DashboardShell>
  )
}
