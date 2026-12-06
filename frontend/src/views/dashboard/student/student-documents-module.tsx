'use client'

import { useRef, useState } from 'react'
import {
  Download,
  FileCheck2,
  FileText,
  Inbox,
  RefreshCw,
  UploadCloud,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import {
  getMyResumeDownload,
  uploadMyResume,
  type DocumentResponseDto,
  type ResumeResponseDto,
} from '@/src/services/api'

import {
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentDocumentsModule({
  documents,
  resume,
  onRefresh,
}: {
  documents: DocumentResponseDto[]
  resume: ResumeResponseDto | null
  onRefresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleUpload = async (file: File) => {
    setUploading(true)
    setMessage(null)
    setError(null)
    try {
      await uploadMyResume(file)
      setMessage(
        isThai ? 'อัปโหลด Resume สำเร็จ' : 'Resume uploaded successfully.'
      )
      await onRefresh()
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถอัปโหลด Resume ได้ กรุณาตรวจสอบว่าเป็น PDF และมีขนาดไม่เกิน 5 MB'
          : 'The resume could not be uploaded. Use a valid PDF no larger than 5 MB.'
      )
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDownload = async () => {
    setMessage(null)
    setError(null)
    try {
      const response = await getMyResumeDownload()
      window.open(response.download_url, '_blank', 'noopener,noreferrer')
    } catch {
      setError(
        isThai ? 'ไม่สามารถเปิด Resume ได้' : 'The resume could not be opened.'
      )
    }
  }

  return (
    <div id="student-documents-module" className="space-y-6">
      <StudentModuleHeader
        title={
          isThai
            ? 'เอกสารประกอบหลักสูตรสหกิจศึกษา'
            : 'Required Academic CWIE Documentation'
        }
        description={
          isThai
            ? 'ตรวจสอบเอกสารและ Resume ที่บันทึกจริงสำหรับบัญชีนี้'
            : 'Review live document and resume records for the current student.'
        }
        action={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="size-4" />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      {message ? (
        <div className="rounded-xl border border-emerald-600/15 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {message}
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]">
        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'สถานะเอกสารทั้งหมด' : 'Document status inventory'}
            description={
              isThai
                ? 'รายการจาก GET /documents/me'
                : 'Records returned by GET /documents/me.'
            }
            action={
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {documents.length} {isThai ? 'รายการ' : 'items'}
              </span>
            }
          />
          {documents.length === 0 ? (
            <StudentEmptyModule
              compact
              title={isThai ? 'ยังไม่มีเอกสาร' : 'No documents in the database'}
              description={
                isThai
                  ? 'เอกสารจะปรากฏที่นี่เมื่อมีการบันทึกจริงสำหรับนักศึกษาคนนี้'
                  : 'Documents will appear here when records are saved for this student.'
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[620px] text-left text-xs">
                <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{isThai ? 'ชื่อเอกสาร' : 'Document'}</th>
                    <th className="px-4 py-3">{isThai ? 'อัปโหลด' : 'Uploaded'}</th>
                    <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {documents.map((document) => (
                    <tr key={document.id} className="transition hover:bg-muted/25">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-semibold text-foreground">
                          <FileText className="size-4 shrink-0 text-primary" />
                          {document.document_type || (isThai ? 'เอกสาร' : 'Document')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {document.uploaded_at
                          ? new Date(document.uploaded_at).toLocaleDateString(
                              isThai ? 'th-TH' : 'en-GB'
                            )
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                          {document.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'Resume' : 'Resume'}
            description={
              isThai
                ? 'สถานะจาก GET /documents/resume/me'
                : 'Status from GET /documents/resume/me.'
            }
            action={<FileCheck2 className="size-5 text-primary" />}
          />

          {resume ? (
            <div className="rounded-2xl border border-border bg-muted/35 p-4">
              <span className="grid size-11 place-items-center rounded-xl bg-card text-emerald-600 ring-1 ring-border">
                <FileCheck2 className="size-5" />
              </span>
              <p className="mt-4 text-sm font-bold text-foreground">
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
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:opacity-90"
              >
                <Download className="size-4" />
                {isThai ? 'เปิด Resume' : 'Open resume'}
              </button>
            </div>
          ) : (
            <div>
              <div className="rounded-2xl border border-dashed border-border bg-muted/25 p-5 text-center">
                <Inbox className="mx-auto size-8 text-muted-foreground" />
                <p className="mt-3 text-sm font-semibold text-foreground">
                  {isThai ? 'ยังไม่มี Resume' : 'No resume found'}
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  {isThai
                    ? 'สามารถอัปโหลดไฟล์ PDF ได้ไม่เกิน 5 MB'
                    : 'Upload a PDF no larger than 5 MB.'}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void handleUpload(file)
                }}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <UploadCloud className="size-4" />
                {uploading
                  ? isThai
                    ? 'กำลังอัปโหลด...'
                    : 'Uploading...'
                  : isThai
                    ? 'อัปโหลด Resume'
                    : 'Upload resume'}
              </button>
            </div>
          )}
        </StudentPanel>
      </div>
    </div>
  )
}
