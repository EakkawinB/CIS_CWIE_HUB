'use client'

import { BookOpen } from 'lucide-react'
import { useLanguage } from '@/lib/language-context'
import { StudentModuleHeader, StudentPanel, StudentPanelTitle } from './student-module-primitives'

export function StudentDiariesModule(){const {language}=useLanguage();const isThai=language==='th';return <div id="student-diaries-module" className="space-y-6"><StudentModuleHeader title={isThai?'บันทึกประจำสัปดาห์':'Weekly Progress Diaries'} description={isThai?'แบบฟอร์มบันทึกจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้':'The diary form will appear when a verified endpoint is available.'}/><StudentPanel><StudentPanelTitle title={isThai?'ความพร้อมของข้อมูล':'Data availability'}/><div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-6"><span className="grid size-11 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15"><BookOpen className="size-5"/></span><p className="mt-4 font-display text-lg font-bold text-foreground">{isThai?'ยังไม่มีบันทึกประจำสัปดาห์':'No weekly diary records'}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{isThai?'backend ยังไม่มี endpoint สำหรับส่ง อ่าน หรือตรวจทานบันทึกของนักศึกษา จึงไม่แสดงฟอร์มจำลอง':'The backend does not yet expose student diary submission, listing, or review, so no placeholder form is shown.'}</p></div></StudentPanel></div>}
