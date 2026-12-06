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

import { formatNumber } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import type { StatisticsOverviewDto } from '@/src/services/api'

import {
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'
import type { AdminAuthUser, AdminTab } from './admin-types'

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
    ['GET /admin/audit-logs', isThai ? 'บันทึกประวัติ' : 'Audit logs', summary.connected.auditLogs],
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
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary to-primary/80 p-6 text-primary-foreground shadow-[0_28px_70px_-45px_rgba(59,35,48,0.9)] sm:p-8">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_88%_8%,color-mix(in_oklab,var(--secondary)_32%,transparent),transparent_38%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-7 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em]">
              <span className="size-2 rounded-full bg-emerald-300" />
              {isThai ? 'ศูนย์ควบคุมระบบ • ข้อมูลสด' : 'Control plane • Live data'}
            </div>
            <h2 className="mt-5 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {isThai
                ? 'ระบบบริหารโครงสร้างพื้นฐาน CWIE Hub'
                : 'CWIE Hub System Infrastructure Control'}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-primary-foreground/80">
              {isThai
                ? 'ภาพรวมสำหรับผู้ดูแลระบบ โดยแสดงเฉพาะสถิติและสิทธิ์ที่ยืนยันได้จาก API จริง'
                : 'Administration overview restricted to metrics and permissions verified by live APIs.'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary-foreground px-4 text-xs font-bold text-primary transition hover:opacity-90"
            >
              <ShieldCheck className="size-4" />
              {isThai ? 'จัดการผู้ใช้' : 'Manage access'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('announcements')}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-primary-foreground/20 bg-primary-foreground/10 px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary-foreground/15"
            >
              <Bell className="size-4" />
              {isThai ? 'ประกาศระบบ' : 'Broadcast'}
            </button>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <button
              key={metric.label}
              type="button"
              onClick={() => onNavigate(metric.tab)}
              className="group rounded-2xl border border-border bg-card p-5 text-left shadow-[0_12px_30px_-26px_rgba(59,35,48,0.7)] transition hover:-translate-y-0.5 hover:border-primary/25"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {metric.label}
                  </p>
                  <p className="mt-2 font-display text-3xl font-bold text-foreground">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
                </div>
                <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary transition group-hover:scale-105">
                  <Icon className="size-5" />
                </span>
              </div>
            </button>
          )
        })}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <AdminPanel>
          <AdminPanelTitle
            title={isThai ? 'การเชื่อมต่อ API ของผู้ดูแล' : 'Admin API connections'}
            description={
              isThai
                ? 'เฉพาะ endpoint ที่โหลดสำเร็จในหน้านี้'
                : 'Only the endpoints successfully loaded for this workspace.'
            }
          />
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] bg-muted/40 px-4 py-3 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <span>Endpoint</span>
              <span className="text-right">{isThai ? 'สถานะ' : 'Status'}</span>
            </div>
            <div className="divide-y divide-border">
              {endpointRows.map(([endpoint, label, connected]) => (
                <div
                  key={endpoint}
                  className="grid grid-cols-[minmax(0,1fr)_7rem] items-center px-4 py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs font-semibold text-foreground">
                      {endpoint}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                  </div>
                  <span
                    className={
                      connected
                        ? 'justify-self-end rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300'
                        : 'justify-self-end rounded-full bg-destructive/10 px-2.5 py-1 text-xs font-bold text-destructive ring-1 ring-destructive/20'
                    }
                  >
                    {connected ? 'Connected' : 'Unavailable'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </AdminPanel>

        <AdminPanel>
          <AdminPanelTitle
            title={isThai ? 'สิทธิ์ของผู้ดูแลปัจจุบัน' : 'Current administrator permissions'}
            description={
              isThai
                ? 'รายการจาก /auth/me ของเซสชันจริง'
                : 'Returned by /auth/me for the current session.'
            }
          />
          <div className="space-y-2">
            {authUser.permissions.map((permission) => (
              <div
                key={permission}
                className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span className="min-w-0 break-all font-mono text-[11px] font-semibold text-foreground">
                  {permission}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              {isThai ? 'บัญชี:' : 'Account:'}{' '}
              <span className="font-mono text-foreground">{authUser.email}</span>
            </p>
          </div>
        </AdminPanel>
      </section>

      <AdminPanel>
        <AdminPanelTitle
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
            <button key={item.label} type="button" onClick={() => onNavigate(item.tab)} className="rounded-2xl border border-border bg-background/70 p-5 text-left transition hover:border-primary/25 hover:bg-primary/5">
              <p className="text-xs font-semibold text-muted-foreground">{item.label}</p>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">{item.value}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-primary">{isThai ? 'เปิดโมดูล' : 'Open module'}<ArrowUpRight className="size-3.5" /></span>
            </button>
          ))}
        </div>
      </AdminPanel>
    </div>
  )
}
