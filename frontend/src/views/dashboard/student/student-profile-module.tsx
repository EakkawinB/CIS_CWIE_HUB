'use client'

import {
  BadgeCheck,
  FileText,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type {
  ResumeResponseDto,
  StudentProfileResponseDto,
} from '@/src/services/api'

import {
  DashboardBadge,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'

import {
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

const formatDocumentStatus = createEnumFormatter('documentStatus')

export function StudentProfileModule({
  profile,
  resume,
  authEmail,
  permissions,
}: {
  profile: StudentProfileResponseDto
  resume: ResumeResponseDto | null
  authEmail: string
  permissions: string[]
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
  const completion = Math.round(
    (profileFields.filter(
      (value) => value !== null && value !== undefined && value !== ''
    ).length /
      profileFields.length) *
      100
  )

  return (
    <div id="student-profile-module" className="max-w-5xl space-y-6">
      <StudentModuleHeader
        title={
          isThai ? 'ข้อมูลส่วนตัวนักศึกษา' : 'Student Profile & Security'
        }
        description={
          isThai
            ? 'ข้อมูลบัญชีและสิทธิ์ที่ยืนยันจาก /students/me และ /auth/me'
            : 'Account identity and permissions verified through /students/me and /auth/me.'
        }
      />

      <StudentPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-primary font-display text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/15">
            {(profile.first_name?.[0] || profile.email[0] || 'S').toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                {isThai ? 'นักศึกษา' : 'Student'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300">
                <BadgeCheck className="size-3.5" />
                {isThai ? 'ข้อมูลยืนยันแล้ว' : 'Verified record'}
              </span>
            </div>
            <h3 className="mt-3 break-all font-display text-2xl font-bold text-foreground">
              {displayName || profile.email}
            </h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {profile.student_id || (isThai ? 'ไม่มีรหัสนักศึกษา' : 'No student ID')}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          {[
            {
              icon: Mail,
              label: isThai ? 'อีเมลบัญชี' : 'Account email',
              value: authEmail || profile.email,
            },
            {
              icon: UserRound,
              label: isThai ? 'สาขาวิชา' : 'Major',
              value: profile.major || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: Phone,
              label: isThai ? 'เบอร์โทรศัพท์' : 'Phone',
              value: profile.phone || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: BadgeCheck,
              label: 'GPAX',
              value:
                profile.gpax !== null
                  ? String(profile.gpax)
                  : isThai
                    ? 'ไม่ระบุ'
                    : 'Not specified',
            },
          ].map((field) => {
            const Icon = field.icon
            return (
              <div
                key={field.label}
                className="flex items-start gap-3 rounded-xl bg-muted/45 p-4"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    {field.label}
                  </p>
                  <p className="mt-1 break-words font-mono text-xs font-semibold text-foreground">
                    {field.value}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </StudentPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'Resume' : 'Resume'}
            description={
              isThai
                ? 'สถานะจาก /documents/resume/me'
                : 'Status from /documents/resume/me.'
            }
            action={<FileText className="size-5 text-primary" />}
          />
          {resume ? (
            <div className="rounded-xl border border-border bg-muted/35 p-4">
              <p className="text-sm font-semibold text-foreground">
                {resume.document_type || 'resume'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {formatDocumentStatus(resume.status, language)} ·{' '}
                {resume.uploaded_at
                  ? new Date(resume.uploaded_at).toLocaleDateString(
                      isThai ? 'th-TH' : 'en-GB'
                    )
                  : '—'}
              </p>
            </div>
          ) : (
            <StudentEmptyModule
              compact
              title={isThai ? 'ยังไม่มี Resume' : 'No resume found'}
              description={
                isThai
                  ? 'สามารถเพิ่ม Resume ได้ในโมดูลเอกสาร'
                  : 'A resume can be added from the Documents module.'
              }
            />
          )}
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'สิทธิ์ของบัญชี' : 'Account permissions'}
            description={
              isThai
                ? 'รายการจาก /auth/me ของเซสชันจริง'
                : 'Live grants returned by /auth/me.'
            }
            action={<ShieldCheck className="size-5 text-primary" />}
          />
          <div className="space-y-2">
            {permissions.map((permission) => (
              <div
                key={permission}
                className="flex items-center gap-2 rounded-xl bg-muted/45 px-3 py-2.5"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span className="min-w-0 break-all font-mono text-xs font-semibold text-foreground">
                  {permission}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-border pt-4">
            <p className="text-xs text-muted-foreground">
              {isThai ? 'ความครบถ้วนข้อมูลโปรไฟล์:' : 'Profile completeness:'}{' '}
              <span className="font-display text-lg font-bold text-primary">
                {completion}%
              </span>
            </p>
            <p className="mt-3 rounded-xl border border-dashed border-primary/25 bg-primary/5 p-4 text-sm leading-6 text-muted-foreground">
              {isThai
                ? 'การแก้ไขโปรไฟล์และข้อมูลประวัติการเข้าสู่ระบบจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้'
                : 'Profile editing and sign-in history will appear when a verified endpoint is available.'}
            </p>
          </div>
        </StudentPanel>
      </div>
    </div>
  )
}
