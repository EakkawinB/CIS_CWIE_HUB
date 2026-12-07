'use client'

import { Calendar } from 'lucide-react'
import { useLanguage } from '@/lib/language-context'
import { StudentModuleHeader, StudentPanel, StudentPanelTitle } from './student-module-primitives'

export function StudentExaminationModule(){const {language}=useLanguage();const isThai=language==='th';return <div id="student-examination-module" className="space-y-6"><StudentModuleHeader title={isThai?'การสอบปากเปล่าและการประเมินผล':'Oral Defense & Examination'} description={isThai?'ข้อมูลการสอบจะแสดงเมื่อมีข้อมูล':'Examination information will appear when available.'}/><StudentPanel><StudentPanelTitle title={isThai?'ข้อมูลที่มี':'Information'}/><div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-6"><span className="grid size-11 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15"><Calendar className="size-5"/></span><p className="mt-4 font-display text-lg font-bold text-foreground">{isThai?'ยังไม่มีข้อมูลการสอบ':'No examination data'}</p><p className="mt-2 text-sm leading-6 text-muted-foreground">{isThai?'ยังไม่มีตารางสอบ การรายงานตัว หรือเอกสารประกอบการสอบ':'No schedules, check-in status, or examination materials are available.'}</p></div></StudentPanel></div>}
