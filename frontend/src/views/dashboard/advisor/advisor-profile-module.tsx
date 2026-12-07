'use client'

import {
  BadgeCheck,
  Edit3,
  GraduationCap,
  Mail,
  Phone,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { AdvisorProfileResponseDto } from '@/src/services/api'

import {
  AdvisorDisabledButton,
  AdvisorEmptyModule,
  AdvisorModuleHeader,
  AdvisorPanel,
  AdvisorPanelTitle,
} from './advisor-module-primitives'

export function AdvisorProfileModule({
  profile,
  authEmail,
}: {
  profile: AdvisorProfileResponseDto
  authEmail: string
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()

  return (
    <div id="advisor-profile-module" className="max-w-5xl space-y-6">
      <AdvisorModuleHeader
        title={isThai ? 'ข้อมูลอาจารย์ที่ปรึกษา' : 'Advisor Profile'}
        description={
          isThai
            ? 'ข้อมูลตัวตนและโปรไฟล์ที่ยืนยันจาก /advisors/me'
            : 'Identity and profile information verified through /advisors/me.'
        }
        action={
          <AdvisorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint อัปเดตโปรไฟล์อาจารย์' : 'No advisor profile update endpoint'}
          >
            <Edit3 className="size-4" />
            {isThai ? 'แก้ไขโปรไฟล์' : 'Edit profile'}
          </AdvisorDisabledButton>
        }
      />

      <AdvisorPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-primary font-display text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/15">
            {(profile.first_name?.[0] || authEmail[0] || 'A').toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                {isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisor'}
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
              {profile.advisor_id}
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
              icon: GraduationCap,
              label: isThai ? 'ภาควิชา' : 'Department',
              value:
                profile.department || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: Phone,
              label: isThai ? 'เบอร์โทรศัพท์' : 'Phone',
              value: profile.phone || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: UserRound,
              label: isThai ? 'บทบาท' : 'Role',
              value: 'advisor',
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
      </AdvisorPanel>

      <AdvisorPanel>
        <AdvisorPanelTitle
          title={isThai ? 'ข้อมูลเพิ่มเติม' : 'Additional advisor data'}
          description={
            isThai
              ? 'ยังไม่มี endpoint สำหรับห้องทำงาน ความเชี่ยวชาญ และประวัติการเข้าสู่ระบบ'
              : 'No endpoint currently exposes office room, research specialties, or login history.'
          }
        />
        <AdvisorEmptyModule
          compact
          title={isThai ? 'รอข้อมูลอาจารย์เพิ่มเติม' : 'Additional advisor data awaits Phase 2'}
          description={
            isThai
              ? 'ไม่มีข้อมูลส่วนตัวจำลองจากต้นแบบแสดงในหน้านี้'
              : 'No reference identity or specialty data is copied into this workspace.'
          }
        />
      </AdvisorPanel>
    </div>
  )
}
