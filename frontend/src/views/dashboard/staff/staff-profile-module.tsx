'use client'

import {
  BadgeCheck,
  Edit3,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { StaffProfileResponseDto } from '@/src/services/api'

import {
  StaffDisabledButton,
  StaffEmptyModule,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import type { StaffWorkspaceData } from './staff-types'

export function StaffProfileModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const profile = data.profile
  const displayName = profile
    ? `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
    : data.authEmail

  return (
    <div id="staff-profile-module" className="max-w-5xl space-y-6">
      <StaffModuleHeader
        title={isThai ? 'ข้อมูลเจ้าหน้าที่และความปลอดภัย' : 'Staff Profile & Security'}
        description={
          isThai
            ? 'ข้อมูลบัญชีและสิทธิ์จาก /staffs/me และ /auth/me'
            : 'Identity and permissions verified through /staffs/me and /auth/me.'
        }
        action={
          <StaffDisabledButton
            title={isThai ? 'ยังไม่มี endpoint อัปเดตโปรไฟล์' : 'No staff profile update endpoint'}
          >
            <Edit3 className="size-4" />
            {isThai ? 'แก้ไขโปรไฟล์' : 'Edit profile'}
          </StaffDisabledButton>
        }
      />

      <StaffPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-primary font-display text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/15">
            {(profile?.first_name?.[0] || data.authEmail[0] || 'S').toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                Staff
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300">
                <BadgeCheck className="size-3.5" />
                {isThai ? 'ข้อมูลยืนยันแล้ว' : 'Verified record'}
              </span>
            </div>
            <h3 className="mt-3 break-all font-display text-2xl font-bold text-foreground">
              {displayName || data.authEmail}
            </h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {profile?.staff_id || '—'}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          {[
            {
              icon: Mail,
              label: isThai ? 'อีเมลบัญชี' : 'Account email',
              value: data.authEmail,
            },
            {
              icon: Phone,
              label: isThai ? 'เบอร์โทรศัพท์' : 'Phone',
              value: profile?.phone || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: UserRound,
              label: isThai ? 'ภาควิชา' : 'Department',
              value:
                profile?.department || (isThai ? 'ไม่ระบุ' : 'Not specified'),
            },
            {
              icon: ShieldCheck,
              label: isThai ? 'บทบาท' : 'Role',
              value: 'staff',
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
      </StaffPanel>

      <div className="grid gap-6 lg:grid-cols-2">
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'สิทธิ์ของบัญชี' : 'Account permissions'}
            description={
              isThai
                ? 'รายการจาก /auth/me ของเซสชันจริง'
                : 'Live grants returned by /auth/me.'
            }
            action={<KeyRound className="size-5 text-primary" />}
          />
          <div className="space-y-2">
            {data.permissions.map((permission) => (
              <div
                key={permission}
                className="flex items-center gap-2 rounded-xl bg-muted/45 px-3 py-2.5"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span className="min-w-0 break-all font-mono text-[11px] font-semibold text-foreground">
                  {permission}
                </span>
              </div>
            ))}
          </div>
        </StaffPanel>

        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'ข้อมูลเพิ่มเติม' : 'Additional staff data'}
            description={
              isThai
                ? 'ยังไม่มี endpoint สำหรับรูปภาพ ตำแหน่ง หรือประวัติการเข้าสู่ระบบ'
                : 'No endpoint currently exposes avatar, office, or sign-in history.'
            }
          />
          <StaffEmptyModule
            compact
            title={isThai ? 'รอข้อมูลเจ้าหน้าที่เพิ่มเติม' : 'Additional staff data awaits Phase 2'}
            description={
              isThai
                ? 'ไม่มีข้อมูลตัวอย่างจากต้นแบบถูกนำมาใช้'
                : 'No prototype identity or employment data is copied into this workspace.'
            }
          />
        </StaffPanel>
      </div>
    </div>
  )
}
