'use client'

// One visit's report: draft, attachments, send; read only once sent (R12, R40).
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { visitsApi, type AdvisorVisit, type ReportText, type VisitFile } from '@/src/services/visits-api'

import { refusalText } from '../application-status'
import { openFile, useUploadLimit } from '../document-tools'
import { field, filled, outline } from '../staff/guide-styles'
import { FileRows, ReportTexts, VisitBadge, momentDay, visitTime } from '../visit-shared'
import { WeekPage } from '../week-shared'

const MAX_FILES = 5 // R40; the server enforces it too

const TEXT = {
  th: {
    title: (round: number) => `รายงานนิเทศ รอบ ${round}`,
    findings: 'สิ่งที่พบ',
    mentorTalk: 'สรุปการพูดคุยกับพี่เลี้ยง (ไม่บังคับ)',
    progress: 'ความก้าวหน้าของนักศึกษา',
    files: 'ไฟล์แนบ',
    fileRule: (limit: number) => `ไฟล์แนบ (สูงสุด ${MAX_FILES} ไฟล์ · PDF/JPG/PNG ≤ ${limit} MB)`,
    attach: 'แนบไฟล์',
    early: 'ส่งได้หลังถึงเวลานัด',
    draft: 'บันทึกร่าง',
    send: 'ส่งรายงาน',
    sendTitle: (round: number) => `ส่งรายงานรอบที่ ${round}`,
    sendBody: 'ส่งแล้วแก้ไม่ได้ และรอบนี้จะนับว่าเสร็จ',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    incomplete: 'กรอกสิ่งที่พบและความก้าวหน้าของนักศึกษาก่อนส่ง',
    drafted: 'บันทึกร่างแล้ว',
    sent: 'ส่งรายงานแล้ว',
    sentOn: (day: string) => `ส่งแล้ว ${day}`,
    askStaff: 'ต้องการแก้ ติดต่อเจ้าหน้าที่ภาควิชา',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: (round: number) => `Visit report, round ${round}`,
    findings: 'Findings',
    mentorTalk: 'Talk with the mentor (optional)',
    progress: "Student's progress",
    files: 'Attachments',
    fileRule: (limit: number) => `Attachments (up to ${MAX_FILES} files · PDF/JPG/PNG ≤ ${limit} MB)`,
    attach: 'Attach a file',
    early: 'It can be sent after the appointment time',
    draft: 'Save draft',
    send: 'Send report',
    sendTitle: (round: number) => `Send the round ${round} report`,
    sendBody: 'It cannot be edited after sending, and the round counts as done',
    cancel: 'Cancel',
    close: 'Close',
    incomplete: "Fill in the findings and the student's progress before sending",
    drafted: 'Draft saved',
    sent: 'Report sent',
    sentOn: (day: string) => `Sent ${day}`,
    askStaff: 'To correct it, contact department staff',
    failed: 'That did not work. Please try again',
  },
}

export function AdvisorVisitReport({
  studentName,
  visit: opened,
  crumb,
}: {
  studentName: string
  visit: AdvisorVisit
  crumb: ReactNode
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  // Held here: reloading the list must not wipe what is being typed.
  const [visit, setVisit] = useState(opened)
  const [files, setFiles] = useState<VisitFile[]>(opened.files)
  const [text, setText] = useState<ReportText>({
    findings: opened.findings ?? '',
    mentor_notes: opened.mentor_notes ?? '',
    student_progress: opened.student_progress ?? '',
  })
  const [problem, setProblem] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const input = useRef<HTMLInputElement>(null)
  const limit = useUploadLimit() || 10
  const past = Date.parse(visit.visit_at) <= now

  // The form stays open through the visit, so sending unlocks when the appointment time arrives.
  useEffect(() => {
    const wait = Date.parse(visit.visit_at) - Date.now()
    if (wait <= 0) return
    const timer = setTimeout(() => setNow(Date.now()), Math.min(wait + 500, 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [visit.visit_at])

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setProblem(null)
    try {
      await action()
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    setBusy(false)
  }

  const draft = () =>
    run(async () => {
      setVisit(await visitsApi.saveReport(visit.visit_id, text))
      dashboardToast(t.drafted)
    })

  const ask = () => {
    if (!text.findings.trim() || !text.student_progress.trim()) return setProblem(t.incomplete)
    setProblem(null)
    setConfirming(true)
  }

  const send = () => {
    setConfirming(false)
    void run(async () => {
      setVisit(await visitsApi.sendReport(visit.visit_id, text))
      dashboardToast(t.sent)
    })
  }

  const attach = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      const added = await visitsApi.attach(visit.visit_id, file)
      setFiles((current) => [...current, added])
    })
  }

  const remove = (fileId: string) =>
    void run(async () => {
      await visitsApi.removeFile(visit.visit_id, fileId)
      setFiles((current) => current.filter((item) => item.file_id !== fileId))
    })

  const open = (fileId: string) =>
    void openFile(visitsApi.advisorFile(fileId)).catch((failure) =>
      setProblem(refusalText(failure, language, t.failed))
    )

  const box = (label: string, key: keyof ReportText, rows: number) => (
    <label className="mt-3 block font-medium">
      {label}
      <textarea
        rows={rows}
        maxLength={5000}
        value={text[key]}
        onChange={(event) => {
          setText({ ...text, [key]: event.target.value })
          setProblem(null)
        }}
        className={field}
      />
    </label>
  )

  const alert = problem ? (
    <p role="alert" className="mt-2 text-[13px] text-destructive">
      {problem}
    </p>
  ) : null

  return (
    <WeekPage id="advisor-visit-report" crumb={crumb} title={t.title(visit.round_no)}>
      <div className="text-sm">
        {visit.status === 'completed' ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <span>
                {[t.sentOn(momentDay(visit.submitted_at!, language)), visit.author_name].filter(Boolean).join(' · ')}
              </span>
              <VisitBadge visit={visit} now={now} language={language} />
            </div>
            <ReportTexts visit={visit} language={language} />
            <div className="mt-3">
              <FileRows files={files} language={language} onOpen={open} />
            </div>
            <p className="mt-2 text-[13px] text-muted-foreground">{t.askStaff}</p>
            {alert}
          </>
        ) : (
          <>
            <p className="text-[13px] text-muted-foreground">
              {studentName} · {visitTime(visit.visit_at, language)}
            </p>
            {box(t.findings, 'findings', 4)}
            {box(t.mentorTalk, 'mentor_notes', 3)}
            {box(t.progress, 'student_progress', 3)}
            <p className="mt-3 mb-1 font-semibold">{t.fileRule(limit)}</p>
            <FileRows files={files} language={language} onOpen={open} onRemove={remove} busy={busy} />
            <div className="mt-2 flex justify-end">
              <input
                ref={input}
                type="file"
                hidden
                aria-label={t.files}
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(event) => {
                  attach(event.target.files?.[0])
                  // The same file may be picked again after a failure.
                  event.target.value = ''
                }}
              />
              <button type="button" disabled={busy || files.length >= MAX_FILES} onClick={() => input.current?.click()} className={outline}>
                {t.attach}
              </button>
            </div>
            {past ? null : <p className="mt-2 text-[13px] text-muted-foreground">{t.early}</p>}
            {alert}
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => void draft()} className={outline}>
                {t.draft}
              </button>
              <button type="button" disabled={busy || !past} onClick={ask} className={filled}>
                {t.send}
              </button>
            </div>
          </>
        )}
      </div>
      <DashboardDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t.sendTitle(visit.round_no)}
        description={t.sendBody}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setConfirming(false)} className={outline}>
              {t.cancel}
            </button>
            <button type="button" onClick={send} className={filled}>
              {t.send}
            </button>
          </>
        }
      >
        {null}
      </DashboardDialog>
    </WeekPage>
  )
}
