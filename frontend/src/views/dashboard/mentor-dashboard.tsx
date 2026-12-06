'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  BadgeCheck,
  CircleHelp,
  Phone,
  Sparkles,
  UserRound,
  UsersRound,
} from 'lucide-react'

import {
  DashboardError,
  DashboardSection,
  DashboardSkeleton,
  DataUnavailable,
  MetricCard,
  StatusPill,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import {
  getMyMentorProfile,
  type MentorProfileResponseDto,
} from '@/src/services/api'

export function MentorDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [profile, setProfile] = useState<MentorProfileResponseDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setProfile(await getMyMentorProfile())
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลพี่เลี้ยงได้ กรุณาลองใหม่'
          : 'The mentor workspace could not be loaded. Please try again.'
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
  if (!profile) return null

  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()

  return (
    <div className="space-y-12">
      <section id="overview" className="scroll-mt-28">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_30px_80px_-50px_rgba(59,35,48,0.8)] sm:p-9 lg:p-11">
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,color-mix(in_oklab,var(--primary)_20%,transparent),transparent_36%),linear-gradient(120deg,transparent_55%,color-mix(in_oklab,var(--secondary)_8%,transparent))]"
            aria-hidden="true"
          />
          <div className="relative grid gap-9 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                <Sparkles className="size-3.5" />
                {isThai ? 'พื้นที่พี่เลี้ยง' : 'Mentor workspace'}
              </div>
              <h1 className="mt-5 max-w-3xl font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                {displayName || (isThai ? 'สวัสดีพี่เลี้ยง' : 'Welcome, mentor')}
                <span className="text-primary">.</span>
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                {isThai
                  ? 'พื้นที่นี้เชื่อมกับโปรไฟล์พี่เลี้ยงจากฐานข้อมูลจริง และจะขยายตาม endpoint สำหรับนักศึกษาและการประเมิน'
                  : 'This workspace is connected to the live mentor profile and will expand as student and evaluation endpoints become available.'}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-background/70 p-5 backdrop-blur">
              <div className="flex items-center gap-3">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
                  <BadgeCheck className="size-6" />
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">
                    {isThai ? 'ข้อมูลโปรไฟล์เชื่อมต่อแล้ว' : 'Profile connected'}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    /mentors/me
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={UserRound}
            label={isThai ? 'ชื่อพี่เลี้ยง' : 'Mentor name'}
            value={displayName || (isThai ? 'ไม่ระบุ' : 'Not specified')}
            detail={isThai ? 'จากโปรไฟล์ในฐานข้อมูล' : 'From the live database profile'}
            tone="primary"
          />
          <MetricCard
            icon={Phone}
            label={isThai ? 'เบอร์โทรศัพท์' : 'Phone'}
            value={profile.phone || (isThai ? 'ไม่ระบุ' : 'Not specified')}
            detail={isThai ? 'ข้อมูลติดต่อในโปรไฟล์' : 'Contact field in the profile'}
            tone="neutral"
          />
          <MetricCard
            icon={BadgeCheck}
            label={isThai ? 'สถานะ API' : 'API status'}
            value={isThai ? 'เชื่อมต่อแล้ว' : 'Connected'}
            detail={isThai ? 'ตรวจสอบจากข้อมูลจริง' : 'Verified from a live response'}
            tone="success"
          />
          <MetricCard
            icon={UsersRound}
            label={isThai ? 'นักศึกษาในความดูแล' : 'Assigned students'}
            value={isThai ? 'ยังไม่มีข้อมูล' : 'Not available'}
            detail={isThai ? 'รอ endpoint ที่เป็นเฉพาะพี่เลี้ยง' : 'Awaiting a mentor-scoped endpoint'}
            tone="secondary"
          />
        </div>
      </section>

      <DashboardSection
        id="profile"
        eyebrow={isThai ? 'Live profile' : 'Live profile'}
        title={isThai ? 'ข้อมูลพี่เลี้ยง' : 'Mentor profile'}
        description={
          isThai
            ? 'ข้อมูลนี้มาจาก /mentors/me และไม่มีค่าตั้งต้นจาก mock'
            : 'These values come directly from /mentors/me with no mock fallback.'
        }
      >
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-primary">
                  {isThai ? 'บัญชีพี่เลี้ยง' : 'Mentor account'}
                </p>
                <h3 className="mt-2 font-display text-2xl font-bold text-foreground">
                  {displayName || (isThai ? 'ไม่ระบุชื่อ' : 'Name not specified')}
                </h3>
              </div>
              <StatusPill
                label={isThai ? 'ข้อมูลจริง' : 'Live record'}
                tone="success"
              />
            </div>
            <dl className="mt-6 divide-y divide-border border-y border-border">
              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="text-sm text-muted-foreground">{isThai ? 'เบอร์โทรศัพท์' : 'Phone'}</dt>
                <dd className="text-sm font-semibold text-foreground">
                  {profile.phone || (isThai ? 'ไม่ระบุ' : 'Not specified')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-4">
                <dt className="text-sm text-muted-foreground">
                  {isThai ? 'ปีการศึกษาที่ผูกไว้' : 'Linked academic year'}
                </dt>
                <dd className="text-sm font-semibold text-foreground">
                  {profile.academic_year_id
                    ? isThai
                      ? 'มีข้อมูลแล้ว'
                      : 'Configured'
                    : isThai
                      ? 'ไม่ระบุ'
                      : 'Not specified'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-2xl border border-border bg-card p-6">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <CircleHelp className="size-5" />
            </span>
            <h3 className="mt-5 font-display text-xl font-bold text-foreground">
              {isThai ? 'ขอบเขตที่ระบบรองรับในวันนี้' : 'What this workspace supports today'}
            </h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isThai
                ? 'หน้านี้แสดงเฉพาะโปรไฟล์ที่มี API จริงและไม่สร้างรายการนักศึกษา ใบลงเวลา หรือผลประเมินขึ้นมาเอง'
                : 'This page only renders the profile backed by a live endpoint and does not invent students, timesheets, or evaluations.'}
            </p>
          </div>
        </div>
      </DashboardSection>

      <DashboardSection
        id="availability"
        eyebrow={isThai ? 'Data availability' : 'Data availability'}
        title={isThai ? 'ฟีเจอร์ที่รอข้อมูลจาก API' : 'Features awaiting live data'}
        description={
          isThai
            ? 'พื้นที่เหล่านี้จะเปิดใช้งานเมื่อ backend มี endpoint ที่เข้าถึงข้อมูลของพี่เลี้ยงโดยตรง'
            : 'These areas will activate when the backend exposes mentor-scoped endpoints.'
        }
      >
        <div className="grid gap-4 md:grid-cols-3">
          <DataUnavailable
            title={isThai ? 'รายชื่อนักศึกษา' : 'Student roster'}
            description={
              isThai
                ? 'ยังไม่มี endpoint สำหรับนักศึกษาที่พี่เลี้ยงดูแล'
                : 'No endpoint currently lists students assigned to this mentor.'
            }
          />
          <DataUnavailable
            title={isThai ? 'ใบลงเวลาการทำงาน' : 'Timesheets'}
            description={
              isThai
                ? 'ยังไม่มีข้อมูลใบลงเวลาและการอนุมัติจาก API'
                : 'Timesheet records and approval actions are not exposed yet.'
            }
          />
          <DataUnavailable
            title={isThai ? 'การประเมินผล' : 'Evaluations'}
            description={
              isThai
                ? 'ยังไม่มีข้อมูลผลประเมินกลางภาคหรือปลายภาคจาก API'
                : 'Midterm and final evaluation records are not exposed yet.'
            }
          />
        </div>
      </DashboardSection>
    </div>
  )
}
