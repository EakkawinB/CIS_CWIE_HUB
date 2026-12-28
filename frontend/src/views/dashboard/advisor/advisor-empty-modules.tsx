'use client'

import { Award, Calendar, FileText } from 'lucide-react'

import { DashboardNotAvailable } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import type { AdvisorStudentDto } from '@/src/services/api'

import { AdvisorModuleHeader } from './advisor-module-primitives'

export function AdvisorDocumentsModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="advisor-documents-module" className="space-y-6">
      <AdvisorModuleHeader title={isThai ? 'เอกสารของนักศึกษาที่ดูแล' : 'Documents of Supervised Students'} description={isThai ? 'เอกสารของนักศึกษาที่อยู่ในความดูแลจะแสดงเมื่อมีข้อมูล' : 'Documents for assigned students will appear when available.'} />
      <DashboardNotAvailable icon={FileText} title={isThai ? 'ยังไม่มีข้อมูลเอกสารของอาจารย์' : 'No advisor document records'} description={isThai ? `ยังไม่มีเอกสารของนักศึกษา ${students.length} คนที่อยู่ในความดูแล` : `No documents are available for the ${students.length} supervised students.`} />
    </div>
  )
}

export function AdvisorCoopVisitModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-coop-visit-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'การนิเทศงานสหกิจศึกษา' : 'Co-op Supervision Visits'} description={isThai ? 'รอบนิเทศและตารางจะแสดงเมื่อมีข้อมูลให้แสดงผล' : 'Visit rounds and schedules will appear when available.'} /><DashboardNotAvailable icon={Calendar} title={isThai ? 'ยังไม่มีตารางนิเทศ' : 'No visit schedule'} description={isThai ? `ยังไม่มีตารางนิเทศสำหรับนักศึกษาที่อยู่ในความดูแล ${students.length} คน` : `No visit schedule is available for ${students.length} supervised students.`} /></div>
}

export function AdvisorExaminationModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-examination-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'การสอบและการประเมินผล' : 'Examination & Evaluation'} description={isThai ? 'ตารางสอบ คณะกรรมการ และคะแนนจะแสดงเมื่อมีข้อมูล' : 'Schedules, committees, and scores will appear when available.'} /><DashboardNotAvailable icon={Award} title={isThai ? 'ยังไม่มีข้อมูลการสอบ' : 'No examination data'} description={isThai ? `ยังไม่มีข้อมูลการสอบสำหรับนักศึกษาที่อยู่ในความดูแล เอกสาร หรือการบันทึกคะแนนของอาจารย์ที่ปรึกษา ${students.length} คน` : `No examination information is available for ${students.length} supervised students.`} /></div>
}
