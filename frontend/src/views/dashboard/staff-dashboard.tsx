'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  MapPin,
  Sparkles,
  UserRoundCheck,
  Users,
} from 'lucide-react'

import {
  DashboardError,
  DashboardSection,
  DashboardSkeleton,
  DataUnavailable,
  EmptyState,
  MetricCard,
  StatusPill,
  formatDate,
  formatNumber,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import {
  getAllCompanies,
  getAllPositions,
  getAdvisorAssignments,
  getMyStaffProfile,
  type AdvisorAssignmentDto,
  type CompanyResponseDto,
  type PositionResponseDto,
  type StaffProfileResponseDto,
} from '@/src/services/api'

type StaffDashboardData = {
  profile: StaffProfileResponseDto
  assignments: AdvisorAssignmentDto[]
  companies: CompanyResponseDto[]
  positions: PositionResponseDto[]
}

export function StaffDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [data, setData] = useState<StaffDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [profile, assignments, companies, positions] = await Promise.all([
        getMyStaffProfile(),
        getAdvisorAssignments(),
        getAllCompanies(),
        getAllPositions(),
      ])
      setData({ profile, assignments, companies, positions })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลเจ้าหน้าที่ได้ กรุณาลองใหม่'
          : 'The staff workspace could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const summary = useMemo(() => {
    if (!data) {
      return {
        activeAssignments: 0,
        openPositions: 0,
        activeCompanies: 0,
      }
    }
    return {
      activeAssignments: data.assignments.filter(
        (assignment) => assignment.internship_status === 'placed'
      ).length,
      openPositions: data.positions.filter((position) => position.status === 'open').length,
      activeCompanies: data.companies.filter((company) => company.is_active).length,
    }
  }, [data])

  const companyNames = useMemo(() => {
    const names = new Map<string, string>()
    data?.companies.forEach((company) => names.set(company.company_id, company.company_name))
    return names
  }, [data])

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

  const { profile, assignments, companies, positions } = data
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()

  return (
    <div className="space-y-12">
      <section id="overview" className="scroll-mt-28">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_30px_80px_-50px_rgba(59,35,48,0.8)] sm:p-9">
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,color-mix(in_oklab,var(--primary)_20%,transparent),transparent_38%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--secondary)_10%,transparent),transparent_32%)]"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                <Sparkles className="size-3.5" />
                {isThai ? 'พื้นที่เจ้าหน้าที่' : 'Staff workspace'}
              </div>
              <h1 className="mt-5 max-w-3xl font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                {displayName || (isThai ? 'สวัสดีเจ้าหน้าที่' : 'Welcome, staff')}
                <span className="text-primary">.</span>
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                {isThai
                  ? 'ติดตามการมอบหมายอาจารย์ที่ปรึกษา บริษัท และตำแหน่งฝึกงานจากข้อมูลฐานข้อมูลจริง'
                  : 'Monitor advisor assignments, partner companies, and internship positions from live CWIE records.'}
              </p>
              {profile.department ? (
                <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                  <GraduationCap className="size-3.5" />
                  {profile.department}
                </span>
              ) : null}
            </div>

            <div className="grid min-w-0 gap-3 sm:grid-cols-3 lg:w-[31rem]">
              <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isThai ? 'การมอบหมาย' : 'Assignments'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-foreground">
                  {formatNumber(assignments.length, language)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isThai ? 'บริษัทที่ใช้งาน' : 'Active companies'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-primary">
                  {formatNumber(summary.activeCompanies, language)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isThai ? 'ตำแหน่งที่เปิด' : 'Open positions'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-foreground">
                  {formatNumber(summary.openPositions, language)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={UserRoundCheck}
            label={isThai ? 'การมอบหมายที่ปรึกษา' : 'Advisor assignments'}
            value={formatNumber(assignments.length, language)}
            detail={isThai ? 'รายการสดจาก /staffs/advisor-assignments' : 'Live from /staffs/advisor-assignments'}
            tone="primary"
          />
          <MetricCard
            icon={Users}
            label={isThai ? 'ฝึกงานสถานะ placed' : 'Placed internships'}
            value={formatNumber(summary.activeAssignments, language)}
            detail={isThai ? 'นับจากรายการมอบหมายจริง' : 'Counted from live assignments'}
            tone="success"
          />
          <MetricCard
            icon={Building2}
            label={isThai ? 'บริษัทที่เปิดใช้งาน' : 'Active companies'}
            value={formatNumber(summary.activeCompanies, language)}
            detail={isThai ? 'จาก /companies' : 'From /companies'}
            tone="secondary"
          />
          <MetricCard
            icon={ClipboardCheck}
            label={isThai ? 'ตำแหน่งที่เปิด' : 'Open positions'}
            value={formatNumber(summary.openPositions, language)}
            detail={isThai ? 'จาก /positions' : 'From /positions'}
            tone="neutral"
          />
        </div>
      </section>

      <DashboardSection
        id="assignments"
        eyebrow={isThai ? 'Advisor assignments' : 'Advisor assignments'}
        title={isThai ? 'การมอบหมายอาจารย์ที่ปรึกษา' : 'Current advisor assignments'}
        description={
          isThai
            ? 'ข้อมูลนักศึกษา บริษัท ตำแหน่ง และช่วงฝึกงานจากตารางมอบหมายจริง'
            : 'Student, company, position, and internship period from live assignment records.'
        }
      >
        {assignments.length === 0 ? (
          <EmptyState
            title={isThai ? 'ยังไม่มีการมอบหมายอาจารย์ที่ปรึกษา' : 'No advisor assignments'}
            description={
              isThai
                ? 'รายการจะปรากฏเมื่อมีการบันทึกการมอบหมายในระบบ'
                : 'Assignments will appear after they are saved in the system.'
            }
            icon={UserRoundCheck}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {assignments.map((assignment) => (
              <article
                key={assignment.assignment_id}
                className="rounded-2xl border border-border bg-card p-5 transition hover:border-primary/20"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">
                      {assignment.student_code || (isThai ? 'ไม่มีรหัส' : 'No student ID')}
                    </p>
                    <h3 className="mt-2 font-display text-lg font-bold text-foreground">
                      {assignment.student_name}
                    </h3>
                  </div>
                  <StatusPill
                    label={assignment.internship_status}
                    tone={assignment.internship_status === 'placed' ? 'success' : 'neutral'}
                  />
                </div>
                <div className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-muted-foreground">{isThai ? 'บริษัท' : 'Company'}</p>
                    <p className="mt-1 font-semibold text-foreground">{assignment.company_name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{assignment.position_name}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">{isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisor'}</p>
                    <p className="mt-1 font-semibold text-foreground">{assignment.advisor_name}</p>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays className="size-3.5" />
                      {formatDate(assignment.start_date, language)} —{' '}
                      {formatDate(assignment.end_date, language)}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </DashboardSection>

      <DashboardSection
        id="directory"
        eyebrow={isThai ? 'Partner directory' : 'Partner directory'}
        title={isThai ? 'บริษัทและตำแหน่งฝึกงาน' : 'Companies and internship positions'}
        description={
          isThai
            ? 'รายการจาก /companies และ /positions โดยไม่มีข้อมูลจำลอง'
            : 'Live records from /companies and /positions with no mock values.'
        }
      >
        <div className="grid gap-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-xl font-bold text-foreground">
                {isThai ? 'บริษัทในระบบ' : 'Companies'}
              </h3>
              <StatusPill
                label={`${formatNumber(companies.length, language)} ${isThai ? 'รายการ' : 'records'}`}
                tone="neutral"
              />
            </div>
            {companies.length === 0 ? (
              <EmptyState
                className="mt-5"
                title={isThai ? 'ยังไม่มีบริษัท' : 'No companies'}
                description={
                  isThai
                    ? 'ข้อมูลบริษัทจะปรากฏเมื่อเจ้าหน้าที่บันทึกข้อมูลจริง'
                    : 'Company records will appear after staff save them.'
                }
                icon={Building2}
              />
            ) : (
              <div className="mt-5 divide-y divide-border border-y border-border">
                {companies.map((company) => (
                  <div key={company.company_id} className="py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h4 className="font-semibold text-foreground">{company.company_name}</h4>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {company.industry || (isThai ? 'ไม่ระบุอุตสาหกรรม' : 'Industry not specified')}
                        </p>
                      </div>
                      <StatusPill
                        label={company.is_active ? (isThai ? 'ใช้งาน' : 'Active') : (isThai ? 'ปิด' : 'Inactive')}
                        tone={company.is_active ? 'success' : 'neutral'}
                      />
                    </div>
                    {company.province ? (
                      <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="size-3.5" />
                        {company.province}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-xl font-bold text-foreground">
                {isThai ? 'ตำแหน่งฝึกงาน' : 'Internship positions'}
              </h3>
              <StatusPill
                label={`${formatNumber(positions.length, language)} ${isThai ? 'รายการ' : 'records'}`}
                tone="neutral"
              />
            </div>
            {positions.length === 0 ? (
              <EmptyState
                className="mt-5"
                title={isThai ? 'ยังไม่มีตำแหน่ง' : 'No positions'}
                description={
                  isThai
                    ? 'ตำแหน่งที่เปิดใช้งานจะปรากฏที่นี่'
                    : 'Active positions will appear here.'
                }
                icon={ClipboardCheck}
              />
            ) : (
              <div className="mt-5 divide-y divide-border border-y border-border">
                {positions.map((position) => (
                  <div key={position.position_id} className="py-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h4 className="font-semibold text-foreground">{position.position_name}</h4>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {companyNames.get(position.company_id) || position.company_id}
                        </p>
                      </div>
                      <StatusPill
                        label={position.status}
                        tone={position.status === 'open' ? 'success' : 'neutral'}
                      />
                    </div>
                    {position.description ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">
                        {position.description}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DashboardSection>

      <DashboardSection
        id="availability"
        eyebrow={isThai ? 'Data availability' : 'Data availability'}
        title={isThai ? 'คิวงานที่ยังไม่พร้อมแสดง' : 'Queues awaiting a working data source'}
        description={
          isThai
            ? 'ไม่มีการสร้างรายการประมาณการสำหรับส่วนที่ backend ยังอ่านข้อมูลไม่ได้'
            : 'No estimated records are created for backend queues that currently cannot be read.'
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <DataUnavailable
            title={isThai ? 'ตรวจใบสมัครและจับคู่' : 'Application review and matching'}
            description={
              isThai
                ? 'เส้นทาง /staffs/applications ยังไม่สามารถอ่านรายการได้ จึงไม่แสดงจำนวนหรือรายการประมาณการ'
                : 'The /staffs/applications route is not currently returning records, so no estimated queue is displayed.'
            }
          />
          <DataUnavailable
            title={isThai ? 'คำขอสมัครใช้งาน' : 'Registration requests'}
            description={
              isThai
                ? 'เส้นทาง /staffs/registrations ยังไม่พร้อมใช้งาน จึงไม่มีตัวเลขหรือรายชื่อที่แสดง'
                : 'The /staffs/registrations route is not ready, so no count or names are shown.'
            }
          />
        </div>
      </DashboardSection>
    </div>
  )
}
