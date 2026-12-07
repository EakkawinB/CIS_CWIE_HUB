'use client'

import { useLanguage } from '@/lib/language-context'
import { StudentModuleHeader, StudentPanel, StudentPanelTitle } from './student-module-primitives'

export function StudentMatchingModule() {
  const { language } = useLanguage(); const isThai=language==='th'
  return <div id="student-matching-module" className="space-y-6"><StudentModuleHeader title={isThai?'สถานะการจับคู่ตำแหน่งฝึกงาน':'Co-op Position Matching Status'} description={isThai?'สถานะการจับคู่จะแสดงเมื่อมีข้อมูล':'Matching status will appear when available.'}/><StudentPanel><StudentPanelTitle title={isThai?'ข้อมูลที่มี':'Information'}/><div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-6"><p className="font-display text-lg font-bold text-foreground">{isThai?'ยังไม่มีข้อมูลสถานะการจับคู่':'No matching status is available.'}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{isThai?'ยังไม่มีข้อมูลสถานะการจับคู่ จึงไม่แสดงขั้นตอนหรือสถานะที่เดาได้':'No matching records are available, so no stage or status is inferred.'}</p></div></StudentPanel></div>
}
