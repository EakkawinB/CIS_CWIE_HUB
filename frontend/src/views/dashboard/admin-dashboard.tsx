'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  BarChart3,
  Building2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'

import {
  DashboardError,
  DashboardSection,
  DashboardSkeleton,
  DataUnavailable,
  MetricCard,
  StatusPill,
  formatNumber,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import {
  getMyPermissions,
  getStatisticsOverview,
  type StatisticsOverviewDto,
} from '@/src/services/api'

type AdminDashboardData = {
  statistics: StatisticsOverviewDto
  permissions: string[]
}

export function AdminDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [data, setData] = useState<AdminDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [statistics, permissionList] = await Promise.all([
        getStatisticsOverview(),
        getMyPermissions(),
      ])
      setData({
        statistics,
        permissions: permissionList ?? [],
      })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดภาพรวมระบบได้ กรุณาลองใหม่'
          : 'The administration overview could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  if (loading) return <DashboardSkeleton />
  if (error) {
    return (
      <DashboardError
        title={isThai ? 'เชื่อมต่อข้อมูลไม่สำเร็จ' : 'Data connection failed'}
        description={error}
        onRetry={loadDashboard}
      />
    )
  }
  if (!data) return null

  const { statistics, permissions } = data

  return (
    <div className="space-y-12">
      <section id="overview" className="scroll-mt-28">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_30px_80px_-50px_rgba(59,35,48,0.8)] sm:p-9 lg:p-11">
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,color-mix(in_oklab,var(--primary)_22%,transparent),transparent_38%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--secondary)_10%,transparent),transparent_30%)]"
            aria-hidden="true"
          />
          <div className="relative max-w-4xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              <Sparkles className="size-3.5" />
              {isThai ? 'ศูนย์กลางการบริหาร' : 'Administration overview'}
            </div>
            <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              {isThai ? 'ภาพรวม CWIE ที่ตรวจสอบได้' : 'A verifiable view of CWIE'}
              <span className="text-primary">.</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
              {isThai
                ? 'ทุกตัวเลขมาจาก endpoint สาธารณะที่คำนวณจากฐานข้อมูลจริง และสิทธิ์ผู้ดูแลมาจาก /auth/me'
                : 'Every metric is calculated by a public endpoint over live database records, while permissions come from /auth/me.'}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={Users}
            label={isThai ? 'นักศึกษาปีการศึกษาปัจจุบัน' : 'Current-year students'}
            value={formatNumber(statistics.total_students, language)}
            detail={isThai ? 'นับจาก public.students ที่ active' : 'Counted from active students'}
            tone="primary"
          />
          <MetricCard
            icon={GraduationCap}
            label={isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisors'}
            value={formatNumber(statistics.total_advisors, language)}
            detail={isThai ? 'นับจากบัญชีอาจารย์ที่ active' : 'Counted from active advisor accounts'}
            tone="secondary"
          />
          <MetricCard
            icon={Building2}
            label={isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies'}
            value={formatNumber(statistics.total_companies, language)}
            detail={isThai ? 'นับจากบริษัทที่เปิดใช้งาน' : 'Counted from active companies'}
            tone="success"
          />
          <MetricCard
            icon={BarChart3}
            label={isThai ? 'อัตราการมีเอกสาร' : 'Document coverage'}
            value={`${formatNumber(statistics.completion_rate, language)}%`}
            detail={isThai ? 'นักศึกษาที่มีเอกสารเทียบปีการศึกษาปัจจุบัน' : 'Students with documents in the current year'}
            tone="neutral"
          />
        </div>
      </section>

      <DashboardSection
        id="metrics"
        eyebrow={isThai ? 'System metrics' : 'System metrics'}
        title={isThai ? 'ข้อมูลระบบที่ตรวจสอบได้' : 'Verified system metrics'}
        description={
          isThai
            ? 'ค่าทั้งหมดมาจาก /statistics/overview โดยไม่มีค่าตั้งต้น'
            : 'All values below come from /statistics/overview without a static fallback.'
        }
      >
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] border-b border-border bg-muted/40 px-5 py-3 text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground sm:grid-cols-[minmax(0,1fr)_9rem]">
              <span>{isThai ? 'ตัวชี้วัด' : 'Metric'}</span>
              <span className="text-right">{isThai ? 'ค่า' : 'Value'}</span>
            </div>
            <div className="divide-y divide-border">
              {[
                {
                  label: isThai ? 'นักศึกษาปีการศึกษาปัจจุบัน' : 'Current-year students',
                  value: formatNumber(statistics.total_students, language),
                },
                {
                  label: isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งาน' : 'Active advisors',
                  value: formatNumber(statistics.total_advisors, language),
                },
                {
                  label: isThai ? 'บริษัทที่ใช้งาน' : 'Active companies',
                  value: formatNumber(statistics.total_companies, language),
                },
                {
                  label: isThai ? 'อัตราการมีเอกสารของนักศึกษา' : 'Student document coverage',
                  value: `${formatNumber(statistics.completion_rate, language)}%`,
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="grid grid-cols-[minmax(0,1fr)_7rem] items-center px-5 py-4 sm:grid-cols-[minmax(0,1fr)_9rem]"
                >
                  <span className="text-sm font-medium text-foreground">{metric.label}</span>
                  <span className="text-right font-display text-xl font-bold text-primary">
                    {metric.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <ShieldCheck className="size-5" />
            </span>
            <h3 className="mt-5 font-display text-xl font-bold text-foreground">
              {isThai ? 'สิทธิ์ที่ยืนยันแล้ว' : 'Verified permissions'}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isThai
                ? 'รายการสิทธิ์ด้านล่างมาจาก /auth/me และไม่ได้กำหนดไว้ในหน้าเว็บ'
                : 'The list below is returned by /auth/me and is not hard-coded in the interface.'}
            </p>
            <div className="mt-5 space-y-2">
              {permissions.map((permission) => (
                <div
                  key={permission}
                  className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5 text-xs font-semibold text-foreground"
                >
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  <span className="min-w-0 break-all">{permission}</span>
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-border pt-4">
              <StatusPill
                label={`${formatNumber(permissions.length, language)} ${isThai ? 'สิทธิ์ที่ยืนยันแล้ว' : 'verified permissions'}`}
                tone="success"
              />
            </div>
          </div>
        </div>
      </DashboardSection>

      <DashboardSection
        id="availability"
        eyebrow={isThai ? 'Data availability' : 'Data availability'}
        title={isThai ? 'ขอบเขตที่ยังไม่มี API สำหรับผู้ดูแล' : 'Admin areas without a dedicated endpoint'}
        description={
          isThai
            ? 'ระบบไม่ใช้ข้อมูลสาธารณะแทนคิวงานผู้ดูแล เพื่อป้องกันการแสดงสถานะที่ไม่ได้มาจากฐานข้อมูล'
            : 'Public statistics are not reused as a substitute for admin queues, preventing unsupported system states.'
        }
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <DataUnavailable
            title={isThai ? 'จัดการผู้ใช้และบทบาท' : 'Users and roles'}
            description={
              isThai
                ? 'ยังไม่มี endpoint สำหรับจัดการบัญชีและสิทธิ์ของผู้ดูแล'
                : 'No admin endpoint currently manages user accounts and role assignment.'
            }
          />
          <DataUnavailable
            title={isThai ? 'ตั้งค่าระบบ' : 'System settings'}
            description={
              isThai
                ? 'ยังไม่มี endpoint สำหรับการตั้งค่าระบบ'
                : 'Admin configuration endpoints are not available.'
            }
          />
          <DataUnavailable
            title={isThai ? 'รายงานข้ามโมดูล' : 'Cross-module reports'}
            description={
              isThai
                ? 'ยังไม่มีรายงานสำหรับผู้ดูแลที่รวมหลายโมดูล'
                : 'No multi-module reporting endpoint is currently exposed.'
            }
          />
          <DataUnavailable
            title={isThai ? 'กิจกรรมล่าสุด' : 'Recent activity'}
            description={
              isThai
                ? 'ไม่มี activity feed จาก API จึงไม่สร้างรายการสมมติขึ้นมา'
                : 'There is no API-backed activity feed, so no simulated events are shown.'
            }
          />
        </div>
      </DashboardSection>
    </div>
  )
}
