'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BookOpenCheck,
  BriefcaseBusiness,
  FileText,
  GraduationCap,
  MapPin,
  Sparkles,
  UserRound,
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
  browseCompanies,
  getMyAdvisor,
  getMyDocuments,
  getMyStudentProfile,
  type DocumentResponseDto,
  type StudentAdvisorDto,
  type StudentProfileResponseDto,
} from '@/src/services/api'
import type { CompanyBrowse } from '@/src/types/company'

type StudentDashboardData = {
  profile: StudentProfileResponseDto
  documents: DocumentResponseDto[]
  advisor: StudentAdvisorDto
  companies: CompanyBrowse[]
}

export function StudentDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [data, setData] = useState<StudentDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [profile, documents, advisor, companies] = await Promise.all([
        getMyStudentProfile(),
        getMyDocuments(),
        getMyAdvisor(),
        browseCompanies({ position_status: 'open' }),
      ])
      setData({ profile, documents, advisor, companies })
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลนักศึกษาจากระบบได้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่'
          : 'The student workspace could not be loaded. Check the API connection and try again.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai])

  useEffect(() => {
    void loadDashboard()
  }, [loadDashboard])

  const profileCompletion = useMemo(() => {
    if (!data) return 0
    const fields = [
      data.profile.email,
      data.profile.first_name,
      data.profile.last_name,
      data.profile.phone,
      data.profile.major,
      data.profile.year,
      data.profile.gpax,
    ]
    const complete = fields.filter(
      (value) => value !== null && value !== undefined && value !== ''
    ).length
    return Math.round((complete / fields.length) * 100)
  }, [data])

  const openPositions = useMemo(() => {
    if (!data) return []
    return data.companies.flatMap((company) =>
      company.positions.map((position) => ({
        ...position,
        company_name: company.company_name,
        province: company.province,
      }))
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

  const { profile, documents, advisor } = data
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const advisorName = advisor.advisor_name?.trim()

  const journey = [
    {
      icon: UserRound,
      label: isThai ? 'ข้อมูลนักศึกษา' : 'Student profile',
      value: `${profileCompletion}%`,
      detail: isThai ? 'ความครบถ้วนจากข้อมูล DB' : 'Completeness from DB fields',
      complete: profileCompletion === 100,
    },
    {
      icon: FileText,
      label: isThai ? 'เอกสารที่อัปโหลด' : 'Uploaded documents',
      value: formatNumber(documents.length, language),
      detail: isThai ? 'รายการจาก /documents/me' : 'Records from /documents/me',
      complete: documents.length > 0,
    },
    {
      icon: GraduationCap,
      label: isThai ? 'อาจารย์ที่ปรึกษา' : 'Assigned advisor',
      value: advisorName || (isThai ? 'ยังไม่มีข้อมูล' : 'Not assigned'),
      detail: isThai ? 'ข้อมูลจาก /students/me/advisor' : 'From /students/me/advisor',
      complete: Boolean(advisorName),
    },
  ]

  return (
    <div className="space-y-12">
      <section id="overview" className="scroll-mt-28">
        <div className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-[0_30px_80px_-50px_rgba(59,35,48,0.8)]">
          <div
            className="absolute inset-0 bg-[radial-gradient(circle_at_85%_15%,color-mix(in_oklab,var(--primary)_22%,transparent),transparent_34%),radial-gradient(circle_at_5%_100%,color-mix(in_oklab,var(--secondary)_12%,transparent),transparent_30%)]"
            aria-hidden="true"
          />
          <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-center lg:p-10">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
                <Sparkles className="size-3.5" />
                {isThai ? 'พื้นที่ทำงานนักศึกษา' : 'Student workspace'}
              </div>
              <h1 className="mt-5 max-w-3xl font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                {displayName || (isThai ? 'สวัสดี' : 'Welcome')}
                <span className="text-primary">.</span>
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                {isThai
                  ? 'ติดตามโปรไฟล์ เอกสาร ที่ปรึกษา และโอกาสฝึกงานที่เปิดอยู่จากข้อมูลฐานข้อมูลเดียวกัน'
                  : 'Track your profile, documents, advisor, and open opportunities from one live CWIE record.'}
              </p>
              <div className="mt-6 flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-full bg-muted px-3 py-1.5 text-muted-foreground">
                  {profile.student_id || (isThai ? 'ไม่มีรหัสนักศึกษา' : 'No student ID')}
                </span>
                <span className="rounded-full bg-muted px-3 py-1.5 text-muted-foreground">
                  {profile.major || (isThai ? 'ไม่ระบุสาขา' : 'No major')}
                </span>
                {profile.gpax !== null ? (
                  <span className="rounded-full bg-primary/10 px-3 py-1.5 text-primary">
                    GPAX {profile.gpax}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="mx-auto w-full max-w-[15rem]">
              <div
                className="relative grid aspect-square place-items-center rounded-full p-3"
                style={{
                  background: `conic-gradient(var(--primary) ${profileCompletion * 3.6}deg, var(--muted) 0deg)`,
                }}
              >
                <div className="grid size-full place-items-center rounded-full bg-card text-center shadow-inner">
                  <div>
                    <p className="font-display text-4xl font-bold text-foreground">
                      {profileCompletion}%
                    </p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      {isThai ? 'ข้อมูลโปรไฟล์' : 'Profile data'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            icon={UserRound}
            label={isThai ? 'ความครบถ้วนโปรไฟล์' : 'Profile completeness'}
            value={`${profileCompletion}%`}
            detail={isThai ? 'คำนวณจากฟิลด์ที่มีในฐานข้อมูล' : 'Calculated from populated DB fields'}
            tone="primary"
          />
          <MetricCard
            icon={FileText}
            label={isThai ? 'เอกสาร' : 'Documents'}
            value={formatNumber(documents.length, language)}
            detail={isThai ? 'จำนวนรายการที่อัปโหลดแล้ว' : 'Uploaded record count'}
            tone="secondary"
          />
          <MetricCard
            icon={BriefcaseBusiness}
            label={isThai ? 'ตำแหน่งที่เปิด' : 'Open positions'}
            value={formatNumber(openPositions.length, language)}
            detail={isThai ? 'จากบริษัทที่เปิดใช้งานในระบบ' : 'From active company records'}
            tone="success"
          />
          <MetricCard
            icon={GraduationCap}
            label={isThai ? 'ที่ปรึกษา' : 'Advisor'}
            value={advisorName ? (isThai ? 'มีข้อมูล' : 'Assigned') : (isThai ? 'ยังไม่มี' : 'Not assigned')}
            detail={advisorName || (isThai ? 'ยังไม่พบการมอบหมาย' : 'No assignment found')}
            tone="neutral"
          />
        </div>
      </section>

      <DashboardSection
        id="journey"
        eyebrow={isThai ? 'CWIE journey' : 'CWIE journey'}
        title={isThai ? 'สถานะการเตรียมตัว' : 'Your preparation pulse'}
        description={
          isThai
            ? 'ทุกช่องสถานะด้านล่างอ้างอิงข้อมูลที่มีในฐานข้อมูลจริง'
            : 'Each checkpoint below reflects records currently available in the database.'
        }
      >
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(19rem,0.75fr)]">
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="grid gap-4 md:grid-cols-3">
              {journey.map((item, index) => {
                const Icon = item.icon
                return (
                  <div key={item.label} className="relative">
                    {index < journey.length - 1 ? (
                      <span className="absolute left-10 top-5 hidden h-px w-[calc(100%-2.5rem)] bg-border md:block" />
                    ) : null}
                    <div className="relative">
                      <span
                        className={`grid size-10 place-items-center rounded-xl ring-1 ${
                          item.complete
                            ? 'bg-primary text-primary-foreground ring-primary'
                            : 'bg-muted text-muted-foreground ring-border'
                        }`}
                      >
                        <Icon className="size-4" />
                      </span>
                      <p className="mt-4 text-sm font-bold text-foreground">{item.label}</p>
                      <p className="mt-1 break-words text-lg font-semibold text-primary">
                        {item.value}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.detail}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          <DataUnavailable
            title={
              isThai
                ? 'สถานะการจับคู่และการฝึกงานยังไม่พร้อมแสดง'
                : 'Matching and internship status are not ready to display'
            }
            description={
              isThai
                ? 'ระบบยังไม่รองรับข้อมูลส่วนนี้ในเวลานี้ เราจึงไม่แสดงสถานะจำลองหรือตัวเลขประมาณการ'
                : 'This live service area is currently unavailable, so no mock status or estimated values are shown.'
            }
          />
        </div>
      </DashboardSection>

      <DashboardSection
        id="documents"
        eyebrow={isThai ? 'Live records' : 'Live records'}
        title={isThai ? 'เอกสารของคุณ' : 'Your documents'}
        description={
          isThai
            ? 'รายการเอกสารที่ระบบบันทึกไว้สำหรับนักศึกษาคนนี้'
            : 'Documents currently stored for this student.'
        }
      >
        {documents.length === 0 ? (
          <EmptyState
            title={isThai ? 'ยังไม่มีเอกสารในระบบ' : 'No documents in the database'}
            description={
              isThai
                ? 'เมื่อมีการอัปโหลดเอกสาร รายการจะปรากฏที่นี่โดยอัตโนมัติ'
                : 'Uploaded records will appear here automatically.'
            }
            icon={BookOpenCheck}
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {documents.map((document) => (
              <article
                key={document.id}
                className="flex items-start gap-4 rounded-2xl border border-border bg-card p-4"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <FileText className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="truncate font-semibold text-foreground">
                      {document.document_type || (isThai ? 'เอกสาร' : 'Document')}
                    </h3>
                    <StatusPill
                      label={document.status}
                      tone={document.status === 'approved' ? 'success' : 'neutral'}
                    />
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDate(document.uploaded_at, language)}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </DashboardSection>

      <DashboardSection
        id="opportunities"
        eyebrow={isThai ? 'Open opportunities' : 'Open opportunities'}
        title={isThai ? 'ตำแหน่งฝึกงานที่เปิดอยู่' : 'Positions currently open'}
        description={
          isThai
            ? 'ข้อมูลบริษัทและตำแหน่งที่เปิดรับสมัครในระบบจริง'
            : 'Live company and position records with open status.'
        }
      >
        {openPositions.length === 0 ? (
          <EmptyState
            title={isThai ? 'ยังไม่มีตำแหน่งที่เปิดอยู่' : 'No open positions right now'}
            description={
              isThai
                ? 'เมื่อเจ้าหน้าที่เปิดตำแหน่งใหม่ ข้อมูลจะปรากฏที่นี่'
                : 'New records will appear when staff open a position.'
            }
            icon={BriefcaseBusiness}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {openPositions.map((position) => (
              <article
                key={position.position_id}
                className="group rounded-2xl border border-border bg-card p-5 transition hover:border-primary/25 hover:shadow-lg hover:shadow-primary/5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">
                      {position.company_name}
                    </p>
                    <h3 className="mt-2 font-display text-lg font-bold text-foreground">
                      {position.position_name}
                    </h3>
                  </div>
                  <StatusPill label="open" tone="success" />
                </div>
                {position.description ? (
                  <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted-foreground">
                    {position.description}
                  </p>
                ) : null}
                <div className="mt-5 flex flex-wrap gap-2 text-xs text-muted-foreground">
                  {position.province ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5">
                      <MapPin className="size-3.5" />
                      {position.province}
                    </span>
                  ) : null}
                  {position.capacity !== null ? (
                    <span className="rounded-full bg-muted px-3 py-1.5">
                      {isThai ? 'จำนวนรับ' : 'Capacity'} {position.capacity}
                    </span>
                  ) : null}
                  {position.salary !== null ? (
                    <span className="rounded-full bg-muted px-3 py-1.5">
                      {position.salary} {isThai ? 'บาท' : 'THB'}
                    </span>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </DashboardSection>
    </div>
  )
}
