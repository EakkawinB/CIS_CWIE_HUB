'use client'

import { BookOpen, Plus, Save } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  StudentDisabledButton,
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentDiariesModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="student-diaries-module" className="space-y-6">
      <StudentModuleHeader
        title={
          isThai
            ? 'บันทึกประจำสัปดาห์'
            : 'Weekly Progress Diaries'
        }
        description={
          isThai
            ? 'โครงสร้างบันทึกงาน ความสำเร็จ อุปสรรค และชั่วโมงประจำสัปดาห์'
            : 'Reference structure for weekly work, achievements, obstacles, and hours.'
        }
        action={
          <StudentDisabledButton
            title={isThai ? 'ยังไม่มี endpoint บันทึกประจำสัปดาห์' : 'No student weekly-diary endpoint'}
          >
            <Plus className="size-4" />
            {isThai ? 'เขียนบันทึกใหม่' : 'Add diary'}
          </StudentDisabledButton>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'แบบฟอร์มบันทึกประจำสัปดาห์' : 'Weekly diary form'}
            description={
              isThai
                ? 'โครงสร้างฟอร์มพร้อมช่องข้อมูล แต่ปุ่มบันทึกยังไม่เปิดจนกว่าจะมี endpoint'
                : 'The field layout is present; saving stays disabled until a live endpoint exists.'
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-foreground">
              {isThai ? 'ชั่วโมงทำงาน' : 'Hours worked'}
              <input
                type="number"
                disabled
                placeholder="—"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
              />
            </label>
            <label className="text-sm font-semibold text-foreground">
              {isThai ? 'สัปดาห์เป้าหมาย' : 'Target week'}
              <input
                type="text"
                disabled
                placeholder="—"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
              />
            </label>
          </div>
          <label className="mt-4 block text-sm font-semibold text-foreground">
            {isThai ? 'รายละเอียดงานที่ทำ' : 'Work completed'}
            <textarea
              disabled
              rows={4}
              placeholder={isThai ? 'รอข้อมูลจากระบบ' : 'Awaiting system data'}
              className="mt-2 w-full resize-none rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground outline-none"
            />
          </label>
          <button
            type="button"
            disabled
            className="mt-4 inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-lg bg-muted px-3 text-xs font-semibold text-muted-foreground opacity-70"
          >
            <Save className="size-4" />
            {isThai ? 'ส่งให้อาจารย์ที่ปรึกษา' : 'Submit to advisor'}
          </button>
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'ประวัติที่ส่งแล้ว' : 'Submitted diary history'}
            action={<BookOpen className="size-5 text-primary" />}
          />
          <StudentEmptyModule
            title={isThai ? 'ยังไม่มีบันทึกประจำสัปดาห์' : 'No weekly diary records'}
            description={
              isThai
                ? 'backend ยังไม่มี endpoint สำหรับส่ง อ่าน หรือตรวจทานบันทึกของนักศึกษา'
                : 'The backend does not yet expose student diary submission, listing, or review.'
            }
          />
        </StudentPanel>
      </div>
    </div>
  )
}
