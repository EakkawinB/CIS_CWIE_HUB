'use client'

import { Award, BookOpen, Calendar, FileText } from 'lucide-react'

import { DashboardBadge } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import type { AdvisorStudentDto } from '@/src/services/api'

import {
  AdvisorModuleHeader,
  AdvisorPanel,
  AdvisorPanelTitle,
} from './advisor-module-primitives'

function AdvisorCapabilityNotice({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof BookOpen
  title: string
  description: string
}) {
  return (
    <div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-5">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15"><Icon className="size-5" /></span>
        <div><DashboardBadge tone="warning" label="Capability notice" /><h3 className="mt-3 font-display text-lg font-bold text-foreground">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p></div>
      </div>
    </div>
  )
}

export function AdvisorDocumentsModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="advisor-documents-module" className="space-y-6">
      <AdvisorModuleHeader title={isThai ? 'เอกสารของนักศึกษาที่ดูแล' : 'Documents of Supervised Students'} description={isThai ? 'เอกสารจะแสดงเมื่อมี endpoint ที่เข้าถึงข้อมูลของนักศึกษาในความดูแลได้' : 'Documents will appear when an advisor-scoped endpoint is available.'} />
      <AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} /><AdvisorCapabilityNotice icon={FileText} title={isThai ? 'ยังไม่มีข้อมูลเอกสารของอาจารย์' : 'No advisor document records'} description={isThai ? `backend ยังไม่มี endpoint สำหรับดูเอกสารของนักศึกษา ${students.length} คนที่อยู่ในความดูแล` : `The backend does not expose documents for the ${students.length} supervised students.`} /></AdvisorPanel>
    </div>
  )
}

export function AdvisorDiaryReviewModule() {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-diary-review-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'ตรวจบันทึกประจำสัปดาห์' : 'Weekly Diary Review'} description={isThai ? 'คิวตรวจและผลตรวจจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Review queues and outcomes will appear when a verified endpoint is available.'} /><AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} /><AdvisorCapabilityNotice icon={BookOpen} title={isThai ? 'ยังไม่มีบันทึกรอตรวจ' : 'No diaries awaiting review'} description={isThai ? 'backend ยังไม่มี endpoint สำหรับอ่าน อนุมัติ หรือขอแก้ไขบันทึกประจำสัปดาห์ของนักศึกษา' : 'The backend does not expose student diary listing, approval, or revision requests.'} /></AdvisorPanel></div>
}

export function AdvisorCoopVisitModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-coop-visit-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'การนิเทศงานสหกิจศึกษา' : 'Co-op Supervision Visits'} description={isThai ? 'รอบนิเทศและตารางจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Visit rounds and schedules will appear when a verified endpoint is available.'} /><AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} /><AdvisorCapabilityNotice icon={Calendar} title={isThai ? 'ยังไม่มีตารางนิเทศ' : 'No visit schedule'} description={isThai ? `backend ยังไม่มี endpoint สำหรับบันทึกหรืออ่านการนิเทศของอาจารย์ที่ปรึกษา ${students.length} คน` : `The backend does not expose advisor-scoped visit records for ${students.length} supervised students.`} /></AdvisorPanel></div>
}

export function AdvisorExaminationModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-examination-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'การสอบและการประเมินผล' : 'Examination & Evaluation'} description={isThai ? 'ตารางสอบ คณะกรรมการ และคะแนนจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Schedules, committees, and scores will appear when a verified endpoint is available.'} /><AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} /><AdvisorCapabilityNotice icon={Award} title={isThai ? 'ยังไม่มีข้อมูลการสอบ' : 'No examination data'} description={isThai ? `backend ยังไม่มี endpoint สำหรับคณะกรรมการสอบ เอกสาร หรือการบันทึกคะแนนของอาจารย์ที่ปรึกษา ${students.length} คน` : `The backend does not expose examination boards, materials, or score records for ${students.length} supervised students.`} /></AdvisorPanel></div>
}
