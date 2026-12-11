'use client'

import { DashboardNotAvailable } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { StudentModuleHeader } from './student-module-primitives'

export function StudentMatchingModule() {
  const { language } = useLanguage(); const isThai=language==='th'
  return <div id="student-matching-module" className="space-y-6"><StudentModuleHeader title={isThai?'สถานะการจับคู่ตำแหน่งฝึกงาน':'Co-op Position Matching Status'} description={isThai?'สถานะการจับคู่จะแสดงเมื่อมีข้อมูล':'Matching status will appear when available.'}/><DashboardNotAvailable title={isThai?'ยังไม่มีข้อมูลสถานะการจับคู่':'No matching status is available.'} description={isThai?'ยังไม่มีข้อมูลสถานะการจับคู่ จึงไม่แสดงขั้นตอนหรือสถานะที่เดาได้':'No matching records are available, so no stage or status is inferred.'}/></div>
}
