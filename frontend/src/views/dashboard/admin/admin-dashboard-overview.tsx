'use client'

import {
  ArrowUpRight,
  Bell,
  Building2,
  Database,
  FileCheck2,
  GraduationCap,
  Megaphone,
  ShieldCheck,
  Users,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardPanel,
  DashboardPanelTitle,
  formatNumber,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import type { StatisticsOverviewDto } from '@/src/services/api'

import type { AdminAuthUser, AdminTab } from './admin-types'

const formatConnection = createEnumFormatter('apiConnection')

export function AdminDashboardOverview({
  statistics,
  authUser,
  summary,
  onNavigate,
}: {
  statistics: StatisticsOverviewDto
  authUser: AdminAuthUser
  summary: {
    users: number
    announcements: number
    auditLogs: number
    connected: {
      users: boolean
      announcements: boolean
      auditLogs: boolean
    }
  }
  onNavigate: (tab: AdminTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  const endpointRows: Array<[string, string, boolean]> = [
    ['GET /statistics/overview', isThai ? 'ภาพรวมสถิติระบบ' : 'System statistics', true],
    ['GET /auth/me', isThai ? 'ตัวตนและสิทธิ์ผู้ดูแล' : 'Identity and permissions', true],
    ['GET /admin/users', isThai ? 'รายชื่อผู้ใช้' : 'User directory', summary.connected.users],
    ['GET /admin/rbac-matrix', isThai ? 'ตารางสิทธิ์' : 'RBAC matrix', true],
    ['GET /admin/audit-logs', isThai ? 'บันทึกเหตุการณ์' : 'Audit logs', summary.connected.auditLogs],
    ['GET /admin/announcements', isThai ? 'ประกาศระบบ' : 'Announcements', summary.connected.announcements],
    ['GET /admin/settings', isThai ? 'การตั้งค่าระบบ' : 'System settings', true],
    ['GET /admin/backups', isThai ? 'ชุดสำรองข้อมูล' : 'Backup snapshots', true],
  ]

  const metrics = [
    {
      icon: Users,
      label: isThai ? 'นักศึกษาปีการศึกษาปัจจุบัน' : 'Current-year students',
      value: formatNumber(statistics.total_students, isThai ? 'th' : 'en'),
      detail: isThai ? 'จาก /statistics/overview' : 'From /statistics/overview',
      tab: 'users' as AdminTab,
    },
    {
      icon: GraduationCap,
      label: isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisors',
      value: formatNumber(statistics.total_advisors, isThai ? 'th' : 'en'),
      detail: isThai ? 'นับจากบัญชีที่ใช้งาน' : 'Counted from active accounts',
      tab: 'users' as AdminTab,
    },
    {
      icon: Building2,
      label: isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies',
      value: formatNumber(statistics.total_companies, isThai ? 'th' : 'en'),
      detail: isThai ? 'นับจากบริษัทที่เปิดใช้งาน' : 'Counted from active companies',
      tab: 'users' as AdminTab,
    },
    {
      icon: FileCheck2,
      label: isThai ? 'ความครอบคลุมเอกสาร' : 'Document coverage',
      value: `${formatNumber(statistics.completion_rate, isThai ? 'th' : 'en')}%`,
      detail: isThai ? 'ของนักศึกษาปีการศึกษาปัจจุบัน' : 'For the current academic year',
      tab: 'dashboard' as AdminTab,
    },
  ]

  return (
    <div id="admin-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-3xl">
            <DashboardBadge tone="primary" label={isThai ? 'ศูนย์ควบคุมระบบ • ข้อมูลสด' : 'Control plane • Live data'} />
            <h2 className="mt-5 font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {isThai
                ? 'ระบบบริหารโครงสร้างพื้นฐาน CWIE Hub'
                : 'CWIE Hub System Infrastructure Control'}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'ภาพรวมสำหรับผู้ดูแลระบบ โดยแสดงเฉพาะสถิติและสิทธิ์ที่ยืนยันได้จาก API จริง'
                : 'Administration overview restricted to metrics and permissions verified by live APIs.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <DashboardButton
              type="button"
              variant="primary"
              size="lg"
              onClick={() => onNavigate('users')}
            >
              <ShieldCheck className="size-4" />
              {isThai ? 'จัดการผู้ใช้' : 'Manage access'}
            </DashboardButton>
            <DashboardButton
              type="button"
              variant="outline"
              size="lg"
              onClick={() => onNavigate('announcements')}
            >
              <Bell className="size-4" />
              {isThai ? 'ประกาศระบบ' : 'Broadcast'}
            </DashboardButton>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <DashboardButton
              key={metric.label}
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => onNavigate(metric.tab)}
              className="h-auto justify-start rounded-2xl border border-border bg-card p-5 text-left shadow-sm hover:border-primary/25 hover:bg-card"
            >
              <div className="flex w-full items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {metric.label}
                  </p>
                  <p className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
                </div>
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
              </div>
            </DashboardButton>
          )
        })}
      </section>

      <details className="group rounded-2xl border border-border bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 text-sm font-semibold text-foreground">
          <span className="flex items-center gap-2">
            <Database className="size-4 text-primary" />
            {isThai ? 'รายละเอียดแหล่งข้อมูลผู้ดูแล' : 'Administrator data-source details'}
          </span>
          <span className="text-xs text-muted-foreground group-open:hidden">
            {isThai ? 'แสดง' : 'Show'}
          </span>
          <span className="hidden text-xs text-muted-foreground group-open:inline">
            {isThai ? 'ซ่อน' : 'Hide'}
          </span>
        </summary>
        <div className="border-t border-border p-5">
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="grid grid-cols-[minmax(0,1fr)_8rem] bg-muted/40 px-4 py-3 text-xs font-bold text-muted-foreground">
              <span>Endpoint</span>
              <span className="text-right">{isThai ? 'สถานะ' : 'Status'}</span>
            </div>
            <div className="divide-y divide-border">
              {endpointRows.map(([endpoint, label, connected]) => (
                <div
                  key={endpoint}
                  className="grid grid-cols-[minmax(0,1fr)_8rem] items-center px-4 py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-foreground">
                      {endpoint}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                  </div>
                  <DashboardBadge tone={connected ? 'success' : 'destructive'}
                    className="justify-self-end" label={formatConnection(connected ? 'connected' : 'unavailable', language)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </details>

      <DashboardPanel>
        <DashboardPanelTitle
          title={isThai ? 'สิทธิ์ของผู้ดูแลปัจจุบัน' : 'Current administrator permissions'}
          description={
            isThai
              ? 'รายการจาก /auth/me ของเซสชันจริง'
              : 'Returned by /auth/me for the current session.'
          }
        />
        <div className="grid gap-2 sm:grid-cols-2">
          {authUser.permissions.map((permission) => (
            <span key={permission} className="break-all rounded-lg bg-muted/50 px-3 py-2 font-mono text-xs text-muted-foreground">
              {permission}
            </span>
          ))}
        </div>
      </DashboardPanel>

      <DashboardPanel>
        <DashboardPanelTitle
          title={isThai ? 'คิวงานผู้ดูแลจากข้อมูลจริง' : 'Live administration queues'}
          description={
            isThai
              ? 'จำนวนย่อยจาก endpoint ผู้ดูแล ไม่มีค่าจำลองหรือสถานะประมาณการ'
              : 'Counts come from live admin endpoints; no simulated values are shown.'
          }
          action={<Database className="size-5 text-primary" />}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: isThai ? 'บัญชีผู้ใช้' : 'User accounts', value: summary.users, tab: 'users' as AdminTab },
            { label: isThai ? 'ประกาศ' : 'Announcements', value: summary.announcements, tab: 'announcements' as AdminTab },
            { label: isThai ? 'เหตุการณ์ตรวจสอบ' : 'Audit events', value: summary.auditLogs, tab: 'audit-logs' as AdminTab },
          ].map((item) => (
            <DashboardButton
              key={item.label}
              type="button"
              variant="ghost"
              size="lg"
              onClick={() => onNavigate(item.tab)}
              className="h-auto justify-start rounded-2xl border border-border bg-background p-5 text-left hover:border-primary/25 hover:bg-primary/5"
            >
              <p className="text-xs font-semibold text-muted-foreground">{item.label}</p>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">{item.value}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary">
                {isThai ? 'เปิดโมดูล' : 'Open module'}
                <ArrowUpRight className="size-3.5" />
              </span>
            </DashboardButton>
          ))}
        </div>
      </DashboardPanel>
    </div>
  )
}
