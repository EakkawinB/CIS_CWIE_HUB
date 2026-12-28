'use client'

import { Calendar } from 'lucide-react'
import { DashboardNotAvailable } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { StudentModuleHeader } from './student-module-primitives'

export function StudentExaminationModule(){const {language}=useLanguage();const isThai=language==='th';return <div id="student-examination-module" className="space-y-6"><StudentModuleHeader title={isThai?'การสอบปากเปล่าและการประเมินผล':'Oral Defense & Examination'} description={isThai?'ข้อมูลการสอบจะแสดงเมื่อมีข้อมูล':'Examination information will appear when available.'}/><DashboardNotAvailable icon={Calendar} title={isThai?'ยังไม่มีข้อมูลการสอบ':'No examination data'} description={isThai?'ยังไม่มีตารางสอบ การรายงานตัว หรือเอกสารประกอบการสอบ':'No schedules, check-in status, or examination materials are available.'}/></div>}
