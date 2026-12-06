'use client'

import { Download, Filter, RefreshCw, Search, ShieldAlert } from 'lucide-react'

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

export function AdminAuditLogsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="admin-audit-logs-module" className="space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'บันทึกประวัติความปลอดภัยและการใช้งานระบบ'
            : 'Security Audit Trail & Telemetry'
        }
        description={
          isThai
            ? 'โครงสร้างตารางค้นหา กรอง และส่งออก CSV ตามต้นแบบ'
            : 'Reference table structure with search, filters, and CSV export.'
        }
        action={
          <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint audit log' : 'No audit-log endpoint'}>
            <Download className="size-4" />
            {isThai ? 'ส่งออก CSV' : 'Export CSV'}
          </AdminUnavailableButton>
        }
      />

      <AdminFilterBar>
        <AdminDisabledInput
          placeholder={
            isThai
              ? 'ค้นหาเหตุการณ์ ผู้ใช้ IP หรือรายละเอียด'
              : 'Search event, user, IP, or details'
          }
          icon={<Search className="size-4" />}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="size-4" />
            {isThai ? 'บทบาท / สถานะ' : 'Role / status'}
          </span>
          <span className="cursor-not-allowed rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground opacity-70">
            {isThai ? 'ทุกบทบาท' : 'All roles'}
          </span>
          <span className="cursor-not-allowed rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs font-semibold text-muted-foreground opacity-70">
            {isThai ? 'ทุกสถานะ' : 'All statuses'}
          </span>
          <button
            type="button"
            disabled
            className="grid size-9 cursor-not-allowed place-items-center rounded-lg border border-border bg-muted/50 text-muted-foreground opacity-70"
            title={isThai ? 'รอข้อมูล audit log' : 'Awaiting audit data'}
          >
            <RefreshCw className="size-4" />
          </button>
        </div>
      </AdminFilterBar>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'รายการเหตุการณ์' : 'Event records'}
          description={
            isThai
              ? 'ตารางจะแสดงเมื่อ backend มี audit feed และการส่งออก CSV'
              : 'Rows will appear when the backend provides an audit feed and CSV export.'
          }
          action={<ShieldAlert className="size-5 text-primary" />}
        />

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{isThai ? 'รหัส / เวลา' : 'Event / time'}</th>
                <th className="px-4 py-3">{isThai ? 'ผู้ใช้' : 'User'}</th>
                <th className="px-4 py-3">{isThai ? 'บทบาท' : 'Role'}</th>
                <th className="px-4 py-3">{isThai ? 'การกระทำ' : 'Action'}</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th>
                <th className="px-4 py-3">{isThai ? 'รายละเอียด' : 'Details'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7} className="p-0">
                  <AdminEmptyModule
                    compact
                    title={isThai ? 'ยังไม่มี audit log' : 'No audit records'}
                    description={
                      isThai
                        ? 'backend ยังไม่มี endpoint สำหรับบันทึกประวัติการใช้งานของผู้ดูแล'
                        : 'The backend has no administrator audit-log endpoint yet.'
                    }
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AdminPanel>
    </div>
  )
}
