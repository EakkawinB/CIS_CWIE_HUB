'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  CalendarDays,
  CircleCheckBig,
  GraduationCap,
  Phone,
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
  getMyAdvisorProfile,
  getMyAdvisorStudents,
  type AdvisorProfileResponseDto,
  type AdvisorStudentDto,
} from '@/src/services/api'

type AdvisorDashboardData = {
  profile: AdvisorProfileResponseDto
  students: AdvisorStudentDto[]
}

export function AdvisorDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [data, setData] = useState<AdvisorDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [profile, students] = await Promise.all([
        getMyAdvisorProfile(),
        getMyAdvisorStudents(),
      ])
      setData({ profile, students })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลอาจารย์ที่ปรึกษาได้ กรุณาลองใหม่'
          : 'The advisor workspace could not be loaded. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const placementStats = useMemo(() => {
    if (!data) return { placed: 0, closed: 0 }
    return data.students.reduce(
      (summary, student) => {
        if (student.internship_status === 'closed') summary.closed += 1
        else summary.placed += 1
        return summary
      },
      { placed: 0, closed: 0 }
    )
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

  const { profile, students } = data
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()

  return (
    <div className="space-y-12">
      <section id="overview" className="scroll-mt-28">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_30px_80px_-50px_rgba(59,35,48,0.8)] sm:p-9">
          <div
            className="absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(circle_at_80%_20%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_42%)]"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                <Sparkles className="size-3.5" />
                {isThai ? 'พื้นที่อาจารย์ที่ปรึกษา' : 'Advisor workspace'}
              </div>
              <h1 className="mt-5 max-w-3xl font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                {displayName || (isThai ? 'สวัสดีอาจารย์' : 'Welcome, advisor')}
                <span className="text-primary">.</span>
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                {isThai
                  ? 'ดูนักศึกษาในความดูแล สถานะการฝึกงาน และข้อมูลติดต่อจากฐานข้อมูลจริง'
                  : 'Review assigned students, internship placement, and live contact records from one workspace.'}
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {profile.department ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                    <GraduationCap className="size-3.5" />
                    {profile.department}
                  </span>
                ) : null}
                {profile.phone ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                    <Phone className="size-3.5" />
                    {profile.phone}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="grid min-w-0 gap-3 sm:grid-cols-3 lg:w-[30rem]">
              <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isThai ? 'นักศึกษาที่ดูแล' : 'Assigned students'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-foreground">
                  {formatNumber(students.length, language)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isThai ? 'กำลังฝึกงาน' : 'Placed'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-primary">
                  {formatNumber(placementStats.placed, language)}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
                <p className="text-xs font-semibold text-muted-foreground">
                  {isThai ? 'ปิดการฝึกงาน' : 'Closed'}
                </p>
                <p className="mt-2 font-display text-3xl font-bold text-foreground">
                  {formatNumber(placementStats.closed, language)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={Users}
            label={isThai ? 'นักศึกษาในความดูแล' : 'Assigned students'}
            value={formatNumber(students.length, language)}
            detail={isThai ? 'จาก /advisors/me/students' : 'From /advisors/me/students'}
            tone="primary"
          />
          <MetricCard
            icon={UserRoundCheck}
            label={isThai ? 'สถานะ placed' : 'Placed status'}
            value={formatNumber(placementStats.placed, language)}
            detail={isThai ? 'นักศึกษาที่ยังอยู่ในช่วงฝึกงาน' : 'Students currently in internship'}
            tone="success"
          />
          <MetricCard
            icon={CircleCheckBig}
            label={isThai ? 'สถานะ closed' : 'Closed status'}
            value={formatNumber(placementStats.closed, language)}
            detail={isThai ? 'จำนวนที่ปิดช่วงฝึกงานแล้ว' : 'Completed internship records'}
            tone="neutral"
          />
          <MetricCard
            icon={GraduationCap}
            label={isThai ? 'แผนก' : 'Department'}
            value={profile.department || (isThai ? 'ไม่ระบุ' : 'Not specified')}
            detail={isThai ? 'จาก /advisors/me' : 'From /advisors/me'}
            tone="secondary"
          />
        </div>
      </section>

      <DashboardSection
        id="students"
        eyebrow={isThai ? 'Live roster' : 'Live roster'}
        title={isThai ? 'นักศึกษาในความดูแล' : 'Students in your care'}
        description={
          isThai
            ? 'รายชื่อและสถานะจากความสัมพันธ์ที่ปรึกษาในฐานข้อมูล'
            : 'Names and placement status come directly from advisor assignments in the database.'
        }
      >
        {students.length === 0 ? (
          <EmptyState
            title={isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No assigned students'}
            description={
              isThai
                ? 'ข้อมูลจะปรากฏเมื่อมีการมอบหมายนักศึกษาให้คุณในระบบ'
                : 'Students will appear after an advisor assignment is saved.'
            }
            icon={Users}
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="hidden grid-cols-[minmax(12rem,1.1fr)_minmax(13rem,1.4fr)_minmax(9rem,0.8fr)_7rem] gap-4 border-b border-border bg-muted/40 px-5 py-3 text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground lg:grid">
              <span>{isThai ? 'นักศึกษา' : 'Student'}</span>
              <span>{isThai ? 'บริษัทและตำแหน่ง' : 'Company & position'}</span>
              <span>{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</span>
              <span>{isThai ? 'สถานะ' : 'Status'}</span>
            </div>
            <div className="divide-y divide-border">
              {students.map((student) => (
                <article
                  key={student.student_id}
                  className="grid gap-4 px-5 py-5 transition hover:bg-muted/20 lg:grid-cols-[minmax(12rem,1.1fr)_minmax(13rem,1.4fr)_minmax(9rem,0.8fr)_7rem] lg:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 font-display text-sm font-bold text-primary">
                        {student.student_name?.charAt(0) || '—'}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold text-foreground">
                          {student.student_name}
                        </h3>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {student.student_code || (isThai ? 'ไม่มีรหัส' : 'No student ID')} ·{' '}
                          {student.email}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 truncate text-sm font-semibold text-foreground">
                      <Building2 className="size-4 shrink-0 text-primary" />
                      {student.company_name}
                    </p>
                    <p className="mt-1 truncate pl-6 text-xs text-muted-foreground">
                      {student.position_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarDays className="size-4 shrink-0" />
                    <span>
                      {formatDate(student.start_date, language)} —{' '}
                      {formatDate(student.end_date, language)}
                    </span>
                  </div>
                  <div>
                    <StatusPill
                      label={student.internship_status}
                      tone={student.internship_status === 'placed' ? 'success' : 'neutral'}
                    />
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </DashboardSection>

      <DashboardSection
        id="availability"
        eyebrow={isThai ? 'Data availability' : 'Data availability'}
        title={isThai ? 'ส่วนที่ยังไม่มีข้อมูลจาก API' : 'Areas awaiting a live endpoint'}
        description={
          isThai
            ? 'ระบบจะไม่แสดงคิวอนุมัติหรือกิจกรรมจำลองจนกว่าจะมีข้อมูลจริงจาก backend'
            : 'No approval queue or simulated activity is shown until the backend exposes live records.'
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <DataUnavailable
            title={isThai ? 'คิวอนุมัติใบสมัคร' : 'Application approval queue'}
            description={
              isThai
                ? 'เส้นทาง /advisors/applications ยังไม่สามารถอ่านรายการได้ จึงไม่แสดงจำนวนหรือรายการประมาณการ'
                : 'The /advisors/applications route is not currently returning records, so no estimated queue is displayed.'
            }
          />
          <DataUnavailable
            title={isThai ? 'บันทึกประจำสัปดาห์และนิเทศ' : 'Weekly diaries and visits'}
            description={
              isThai
                ? 'ยังไม่มี endpoint สำหรับกิจกรรมเหล่านี้ในบัญชีอาจารย์ที่ปรึกษา'
                : 'These features do not yet have an advisor-scoped endpoint in the current API.'
            }
          />
        </div>
      </DashboardSection>
    </div>
  )
}
