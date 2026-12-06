'use client'

import {
  BadgeCheck,
  Key,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminEmptyModule,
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
          <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-primary font-display text-2xl font-bold text-primary-foreground shadow-lg shadow-primary/15">
            {authUser.email.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                {authUser.role}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-600/15 dark:text-emerald-300">
                <BadgeCheck className="size-3.5" />
                {isThai ? 'เซสชันยืนยันแล้ว' : 'Verified session'}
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
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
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
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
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

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'ข้อมูลความปลอดภัยและเซสชันเพิ่มเติม' : 'Additional security and session data'}
          description={
            isThai
              ? 'ยังไม่มี endpoint สำหรับคีย์ฮาร์ดแวร์ ประวัติการเข้าสู่ระบบ และข้อมูลติดต่อ'
              : 'No endpoint currently exposes hardware keys, login history, or contact details.'
          }
          action={<UserRound className="size-5 text-primary" />}
        />
        <AdminEmptyModule
          compact
          title={isThai ? 'รอข้อมูลความปลอดภัยเพิ่มเติม' : 'Additional security data is awaiting Phase 2'}
          description={
            isThai
              ? 'ข้อมูลทั้งหมดในส่วนนี้จะถูกซ่อนจนกว่าจะมี API และไม่มีค่าตั้งต้นจากต้นแบบ'
              : 'Every value remains hidden until a live API is available; no reference identity is copied.'
          }
        />
      </AdminPanel>
    </div>
  )
}
