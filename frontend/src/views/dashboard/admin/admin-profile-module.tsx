'use client'

import {
  Key,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'
import type { AdminAuthUser } from './admin-types'

export function AdminProfileModule({ authUser }: { authUser: AdminAuthUser }) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="admin-profile-module" className="max-w-5xl space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'ข้อมูลส่วนตัวผู้ดูแลระบบ'
            : 'Administrator Profile & Security'
        }
        description={
          isThai
            ? 'ข้อมูลบัญชีและสิทธิ์ที่ยืนยันแล้วจาก /auth/me'
            : 'Account identity and permissions verified through /auth/me.'
        }
      />

      <AdminPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-primary font-display text-2xl font-bold text-primary-foreground shadow-sm">
            {authUser.email.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                {authUser.role}
              </span>
            </div>
            <h3 className="mt-3 break-all font-display text-2xl font-bold text-foreground">
              {authUser.email}
            </h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {isThai ? 'รหัสโปรไฟล์:' : 'Profile ID:'} {authUser.profile_id}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-xl bg-muted/45 p-4">
            <Mail className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
                {isThai ? 'อีเมลบัญชี' : 'Account email'}
              </p>
              <p className="mt-1 break-all font-mono text-xs font-semibold text-foreground">
                {authUser.email}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl bg-muted/45 p-4">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.1em] text-muted-foreground">
                {isThai ? 'สิทธิ์ที่ยืนยันแล้ว' : 'Verified grants'}
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-foreground">
                {authUser.permissions.length}
              </p>
            </div>
          </div>
        </div>
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'สิทธิ์การเข้าถึงของเซสชัน' : 'Session access grants'}
          description={
            isThai
              ? 'รายการสิทธิ์จริงจาก /auth/me'
              : 'Live permission strings returned by /auth/me.'
          }
          action={<Key className="size-5 text-primary" />}
        />
        <div className="grid gap-2 md:grid-cols-2">
          {authUser.permissions.map((permission) => (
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
      </AdminPanel>

      <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/30 p-4">
        <UserRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-sm leading-6 text-muted-foreground">
          {isThai
            ? 'ข้อมูลความปลอดภัยเพิ่มเติม เช่น ประวัติการเข้าสู่ระบบและข้อมูลติดต่อ จะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้'
            : 'Additional security details, including login history and contact information, will appear when a verified endpoint is available.'}
        </p>
      </div>
    </div>
  )
}
