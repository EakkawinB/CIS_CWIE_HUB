'use client'

import { useMemo, useState } from 'react'
import { Download, FileText, Search } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  LoadingState,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import {
  getStudentResumeDownloadForStaff,
  getStudentResumeForStaff,
  type ResumeResponseDto,
} from '@/src/services/api'

import {
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import type { StaffWorkspaceData } from './staff-types'

const formatDocumentStatus = createEnumFormatter('documentStatus')
const formatDocumentType = createEnumFormatter('documentType')

export function StaffDocumentsModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [selectedCode, setSelectedCode] = useState('')
  const [resume, setResume] = useState<ResumeResponseDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const studentCodes = useMemo(() => {
    const codes = [
      ...(data.assignments ?? []).map((item) => item.student_code),
      ...(data.eligibleStudents ?? []).map((item) => item.student_code),
    ]
    return Array.from(new Set(codes.filter((code): code is string => Boolean(code))))
  }, [data.assignments, data.eligibleStudents])

  const loadResume = async (code: string) => {
    if (!code) return
    setLoading(true)
    setError(null)
    setResume(null)
    try {
      setResume(await getStudentResumeForStaff(code))
    } catch {
      setError(isThai ? 'ไม่พบ Resume หรือไม่สามารถอ่านข้อมูลของรหัสนักศึกษานี้ได้' : 'No resume was found for this student code, or the record could not be read.')
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = async () => {
    if (!selectedCode) return
    setError(null)
    try {
      const response = await getStudentResumeDownloadForStaff(selectedCode)
      window.open(response.download_url, '_blank', 'noopener,noreferrer')
    } catch {
      setError(isThai ? 'ไม่สามารถเปิดไฟล์ Resume ได้' : 'The resume download could not be opened.')
    }
  }

  return (
    <div id="staff-documents-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'เอกสารนักศึกษา' : 'Student Documents'}
        description={isThai ? 'เปิดดู Resume ของนักศึกษาได้ แต่แก้ไขไฟล์ไม่ได้' : 'View student resumes. Files cannot be changed here.'}
      />

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,0.65fr)]">
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'ค้นหา Resume ตามรหัสนักศึกษา' : 'Find a resume by student code'}
            description={isThai ? 'ค้นหา Resume จากรหัสนักศึกษา' : 'Search resumes by student code.'}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <DashboardInput
              label={isThai ? 'รหัสนักศึกษา' : 'Student code'}
              value={selectedCode}
              onChange={(event) => setSelectedCode(event.target.value.toUpperCase())}
              placeholder="6504062663117"
              size="lg"
              className="flex-1 font-mono"
            />
            <DashboardButton type="button" size="lg" onClick={() => void loadResume(selectedCode)}>
              <Search className="size-4" />
              {isThai ? 'โหลด Resume' : 'Load resume'}
            </DashboardButton>
          </div>

          {studentCodes.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {studentCodes.map((code) => (
                <DashboardButton key={code} type="button" variant={selectedCode === code ? 'primary' : 'outline'} size="sm" onClick={() => setSelectedCode(code)} className="font-mono">
                  {code}
                </DashboardButton>
              ))}
            </div>
          ) : null}

          <div className="mt-5">
            {loading ? (
              <LoadingState
                variant="card"
                size="md"
                tone="primary"
                label={isThai ? 'กำลังโหลด Resume' : 'Loading resume'}
                skeleton="panel"
                className="min-h-40"
              />
            ) : error ? (
              <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">{error}</div>
            ) : resume ? (
              <div className="rounded-lg bg-muted/50 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div><p className="font-semibold text-foreground">{formatDocumentType(resume.document_type || 'resume', language)}</p><p className="mt-1 text-xs text-muted-foreground">{formatDocumentStatus(resume.status, language)} · {resume.uploaded_at ? new Date(resume.uploaded_at).toLocaleDateString(isThai ? 'th-TH' : 'en-GB') : '—'}</p></div>
                  <DashboardButton type="button" size="md" onClick={() => void handleDownload()}><Download className="size-4" />{isThai ? 'เปิดไฟล์' : 'Open file'}</DashboardButton>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border bg-muted/30 p-5 text-sm text-muted-foreground">
                {isThai ? 'เลือกรหัสนักศึกษาแล้วกดโหลด Resume เพื่อดูข้อมูล' : 'Choose a student code and select Load resume to view the record.'}
              </div>
            )}
          </div>
        </StaffPanel>

        <StaffPanel className="min-w-0">
          <StaffPanelTitle title={isThai ? 'ขอบเขตการเข้าถึง' : 'Access scope'} action={<FileText className="size-5 text-primary" />} />
          <div className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>{isThai ? 'เจ้าหน้าที่ดู Resume ได้ แต่ไม่สามารถแก้เนื้อหาหรืออัปโหลดแทนนักศึกษาได้' : 'Staff can review resumes but cannot edit contents or upload on behalf of students.'}</p>
            <div className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-foreground">{selectedCode ? (isThai ? `กำลังดู Resume ของรหัส ${selectedCode}` : `Viewing resume for ${selectedCode}`) : (isThai ? 'เลือกรหัสนักศึกษาเพื่อดู Resume' : 'Select a student code to view a resume')}</div>
          </div>
        </StaffPanel>
      </div>

      <div className="rounded-lg border border-border bg-muted/50 p-5 text-sm leading-6 text-muted-foreground">
        <DashboardBadge tone="warning" label={isThai ? 'ข้อจำกัดขอบเขต' : 'Scope limitation'} />
        <p className="mt-3">
          {isThai
            ? 'ยังไม่มีบันทึกประจำสัปดาห์หรือใบลงเวลาให้เจ้าหน้าที่ตรวจสอบ'
            : 'Weekly diary and timesheet details are not available for staff review.'}
        </p>
      </div>
    </div>
  )
}
