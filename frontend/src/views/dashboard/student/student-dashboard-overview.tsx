'use client'

import { ArrowRight, BriefcaseBusiness, CheckCircle2, FileCheck2, FileText, GraduationCap, UserRound } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardPanel,
  DashboardPanelTitle,
  DashboardList,
  DashboardModuleHeader,
  DashboardStats,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import type { DocumentResponseDto, ResumeResponseDto, StudentAdvisorDto, StudentProfileResponseDto } from '@/src/services/api'
import type { CompanyBrowse } from '@/src/types/company'

import type { StudentTab } from './student-types'

const formatDocumentStatus = createEnumFormatter('documentStatus')
const formatDocumentType = createEnumFormatter('documentType')

export function StudentDashboardOverview({ profile, documents, resume, advisor, companies, onNavigate }: { profile: StudentProfileResponseDto; documents: DocumentResponseDto[]; resume: ResumeResponseDto | null; advisor: StudentAdvisorDto; companies: CompanyBrowse[]; onNavigate: (tab: StudentTab) => void }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  const displayName = `${profile.first_name || ''} ${profile.last_name || ''}`.trim()
  const profileFields = [profile.email,profile.first_name,profile.last_name,profile.phone,profile.major,profile.year,profile.gpax]
  const profileCompletion = Math.round((profileFields.filter((value)=>value!==null&&value!==undefined&&value!=='').length/profileFields.length)*100)
  const openPositions = companies.flatMap((company)=>company.positions.map((position)=>({...position,companyName:company.company_name})))
  const readiness=[{icon:UserRound,title:isThai?'ข้อมูลนักศึกษา':'Student profile',value:`${profileCompletion}%`,detail:isThai?'จากข้อมูลโปรไฟล์ที่กรอกไว้':'Based on your completed profile details',complete:profileCompletion===100},{icon:FileCheck2,title:'Resume',value:resume?formatDocumentStatus(resume.status,language):(isThai?'ยังไม่มี':'Not uploaded'),detail:resume?.uploaded_at?(isThai?'บันทึกล่าสุด':'Last updated'):(isThai?'ยังไม่พบ Resume':'No resume found'),complete:Boolean(resume)},{icon:GraduationCap,title:isThai?'อาจารย์ที่ปรึกษา':'Advisor',value:advisor.advisor_name||(isThai?'ยังไม่มีข้อมูล':'Not assigned'),detail:isThai?'อาจารย์ที่ปรึกษาของคุณ':'Your assigned advisor',complete:Boolean(advisor.advisor_name)}]
  const meta = [
    profile.student_id || (isThai ? 'ไม่มีรหัสนักศึกษา' : 'No student ID'),
    profile.major || (isThai ? 'ไม่ระบุสาขา' : 'Major not specified'),
    profile.gpax !== null ? `GPAX ${profile.gpax}` : null,
  ].filter(Boolean)
  const readinessTargets: (StudentTab | null)[] = ['profile', 'documents', null]

  return (
    <div id="student-dashboard-overview" className="space-y-6">
      <DashboardModuleHeader
        title={displayName || (isThai ? 'สวัสดี' : 'Welcome')}
        description={meta.join(' · ')}
      />

      <DashboardStats
        items={[
          { label: isThai ? 'ความครบถ้วนโปรไฟล์' : 'Profile completion', value: `${profileCompletion}%` },
          { label: isThai ? 'เอกสาร' : 'Documents', value: documents.length, onClick: () => onNavigate('documents') },
          { label: isThai ? 'ตำแหน่งที่เปิด' : 'Open positions', value: openPositions.length, onClick: () => onNavigate('companies') },
        ]}
      />

      <DashboardPanel>
        <DashboardPanelTitle
          title={isThai ? 'ความพร้อมก่อนเริ่มหลักสูตร' : 'CWIE readiness'}
          description={isThai ? 'สถานะจากข้อมูลนักศึกษา เอกสาร และที่ปรึกษาเท่านั้น' : 'Only student, document, and advisor records are included.'}
        />
        <DashboardList
          items={readiness.map((item, index) => {
            const target = readinessTargets[index]
            return {
              title: item.title,
              detail: item.detail,
              value: item.value,
              icon: item.complete ? CheckCircle2 : item.icon,
              iconClassName: item.complete ? 'text-success' : undefined,
              onClick: target ? () => onNavigate(target) : undefined,
            }
          })}
        />
      </DashboardPanel>

      <div className="grid gap-5 lg:grid-cols-2">
        <DashboardPanel>
          <DashboardPanelTitle
            title={isThai ? 'สถานะเอกสาร' : 'Document status'}
            action={<DashboardButton variant="ghost" size="sm" onClick={() => onNavigate('documents')}>{isThai ? 'ดูทั้งหมด' : 'View all'}<ArrowRight className="size-4" /></DashboardButton>}
          />
          {documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">{isThai ? 'ยังไม่มีเอกสารในบัญชีของคุณ' : 'No documents are available for your account.'}</p>
          ) : (
            <DashboardList
              items={documents.slice(0, 4).map((document) => ({
                title: document.document_type ? formatDocumentType(document.document_type, language) : isThai ? 'เอกสาร' : 'Document',
                icon: FileText,
                value: <DashboardBadge tone="neutral" label={formatDocumentStatus(document.status, language)} />,
              }))}
            />
          )}
        </DashboardPanel>

        <DashboardPanel>
          <DashboardPanelTitle
            title={isThai ? 'โอกาสฝึกงานที่เปิด' : 'Open opportunities'}
            action={<DashboardButton variant="ghost" size="sm" onClick={() => onNavigate('companies')}>{isThai ? 'ดูทั้งหมด' : 'View all'}<ArrowRight className="size-4" /></DashboardButton>}
          />
          {openPositions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{isThai ? 'ยังไม่มีตำแหน่งที่เปิดอยู่' : 'No open positions right now.'}</p>
          ) : (
            <DashboardList
              items={openPositions.slice(0, 4).map((position) => ({
                title: position.position_name,
                detail: position.companyName,
                icon: BriefcaseBusiness,
              }))}
            />
          )}
        </DashboardPanel>
      </div>
    </div>
  )
}
