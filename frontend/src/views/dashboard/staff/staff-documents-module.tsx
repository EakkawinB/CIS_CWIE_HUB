'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BookOpen,
  Briefcase,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  Search,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import {
  getStudentResumeDownloadForStaff,
  getStudentResumeForStaff,
  type ResumeResponseDto,
} from '@/src/services/api'

import {
  StaffEmptyModule,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import type { StaffWorkspaceData } from './staff-types'

type DocumentSubTab = 'students' | 'advisors' | 'mentors'

export function StaffDocumentsModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [subTab, setSubTab] = useState<DocumentSubTab>('students')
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

  useEffect(() => {
    if (!selectedCode && studentCodes.length > 0) setSelectedCode(studentCodes[0])
  }, [selectedCode, studentCodes])

  const loadResume = async (code: string) => {
    if (!code) return
    setLoading(true)
    setError(null)
    setResume(null)
    try {
      setResume(await getStudentResumeForStaff(code))
    } catch {
      setError(
        isThai
          ? 'ไม่พบ Resume หรือไม่สามารถอ่านข้อมูลของรหัสนักศึกษานี้ได้'
          : 'No resume was found for this student code, or the record could not be read.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (subTab === 'students' && selectedCode) void loadResume(selectedCode)
    // The selected student code is the only input that should trigger a read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCode, subTab])

  const handleDownload = async () => {
    if (!selectedCode) return
    setError(null)
    try {
      const response = await getStudentResumeDownloadForStaff(selectedCode)
      window.open(response.download_url, '_blank', 'noopener,noreferrer')
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถเปิดไฟล์ Resume ได้'
          : 'The resume download could not be opened.'
      )
    }
  }

  const tabs = [
    {
      id: 'students' as DocumentSubTab,
      label: isThai ? 'เอกสารนักศึกษา' : 'Student documents',
      icon: FileText,
    },
    {
      id: 'advisors' as DocumentSubTab,
      label: isThai ? 'บันทึกอาจารย์' : 'Advisor diaries',
      icon: GraduationCap,
    },
    {
      id: 'mentors' as DocumentSubTab,
      label: isThai ? 'ใบลงเวลาพี่เลี้ยง' : 'Mentor timesheets',
      icon: Briefcase,
    },
  ]

  return (
    <div id="staff-documents-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'เอกสารและการตรวจสอบ' : 'Documents & Audit'}
        description={
          isThai
            ? 'เปิด Resume ของนักศึกษาแบบ GET เท่านั้น; ไดอารี่และใบลงเวลายังรอ endpoint ของเจ้าหน้าที่'
            : 'Open student resumes with GET-only access; adviser diaries and mentor timesheets remain Phase 2.'
        }
      />

      <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-4">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                subTab === tab.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="size-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {subTab === 'students' ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(20rem,0.65fr)]">
          <StaffPanel>
            <StaffPanelTitle
              title={isThai ? 'ค้นหา Resume ตามรหัสนักศึกษา' : 'Find a resume by student code'}
              description={
                isThai
                  ? 'ใช้ GET /documents/resume/students/{student_code}; ไม่มีการแก้ไขไฟล์'
                  : 'Uses GET /documents/resume/students/{student_code}; no document mutation.'
              }
            />

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={selectedCode}
                  onChange={(event) => setSelectedCode(event.target.value.toUpperCase())}
                  placeholder="6504062663117"
                  className="h-10 w-full rounded-xl border border-border bg-muted/40 pl-9 pr-3 font-mono text-sm outline-none focus:border-primary/40"
                />
              </div>
              <button
                type="button"
                onClick={() => void loadResume(selectedCode)}
                className="h-10 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:opacity-90"
              >
                {isThai ? 'โหลด Resume' : 'Load resume'}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {studentCodes.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedCode(code)}
                  className={`rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition ${
                    selectedCode === code
                      ? 'bg-primary text-primary-foreground'
                      : 'border border-border bg-muted/40 text-muted-foreground'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <div className="mt-5">
              {loading ? (
                <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  {isThai ? 'กำลังโหลด Resume' : 'Loading resume'}
                </div>
              ) : error ? (
                <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm text-destructive">
                  {error}
                </div>
              ) : resume ? (
                <div className="rounded-xl border border-border bg-muted/30 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-foreground">
                        {resume.document_type || 'resume'}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {resume.status} ·{' '}
                        {resume.uploaded_at
                          ? new Date(resume.uploaded_at).toLocaleDateString(
                              isThai ? 'th-TH' : 'en-GB'
                            )
                          : '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownload()}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground"
                    >
                      <Download className="size-4" />
                      {isThai ? 'เปิดไฟล์' : 'Open file'}
                    </button>
                  </div>
                </div>
              ) : (
                <StaffEmptyModule
                  compact
                  title={isThai ? 'ยังไม่ได้เลือกรหัสนักศึกษา' : 'No student code selected'}
                  description={
                    isThai
                      ? 'เลือกรหัสนักศึกษาเพื่ออ่าน Resume จากฐานข้อมูลจริง'
                      : 'Choose a student code to read a live resume record.'
                  }
                />
              )}
            </div>
          </StaffPanel>

          <StaffPanel>
            <StaffPanelTitle
              title={isThai ? 'ขอบเขตการเข้าถึง' : 'Access scope'}
              action={<FileText className="size-5 text-primary" />}
            />
            <div className="space-y-3 text-sm leading-6 text-muted-foreground">
              <p>
                {isThai
                  ? 'เจ้าหน้าที่ดู Resume ได้ แต่ไม่สามารถแก้เนื้อหาหรืออัปโหลดแทนนักศึกษาได้'
                  : 'Staff can review resumes but cannot edit contents or upload on behalf of students.'}
              </p>
              <div className="rounded-xl bg-muted/40 px-3 py-2 font-mono text-xs text-foreground">
                GET /documents/resume/students/{selectedCode || '{student_code}'}
              </div>
            </div>
          </StaffPanel>
        </div>
      ) : subTab === 'advisors' ? (
        <StaffEmptyModule
          title={isThai ? 'ยังไม่มี audit ของบันทึกประจำสัปดาห์' : 'Adviser diary audit is unavailable'}
          description={
            isThai
              ? 'backend ยังไม่มี endpoint สำหรับเจ้าหน้าที่อ่านบันทึกหรือความคิดเห็นของอาจารย์ที่ปรึกษา'
              : 'The backend does not expose staff-scoped adviser diary or comment records.'
          }
        />
      ) : (
        <StaffEmptyModule
          title={isThai ? 'ยังไม่มี audit ของใบลงเวลา' : 'Mentor timesheet audit is unavailable'}
          description={
            isThai
              ? 'backend ยังไม่มี endpoint สำหรับติดตามใบลงเวลาและการลงนามของพี่เลี้ยง'
              : 'The backend does not expose mentor timesheet or signature audit records.'
          }
        />
      )}
    </div>
  )
}
