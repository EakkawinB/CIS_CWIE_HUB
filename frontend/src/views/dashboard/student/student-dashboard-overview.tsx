'use client'

import {
  ArrowRight,
  BriefcaseBusiness,
  CheckCircle2,
  FileCheck2,
  FileText,
  GraduationCap,
  Sparkles,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type {
  DocumentResponseDto,
  ResumeResponseDto,
  StudentAdvisorDto,
  StudentProfileResponseDto,
} from '@/src/services/api'
import type { CompanyBrowse } from '@/src/types/company'

import { StudentPanel, StudentPanelTitle } from './student-module-primitives'
import type { StudentTab } from './student-types'

export function StudentDashboardOverview({
  profile,
  documents,
  resume,
  advisor,
  companies,
  onNavigate,
}: {
  profile: StudentProfileResponseDto
  documents: DocumentResponseDto[]
  resume: ResumeResponseDto | null
  advisor: StudentAdvisorDto
  companies: CompanyBrowse[]
  onNavigate: (tab: StudentTab) => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const profileFields = [
    profile.email,
    profile.first_name,
    profile.last_name,
    profile.phone,
    profile.major,
    profile.year,
    profile.gpax,
  ]
  const profileCompletion = Math.round(
    (profileFields.filter(
      (value) => value !== null && value !== undefined && value !== ''
    ).length /
      profileFields.length) *
      100
  )
  const openPositions = companies.flatMap((company) =>
    company.positions.map((position) => ({
      ...position,
      companyName: company.company_name,
    }))
  )

  const readiness = [
    {
      icon: UserRound,
      title: isThai ? 'ข้อมูลนักศึกษา' : 'Student profile',
      value: `${profileCompletion}%`,
      detail: isThai ? 'ความครบถ้วนจากฟิลด์ DB' : 'Completeness from DB fields',
      complete: profileCompletion === 100,
    },
    {
      icon: FileCheck2,
      title: isThai ? 'Resume' : 'Resume',
      value: resume ? resume.status : isThai ? 'ยังไม่มี' : 'Not uploaded',
      detail: resume?.uploaded_at
        ? isThai
          ? 'บันทึกจาก /documents/resume/me'
          : 'Loaded from /documents/resume/me'
        : isThai
          ? 'ไม่พบ Resume ในระบบ'
          : 'No resume record found',
      complete: Boolean(resume),
    },
    {
      icon: GraduationCap,
      title: isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisor',
      value: advisor.advisor_name || (isThai ? 'ยังไม่มีข้อมูล' : 'Not assigned'),
      detail: isThai ? 'จาก /students/me/advisor' : 'From /students/me/advisor',
      complete: Boolean(advisor.advisor_name),
    },
  ]

  return (
    <div id="student-dashboard-overview" className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-[0_28px_70px_-45px_rgba(59,35,48,0.85)] sm:p-8">
        <div
          className="absolute inset-0 bg-[radial-gradient(circle_at_88%_8%,color-mix(in_oklab,var(--primary)_18%,transparent),transparent_38%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--secondary)_8%,transparent),transparent_32%)]"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/8 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-primary">
              <Sparkles className="size-3.5" />
              {isThai ? 'พื้นที่นักศึกษา • ข้อมูลสด' : 'Student workspace • Live data'}
            </div>
            <h2 className="mt-5 max-w-3xl font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              {displayName || (isThai ? 'สวัสดี' : 'Welcome')}
              <span className="text-primary">.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-muted-foreground">
              {isThai
                ? 'ติดตามความพร้อมของเอกสาร ที่ปรึกษา และโอกาสฝึกงานจากข้อมูลที่บันทึกจริง'
                : 'Track document readiness, your advisor, and live internship opportunities from actual records.'}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                {profile.student_id || (isThai ? 'ไม่มีรหัสนักศึกษา' : 'No student ID')}
              </span>
              <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                {profile.major || (isThai ? 'ไม่ระบุสาขา' : 'Major not specified')}
              </span>
              {profile.gpax !== null ? (
                <span className="rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">
                  GPAX {profile.gpax}
                </span>
              ) : null}
            </div>
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-3 lg:w-[30rem]">
            <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
              <p className="text-xs font-semibold text-muted-foreground">
                {isThai ? 'ความครบถ้วนโปรไฟล์' : 'Profile completion'}
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">
                {profileCompletion}%
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
              <p className="text-xs font-semibold text-muted-foreground">
                {isThai ? 'เอกสาร' : 'Documents'}
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-primary">
                {documents.length}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-background/70 p-4 backdrop-blur">
              <p className="text-xs font-semibold text-muted-foreground">
                {isThai ? 'ตำแหน่งที่เปิด' : 'Open positions'}
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">
                {openPositions.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      <StudentPanel>
        <StudentPanelTitle
          title={isThai ? 'ความพร้อมก่อนเริ่มหลักสูตร' : 'CWIE readiness'}
          description={
            isThai
              ? 'สถานะจากข้อมูลนักศึกษา เอกสาร และที่ปรึกษาเท่านั้น'
              : 'Only student, document, and advisor records are included.'
          }
        />
        <div className="grid gap-4 md:grid-cols-3">
          {readiness.map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-border bg-muted/25 p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <span
                    className={`grid size-10 place-items-center rounded-xl ${
                      item.complete
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-card text-muted-foreground ring-1 ring-border'
                    }`}
                  >
                    <Icon className="size-4" />
                  </span>
                  {item.complete ? (
                    <CheckCircle2 className="size-4 text-emerald-500" />
                  ) : null}
                </div>
                <p className="mt-4 text-sm font-bold text-foreground">{item.title}</p>
                <p className="mt-1 break-words font-semibold text-primary">{item.value}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {item.detail}
                </p>
              </div>
            )
          })}
        </div>
      </StudentPanel>

      <section className="grid gap-5 xl:grid-cols-3">
        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'สถานะเอกสาร' : 'Document status'}
            action={
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                {isThai ? 'ดูทั้งหมด' : 'View all'}
                <ArrowRight className="size-3.5" />
              </button>
            }
          />
          <div className="space-y-3">
            {documents.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isThai ? 'ยังไม่มีเอกสารในระบบ' : 'No documents in the database.'}
              </p>
            ) : (
              documents.slice(0, 4).map((document) => (
                <div
                  key={document.id}
                  className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="size-4 shrink-0 text-primary" />
                    <span className="truncate text-sm font-medium text-foreground">
                      {document.document_type || (isThai ? 'เอกสาร' : 'Document')}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground">
                    {document.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle title={isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisor'} />
          <div className="rounded-2xl bg-muted/35 p-4">
            <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <GraduationCap className="size-5" />
            </span>
            <p className="mt-4 text-sm font-bold text-foreground">
              {advisor.advisor_name || (isThai ? 'ยังไม่มีข้อมูลที่ปรึกษา' : 'No advisor assigned')}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {isThai
                ? 'ข้อมูลจาก /students/me/advisor'
                : 'Loaded from /students/me/advisor.'}
            </p>
          </div>
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'โอกาสฝึกงานที่เปิด' : 'Open opportunities'}
            action={
              <button
                type="button"
                onClick={() => onNavigate('companies')}
                className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
              >
                {isThai ? 'ดูทั้งหมด' : 'View all'}
                <ArrowRight className="size-3.5" />
              </button>
            }
          />
          <div className="space-y-3">
            {openPositions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isThai ? 'ยังไม่มีตำแหน่งที่เปิดอยู่' : 'No open positions right now.'}
              </p>
            ) : (
              openPositions.slice(0, 4).map((position) => (
                <div key={position.position_id} className="flex gap-3">
                  <BriefcaseBusiness className="mt-0.5 size-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {position.position_name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {position.companyName}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </StudentPanel>
      </section>
    </div>
  )
}
