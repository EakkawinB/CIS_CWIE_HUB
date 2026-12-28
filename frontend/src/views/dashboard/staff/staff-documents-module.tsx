'use client'

import { useMemo, useState } from 'react'
import { Download, FileText, Search } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import { refusalText } from '../application-status'
import { openFile, useLoaded, useUploadLimit } from '../document-tools'
import {
  documentsApi,
  getStudentResumeDownloadForStaff,
  getStudentResumeForStaff,
  type DocumentTypeDto,
  type ResumeResponseDto,
  type StaffDocumentDto,
} from '@/src/services/api'

import {
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import { StaffDocumentReview } from './staff-document-review'
import { StaffDocumentTypes, type DocumentTypeForm, type SaveRefusal } from './staff-document-types'
import type { StaffWorkspaceData } from './staff-types'

const formatDocumentStatus = createEnumFormatter('documentStatus')
const formatDocumentType = createEnumFormatter('documentType')

/** The files waiting for Department staff and the types they ask for (module 5). */
function DocumentDesk() {
  const { language } = useLanguage()
  const failedText = language === 'th' ? 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่' : 'That did not work. Please try again'
  const [view, setView] = useState<StaffDocumentDto['status']>('submitted')
  const review = useLoaded(() => documentsApi.review(view), view)
  const types = useLoaded(documentsApi.types)
  const maxMb = useUploadLimit()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const why = (failure: unknown) => refusalText(failure, language, failedText)

  const approve = async (row: StaffDocumentDto) => {
    setBusy(true)
    setProblem(null)
    try {
      await documentsApi.approve(row.document_id, row.uploaded_at)
      dashboardToast(language === 'th' ? 'อนุมัติเอกสารแล้ว' : 'Document approved')
    } catch (failure) {
      setProblem(why(failure))
    }
    // Also after a refusal: it usually means the list on screen is old.
    review.reload()
    setBusy(false)
  }

  const sendBack = async (row: StaffDocumentDto, reason: string) => {
    setProblem(null)
    try {
      await documentsApi.sendBack(row.document_id, row.uploaded_at, reason)
    } catch (failure) {
      review.reload()
      return why(failure)
    }
    dashboardToast(language === 'th' ? 'ส่งกลับให้นักศึกษาแก้แล้ว' : 'Sent back to the student')
    review.reload()
    return null
  }

  const save = async (current: DocumentTypeDto | null, form: DocumentTypeForm): Promise<SaveRefusal | null> => {
    let saved: DocumentTypeDto | undefined
    try {
      const fields = { name: form.name.trim(), description: form.description.trim(), is_required: form.is_required }
      saved = current
        ? await documentsApi.updateType(current.document_type_id, { ...fields, is_active: form.is_active })
        : await documentsApi.createType({ ...fields, kind: form.kind })
      if (form.file) await documentsApi.setTemplate(saved.document_type_id, form.file)
      else if (form.removeTemplate) await documentsApi.removeTemplate(saved.document_type_id)
    } catch (failure) {
      if (saved) types.reload()
      return { error: why(failure), saved }
    }
    dashboardToast(language === 'th' ? 'บันทึกชนิดเอกสารแล้ว' : 'Document type saved')
    types.reload()
    return null
  }

  return (
    <>
      <StaffDocumentReview
        rows={review.data}
        view={view}
        busy={busy}
        failed={review.failed}
        problem={problem}
        onRetry={review.reload}
        onView={(next) => {
          setProblem(null)
          setView(next)
        }}
        onOpen={(row) => {
          setProblem(null)
          openFile(documentsApi.reviewFile(row.document_id)).catch((failure) => setProblem(why(failure)))
        }}
        onApprove={(row) => void approve(row)}
        onSendBack={sendBack}
      />
      <StaffDocumentTypes types={types.data} failed={types.failed} maxMb={maxMb} onRetry={types.reload} onSave={save} />
    </>
  )
}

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
        description={isThai ? 'ตรวจเอกสารที่นักศึกษาส่ง และกำหนดเอกสารที่ต้องใช้' : 'Check what students hand in and set what they need.'}
      />

      <DocumentDesk />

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
