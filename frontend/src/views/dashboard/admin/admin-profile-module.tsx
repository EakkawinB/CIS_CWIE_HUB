'use client'

import {
  Key,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react'

import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'

import {
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'
import type { AdminAuthUser } from './admin-types'

const formatRole = createEnumFormatter('adminRole')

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
            ? 'ข้อมูลบัญชีและสิทธิ์ที่ใช้งานอยู่'
            : 'Your account details and available permissions.'
        }
      />

      <AdminPanel>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <span className="grid size-20 shrink-0 place-items-center rounded-lg bg-primary font-display text-2xl font-bold text-primary-foreground">
            {authUser.email.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary ring-1 ring-primary/15">
                {formatRole(authUser.role, language)}
              </span>
            </div>
            <h3 className="mt-3 break-all font-display text-2xl font-bold text-foreground">
              {authUser.email}
            </h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              {isThai ? 'รหัสอ้างอิง:' : 'Reference:'} {String(authUser.profile_id).slice(0, 8)}
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <div className="flex items-start gap-3 rounded-lg bg-muted/45 p-4">
            <Mail className="mt-0.5 size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {isThai ? 'อีเมลบัญชี' : 'Account email'}
              </p>
              <p className="mt-1 break-all font-mono text-xs font-semibold text-foreground">
                {authUser.email}
              </p>
            </div>
          </div>
        </div>
      </AdminPanel>

      <div className="flex items-start gap-3 rounded-lg bg-muted/50 p-4">
        <UserRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <p className="text-sm leading-6 text-muted-foreground">
          {isThai
            ? 'ข้อมูลความปลอดภัยเพิ่มเติม เช่น ประวัติการเข้าสู่ระบบและข้อมูลติดต่อ จะแสดงเมื่อมีข้อมูลให้ตรวจสอบ'
            : 'Additional security details, including login history and contact information, will appear when available.'}
        </p>
      </div>
    </div>
  )
}
