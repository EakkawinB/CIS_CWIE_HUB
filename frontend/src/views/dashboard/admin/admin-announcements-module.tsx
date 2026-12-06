'use client'

import { Filter, Megaphone, Plus, Send } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminEmptyModule,
  AdminModuleHeader,
  AdminPanel,
  AdminUnavailableButton,
} from './admin-module-primitives'

export function AdminAnnouncementsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="admin-announcements-module" className="space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'ประกาศระบบและการแจ้งเตือนแบบกลุ่ม'
            : 'System Broadcasts & Announcements'
        }
        description={
          isThai
            ? 'โครงสร้างการเลือกกลุ่มเป้าหมาย ความสำคัญ และการเผยแพร่ตามต้นแบบ'
            : 'Reference structure for target roles, priority, and broadcast publishing.'
        }
        action={
          <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint ประกาศ' : 'No announcement endpoint'}>
            <Plus className="size-4" />
            {isThai ? 'สร้างประกาศ' : 'Create notice'}
          </AdminUnavailableButton>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Filter className="size-4" />
          {isThai ? 'กลุ่มเป้าหมาย:' : 'Target audience:'}
        </span>
        {['All', 'Student', 'Advisor', 'Mentor', 'Staff'].map((role) => (
          <span
            key={role}
            className="cursor-not-allowed rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-muted-foreground opacity-70"
          >
            {role === 'All' ? (isThai ? 'ทั้งหมด' : 'All') : role}
          </span>
        ))}
      </div>

      <AdminPanel>
        <div className="mb-5 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
            <Megaphone className="size-5" />
          </span>
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {isThai ? 'ประกาศที่เผยแพร่' : 'Published broadcasts'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {isThai
                ? 'รอ endpoint ประกาศและผู้รับข่าวสารของระบบ'
                : 'Awaiting the broadcast and audience-delivery endpoints.'}
            </p>
          </div>
        </div>

        <AdminEmptyModule
          title={isThai ? 'ยังไม่มีประกาศจากฐานข้อมูล' : 'No database-backed broadcasts'}
          description={
            isThai
              ? 'ระบบยังไม่มี endpoint สำหรับสร้าง เผยแพร่ หรือดึงประกาศ จึงไม่มีรายการจำลอง'
              : 'The system has no endpoint for creating, publishing, or loading broadcasts, so no mock notices are shown.'
          }
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <Send className="size-3.5" />
            {isThai
              ? 'ปุ่มสร้างและเผยแพร่จะเปิดใช้เมื่อมี endpoint รองรับ'
              : 'Create and publish actions unlock with a live endpoint.'}
          </span>
          <span className="font-bold text-primary">Phase 2</span>
        </div>
      </AdminPanel>
    </div>
  )
}
