'use client'

import { Clock, Database, FileArchive, HardDrive, Plus } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminEmptyModule,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
  AdminUnavailableButton,
} from './admin-module-primitives'

export function AdminBackupRestoreModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  const statusCards = [
    {
      icon: Clock,
      title: isThai ? 'กำหนดการสำรองอัตโนมัติ' : 'Automated schedule',
      detail: isThai ? 'รอข้อมูล schedule จากระบบ' : 'Awaiting schedule data',
    },
    {
      icon: Database,
      title: isThai ? 'จุดกู้คืนล่าสุด' : 'Latest recovery point',
      detail: isThai ? 'รอ snapshot จริง' : 'Awaiting a live snapshot',
    },
    {
      icon: HardDrive,
      title: isThai ? 'พื้นที่จัดเก็บสำรอง' : 'Backup footprint',
      detail: isThai ? 'รอข้อมูล storage' : 'Awaiting storage data',
    },
  ]

  return (
    <div id="admin-backup-restore-module" className="space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'การสำรองและกู้คืนฐานข้อมูล'
            : 'Database Backup & Disaster Recovery'
        }
        description={
          isThai
            ? 'โครงสร้างชุดสำรอง ตารางประวัติ และการกู้คืนตามต้นแบบ'
            : 'Reference snapshot, history, and recovery structure.'
        }
        action={
          <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint สำรองข้อมูล' : 'No backup endpoint'}>
            <Plus className="size-4" />
            {isThai ? 'สร้างชุดสำรอง' : 'Create snapshot'}
          </AdminUnavailableButton>
        }
      />

      <section className="grid gap-4 md:grid-cols-3">
        {statusCards.map((card) => {
          const Icon = card.icon
          return (
            <div
              key={card.title}
              className="rounded-2xl border border-border bg-card p-5 shadow-[0_12px_30px_-26px_rgba(59,35,48,0.7)]"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  {card.title}
                </p>
                <Icon className="size-4 text-primary" />
              </div>
              <p className="mt-3 font-display text-2xl font-bold text-foreground">—</p>
              <p className="mt-1 text-xs text-muted-foreground">{card.detail}</p>
            </div>
          )
        })}
      </section>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'ประวัติชุดสำรองข้อมูล' : 'Backup archive history'}
          description={
            isThai
              ? 'รอ snapshot จริงและ endpoint สำหรับดาวน์โหลดหรือกู้คืน'
              : 'Awaiting live snapshots plus download and restore actions.'
          }
          action={<FileArchive className="size-5 text-primary" />}
        />

        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{isThai ? 'ชื่อไฟล์' : 'Archive name'}</th>
                <th className="px-4 py-3">{isThai ? 'เวลา' : 'Timestamp'}</th>
                <th className="px-4 py-3">{isThai ? 'ประเภท' : 'Type'}</th>
                <th className="px-4 py-3">{isThai ? 'ขนาด' : 'Size'}</th>
                <th className="px-4 py-3">{isThai ? 'จำนวนระเบียน' : 'Records'}</th>
                <th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th>
                <th className="px-4 py-3 text-right">{isThai ? 'การกระทำ' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7} className="p-0">
                  <AdminEmptyModule
                    compact
                    title={isThai ? 'ยังไม่มีชุดสำรองข้อมูล' : 'No backup archives'}
                    description={
                      isThai
                        ? 'ระบบยังไม่มี endpoint สำหรับสร้าง แสดง ดาวน์โหลด หรือกู้คืน snapshot'
                        : 'The backend does not yet expose snapshot creation, listing, download, or restore.'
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
