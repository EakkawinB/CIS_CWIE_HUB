'use client'

import { useState } from 'react'
import { Filter, KeyRound, Search, ShieldCheck, UserPlus } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminDisabledInput,
  AdminEmptyModule,
  AdminFilterBar,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
  AdminUnavailableButton,
} from './admin-module-primitives'
import type { AdminAuthUser } from './admin-types'

export function AdminUsersModule({ authUser }: { authUser: AdminAuthUser }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [subview, setSubview] = useState<'directory' | 'rbac'>('directory')

  return (
    <div id="admin-users-module" className="space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'การจัดการบัญชีผู้ใช้งานและสิทธิ์การเข้าถึง (RBAC)'
            : 'User Accounts & Access Governance (RBAC)'
        }
        description={
          isThai
            ? 'โครงสร้างรายชื่อผู้ใช้และตารางสิทธิ์ตามต้นแบบ โดยไม่สร้างบัญชีหรือสิทธิ์ที่ไม่มีในฐานข้อมูล'
            : 'Reference directory and permission-matrix structure without inventing accounts or grants.'
        }
        action={
          <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint จัดการผู้ใช้' : 'No admin user-management endpoint'}>
            <UserPlus className="size-4" />
            {isThai ? 'เพิ่มผู้ใช้' : 'Add user'}
          </AdminUnavailableButton>
        }
      />

      <div className="flex w-fit rounded-xl bg-muted p-1">
        <button
          type="button"
          onClick={() => setSubview('directory')}
          className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
            subview === 'directory'
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {isThai ? 'รายชื่อผู้ใช้' : 'User directory'}
        </button>
        <button
          type="button"
          onClick={() => setSubview('rbac')}
          className={`rounded-lg px-3 py-2 text-xs font-bold transition ${
            subview === 'rbac'
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {isThai ? 'ตารางสิทธิ์ RBAC' : 'RBAC matrix'}
        </button>
      </div>

      {subview === 'directory' ? (
        <div className="space-y-4">
          <AdminFilterBar>
            <AdminDisabledInput
              placeholder={
                isThai
                  ? 'ค้นหาชื่อ อีเมล แผนก หรือรหัสผู้ใช้'
                  : 'Search name, email, department, or ID'
              }
              icon={<Search className="size-4" />}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Filter className="size-4" />
              <span>{isThai ? 'บทบาท:' : 'Role:'}</span>
              {['All', 'Admin', 'Staff', 'Advisor', 'Mentor', 'Student'].map(
                (role) => (
                  <span
                    key={role}
                    className="cursor-not-allowed rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 font-semibold opacity-70"
                  >
                    {role === 'All' ? (isThai ? 'ทั้งหมด' : 'All') : role}
                  </span>
                )
              )}
            </div>
          </AdminFilterBar>

          <AdminPanel>
            <AdminPanelTitle
              title={isThai ? 'รายชื่อบัญชีผู้ใช้' : 'User accounts'}
              description={
                isThai
                  ? 'โครงสร้างตารางพร้อมค้นหาและกรองตามต้นแบบ'
                  : 'The reference table structure with search and role filters.'
              }
            />
            <AdminEmptyModule
              compact
              title={isThai ? 'ยังไม่มี endpoint รายชื่อผู้ใช้สำหรับผู้ดูแล' : 'No administrator user-directory endpoint'}
              description={
                isThai
                  ? 'ข้อมูลบัญชีทั้งหมดต้องมาจาก API การจัดการผู้ใช้ จึงยังไม่แสดงรายการจำลอง'
                  : 'Account rows must come from a live administration API, so no mock directory is rendered.'
              }
            />
          </AdminPanel>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(19rem,0.65fr)]">
          <AdminPanel>
            <AdminPanelTitle
              title={isThai ? 'ตารางสิทธิ์ตามบทบาท' : 'Role permissions matrix'}
              description={
                isThai
                  ? 'ต้องมี endpoint ส่งสิทธิ์ของทุกบทบาทเพื่อสร้างตารางเต็ม'
                  : 'A complete matrix requires an endpoint returning every role grant.'
              }
            />
            <AdminEmptyModule
              title={isThai ? 'รอข้อมูลสิทธิ์เทียบข้ามบทบาท' : 'Cross-role grants are awaiting a live endpoint'}
              description={
                isThai
                  ? 'แสดงได้เฉพาะสิทธิ์ของเซสชันผู้ดูแลปัจจุบัน เพื่อไม่สร้างตารางสิทธิ์ขึ้นเอง'
                  : 'Only the current administrator grants are shown; no role matrix is fabricated.'
              }
            />
          </AdminPanel>

          <AdminPanel>
            <AdminPanelTitle
              title={isThai ? 'สิทธิ์ที่ยืนยันแล้ว' : 'Verified permissions'}
              description={
                isThai
                  ? 'จาก /auth/me ของเซสชันผู้ดูแลจริง'
                  : 'From /auth/me for the current administrator session.'
              }
            />
            <div className="space-y-2">
              {authUser.permissions.map((permission) => (
                <div
                  key={permission}
                  className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5"
                >
                  <KeyRound className="size-3.5 shrink-0 text-primary" />
                  <span className="min-w-0 break-all font-mono text-[11px] font-semibold text-foreground">
                    {permission}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-2 rounded-xl bg-primary/5 px-3 py-2.5 text-xs text-primary ring-1 ring-primary/10">
              <ShieldCheck className="size-4" />
              {isThai ? 'ยืนยันจาก API แล้ว' : 'Verified from live API'}
            </div>
          </AdminPanel>
        </div>
      )}
    </div>
  )
}
