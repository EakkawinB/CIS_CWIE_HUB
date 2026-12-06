'use client'

import {
  AlertTriangle,
  Database,
  Key,
  Save,
  Shield,
  SlidersHorizontal,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminEmptyModule,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
  AdminUnavailableButton,
} from './admin-module-primitives'

export function AdminSystemConfigModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  const configFields = [
    {
      label: isThai ? 'อายุ OTP (วินาที)' : 'OTP expiry (seconds)',
      hint: isThai ? 'รอค่าจาก /admin/system-config' : 'Awaiting /admin/system-config',
    },
    {
      label: isThai ? 'หมดอายุเซสชัน (นาที)' : 'Session idle timeout (minutes)',
      hint: isThai ? 'รอค่าจาก /admin/system-config' : 'Awaiting /admin/system-config',
    },
    {
      label: isThai ? 'ไฟล์อัปโหลดสูงสุด (MB)' : 'Maximum upload (MB)',
      hint: isThai ? 'รอค่าจาก /admin/system-config' : 'Awaiting /admin/system-config',
    },
  ]

  return (
    <div id="admin-system-config-module" className="space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'การตั้งค่าระบบและความปลอดภัย'
            : 'System Configuration & Security'
        }
        description={
          isThai
            ? 'โครงสร้างนโยบาย SSO, maintenance mode, OTP และ session ตามต้นแบบ'
            : 'Reference structure for SSO policy, maintenance mode, OTP, and session controls.'
        }
        action={
          <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint บันทึกการตั้งค่า' : 'No admin configuration endpoint'}>
            <Save className="size-4" />
            {isThai ? 'บันทึกการตั้งค่า' : 'Save configuration'}
          </AdminUnavailableButton>
        }
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-amber-500/30 bg-amber-500/5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-amber-600 ring-1 ring-amber-500/20 dark:text-amber-300">
            <AlertTriangle className="size-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-foreground">
              {isThai ? 'โหมดระงับการใช้งานเพื่อบำรุงรักษา' : 'Maintenance mode'}
            </h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              {isThai
                ? 'โหมดนี้ต้องอ่านและบันทึกจาก backend จึงยังไม่มีสวิตช์เปิดใช้งานในหน้านี้'
                : 'This mode must be read and saved through the backend, so no working toggle is exposed here.'}
            </p>
          </div>
        </div>
        <span className="w-fit rounded-full bg-card px-3 py-1.5 text-xs font-bold text-muted-foreground ring-1 ring-border">
          {isThai ? 'รอข้อมูลระบบ' : 'Awaiting system data'}
        </span>
      </div>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'นโยบายการยืนยันตัวตนและ SSO' : 'Authentication & SSO policy'}
          description={
            isThai
              ? 'การเปิด SSO และโดเมนอีเมลที่อนุญาตต้องมาจาก endpoint การตั้งค่าระบบ'
              : 'SSO enablement and allowed email domains must come from an admin configuration endpoint.'
          }
          action={<Shield className="size-5 text-primary" />}
        />
        <div className="space-y-3">
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/35 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {isThai ? 'KMUTNB ICIT Single Sign-On' : 'KMUTNB ICIT Single Sign-On'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {isThai ? 'สถานะจะแสดงเมื่อมีข้อมูลจริง' : 'State will appear when live configuration is available.'}
              </p>
            </div>
            <span className="rounded-full bg-card px-3 py-1.5 text-xs font-bold text-muted-foreground ring-1 ring-border">
              —
            </span>
          </div>
          <div className="rounded-xl border border-border bg-muted/35 p-4">
            <p className="text-sm font-semibold text-foreground">
              {isThai ? 'โดเมนอีเมลที่อนุญาต' : 'Allowed email domains'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isThai ? 'รอรายการโดเมนจาก backend' : 'Awaiting the backend domain list.'}
            </p>
            <div className="mt-3 flex gap-2">
              <input
                disabled
                placeholder="@kmutnb.ac.th"
                className="h-10 flex-1 rounded-xl border border-border bg-card px-3 font-mono text-sm text-muted-foreground outline-none"
              />
              <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint โดเมน' : 'No admin domain endpoint'}>
                {isThai ? 'เพิ่มโดเมน' : 'Add domain'}
              </AdminUnavailableButton>
            </div>
          </div>
        </div>
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'นโยบาย OTP และเซสชัน' : 'OTP and session policy'}
          description={
            isThai
              ? 'โครงสร้างพารามิเตอร์ตามต้นแบบ แต่ไม่แสดงค่าตั้งต้น'
              : 'Reference parameter layout without displaying static configuration values.'
          }
          action={<Key className="size-5 text-primary" />}
        />
        <div className="grid gap-4 md:grid-cols-3">
          {configFields.map((field) => (
            <div key={field.label} className="rounded-xl border border-border bg-muted/35 p-4">
              <label className="text-sm font-semibold text-foreground">{field.label}</label>
              <input
                disabled
                value=""
                placeholder="—"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 font-mono text-sm text-muted-foreground outline-none"
              />
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">{field.hint}</p>
            </div>
          ))}
        </div>
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'นโยบายการรวมผลประเมิน' : 'Assessment aggregation policy'}
          description={
            isThai
              ? 'โครงสร้างสำหรับนโยบายผู้ประเมินสองฝ่าย'
              : 'Reference structure for dual-assessor aggregation policy.'
          }
          action={<Database className="size-5 text-primary" />}
        />
        <AdminEmptyModule
          compact
          title={isThai ? 'ยังไม่มีข้อมูลนโยบายการประเมิน' : 'Assessment policy is awaiting a live endpoint'}
          description={
            isThai
              ? 'สูตร สัดส่วน และสถานะการเปิดใช้งานจะมาจากระบบจริงเท่านั้น'
              : 'Formula, weights, and enablement state will be loaded from the live system.'
          }
        />
      </AdminPanel>

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <SlidersHorizontal className="size-4" />
        {isThai
          ? 'โมดูลนี้พร้อมใช้งานเมื่อ backend มี endpoint การตั้งค่าระบบ'
          : 'This module becomes active when the backend exposes system configuration.'}
      </div>
    </div>
  )
}
