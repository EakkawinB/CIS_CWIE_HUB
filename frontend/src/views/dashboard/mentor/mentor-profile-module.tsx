'use client'

import {
  BadgeCheck,
  BriefcaseBusiness,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import type { MentorProfileResponseDto } from '@/src/services/api'

import {
  MentorModuleHeader,
  MentorPanel,
  MentorPanelTitle,
} from './mentor-module-primitives'

const formatRole = createEnumFormatter('adminRole')

export function MentorProfileModule({
  profile,
  authEmail,
}: {
  profile: MentorProfileResponseDto
  authEmail: string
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
            ? 'ข้อมูลบัญชีและสิทธิ์ที่ใช้งานอยู่'
            : 'Your account details and available permissions.'
        }
      />

      <MentorPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-lg bg-primary font-display text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/15">
            {(profile.first_name?.[0] || authEmail[0] || 'M').toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-primary/15">
                {isThai ? 'พี่เลี้ยง' : 'Mentor'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300">
                <BadgeCheck className="size-3.5" />
                {isThai ? 'ข้อมูลยืนยันแล้ว' : 'Verified record'}
              </span>
            </div>
            <h3 className="mt-3 break-all font-display text-2xl font-bold text-foreground">
              {displayName || authEmail}
            </h3>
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
              value: formatRole('mentor', language),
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
                className="flex items-start gap-3 rounded-lg bg-muted/45 p-4"
              >
                <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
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
            title={isThai ? 'ข้อมูลบริษัทและหน่วยงาน' : 'Company and department data'}
            description={
              isThai
                ? 'ยังไม่มีข้อมูลบริษัท แผนก หรือที่อยู่ของพี่เลี้ยง'
                : 'Mentor company, department, and workplace details are not available.'
            }
          />
          <div className="rounded-lg border border-border bg-muted/50 p-4 text-sm leading-6 text-muted-foreground">
            {isThai
              ? 'ข้อมูลบริษัท แผนก และที่อยู่ของพี่เลี้ยง จะแสดงเมื่อมีข้อมูลให้ตรวจสอบ'
              : 'Company, department, and workplace details will appear when available.'}
          </div>
        </MentorPanel>
      </div>
    </div>
  )
}
