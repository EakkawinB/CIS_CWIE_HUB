'use client'

import {
  BadgeCheck,
  BriefcaseBusiness,
  Edit3,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { MentorProfileResponseDto } from '@/src/services/api'

import {
  MentorDisabledButton,
  MentorEmptyModule,
  MentorModuleHeader,
  MentorPanel,
  MentorPanelTitle,
} from './mentor-module-primitives'

export function MentorProfileModule({
  profile,
  authEmail,
  permissions,
}: {
  profile: MentorProfileResponseDto
  authEmail: string
  permissions: string[]
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()

  return (
    <div id="mentor-profile-module" className="max-w-5xl space-y-6">
      <MentorModuleHeader
        title={isThai ? 'ข้อมูลพี่เลี้ยงและความปลอดภัย' : 'Mentor Profile & Security'}
        description={
          isThai
            ? 'ข้อมูลตัวตนและสิทธิ์จาก /mentors/me และ /auth/me'
            : 'Identity and permissions verified through /mentors/me and /auth/me.'
        }
        action={
          <MentorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint อัปเดตโปรไฟล์พี่เลี้ยง' : 'No mentor profile update endpoint'}
          >
            <Edit3 className="size-4" />
            {isThai ? 'แก้ไขโปรไฟล์' : 'Edit profile'}
          </MentorDisabledButton>
        }
      />

      <MentorPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-primary font-display text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/15">
            {(profile.first_name?.[0] || authEmail[0] || 'M').toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                {isThai ? 'พี่เลี้ยง' : 'Mentor'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300">
                <BadgeCheck className="size-3.5" />
                {isThai ? 'ข้อมูลยืนยันแล้ว' : 'Verified record'}
              </span>
            </div>
            <h3 className="mt-3 break-all font-display text-2xl font-bold text-foreground">
              {displayName || authEmail}
            </h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {profile.mentor_id}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          {[
            {
              icon: Mail,
              label: isThai ? 'อีเมลบัญชี' : 'Account email',
              value: authEmail,
            },
            {
              icon: Phone,
              label: isThai ? 'เบอร์โทรศัพท์' : 'Phone',
              value: profile.phone || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: BriefcaseBusiness,
              label: isThai ? 'บทบาท' : 'Role',
              value: 'mentor',
            },
            {
              icon: UserRound,
              label: isThai ? 'ขอบเขตปีการศึกษา' : 'Academic-year scope',
              value: profile.academic_year_id
                ? isThai
                  ? 'กำหนดแล้ว'
                  : 'Configured'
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
                  <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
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
      </MentorPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        <MentorPanel>
          <MentorPanelTitle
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
                <KeyRound className="size-3.5 shrink-0 text-primary" />
                <span className="min-w-0 break-all font-mono text-[11px] font-semibold text-foreground">
                  {permission}
                </span>
              </div>
            ))}
          </div>
        </MentorPanel>

        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'ข้อมูลบริษัทและหน่วยงาน' : 'Company and department data'}
            description={
              isThai
                ? 'ยังไม่มี endpoint สำหรับบริษัท แผนก หรือที่อยู่ของพี่เลี้ยง'
                : 'No endpoint currently exposes the mentor company, department, or workplace address.'
            }
          />
          <MentorEmptyModule
            compact
            title={isThai ? 'รอข้อมูลสถานประกอบการ' : 'Enterprise data awaits Phase 2'}
            description={
              isThai
                ? 'ไม่มีชื่อบริษัทหรือข้อมูลตัวอย่างจากต้นแบบถูกนำมาใช้'
                : 'No prototype company identity or workplace data is copied into this workspace.'
            }
          />
        </MentorPanel>
      </div>
    </div>
  )
}
