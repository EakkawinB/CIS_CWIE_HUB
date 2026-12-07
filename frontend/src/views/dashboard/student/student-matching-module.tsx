'use client'

import { useLanguage } from '@/lib/language-context'
import { StudentModuleHeader, StudentPanel, StudentPanelTitle } from './student-module-primitives'

export function StudentMatchingModule() {
  const { language } = useLanguage(); const isThai=language==='th'
  return <div id="student-matching-module" className="space-y-6"><StudentModuleHeader title={isThai?'สถานะการจับคู่ตำแหน่งฝึกงาน':'Co-op Position Matching Status'} description={isThai?'สถานะการจับคู่จะแสดงเมื่อมีข้อมูลจาก API ที่ตรวจสอบได้':'Matching status will appear when verifiable API data is available.'}/><StudentPanel><StudentPanelTitle title={isThai?'ความพร้อมของข้อมูล':'Data availability'}/><div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-6"><p className="font-display text-lg font-bold text-foreground">{isThai?'ยังไม่มีข้อมูลการจับคู่จาก API':'No matching status from the API'}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{isThai?'เส้นทาง matching ยังไม่ให้ข้อมูลที่ตรวจสอบได้ จึงไม่แสดงขั้นตอนหรือสถานะที่เดาได้':'The matching route does not return verifiable records, so no stage or status is inferred.'}</p></div></StudentPanel></div>
}
