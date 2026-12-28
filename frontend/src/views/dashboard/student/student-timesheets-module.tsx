'use client'

// The weekly timesheet (R4, R39): one file and the hours, confirmed by the mentor.
// Layout: the sketch Night approved over docs/ui-guide.html p-ts.
import { useRef, useState, type FormEvent } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { weeksApi, type Week, type Weeks } from '@/src/services/weeks-api'

import { refusalText } from '../application-status'
import { LoadNotice, openFile, useLoaded, useUploadLimit } from '../document-tools'
import { field, filled, outline } from '../staff/guide-styles'
import {
  WeekList,
  WeekPage,
  HoursTotal,
  currentWeek,
  dueText,
  timesheetBadge,
  weekText,
  weekTitle,
} from '../week-shared'

const TYPES = ['application/pdf', 'image/jpeg', 'image/png']

const TEXT = {
  th: {
    title: 'Timesheet',
    crumb: 'Timesheet',
    file: 'ไฟล์ timesheet',
    attach: 'แนบไฟล์ PDF, JPG หรือ PNG',
    attached: 'แนบแล้ว ยังไม่ส่ง',
    attachedUnnamed: 'แนบไฟล์แล้ว ยังไม่ส่ง',
    sent: 'ส่งไฟล์แล้ว',
    none: 'ไม่มีไฟล์',
    open: 'เปิดไฟล์',
    change: 'เปลี่ยนไฟล์',
    again: 'แนบใหม่',
    hours: 'ชั่วโมงสัปดาห์นี้',
    send: 'ส่ง',
    sending: 'กำลังส่ง…',
    done: 'ส่ง timesheet แล้ว',
    range: 'กรอกชั่วโมง 0 ถึง 168',
    badType: 'ไฟล์ต้องเป็น PDF, JPG หรือ PNG',
    tooBig: (mb: number) => `ไฟล์ใหญ่เกิน ${mb} MB`,
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
    revise: 'พี่เลี้ยงขอให้แก้',
    note: 'เหตุผลจากพี่เลี้ยง',
    result: (sent: number | null, confirmed: number | null) =>
      confirmed === null ? `ส่ง ${sent} ชม.` : `ส่ง ${sent} ชม. · ยืนยัน ${confirmed} ชม.`,
  },
  en: {
    title: 'Timesheet',
    crumb: 'Timesheet',
    file: 'Timesheet file',
    attach: 'Attach a PDF, JPG or PNG',
    attached: 'attached, not sent yet',
    attachedUnnamed: 'File attached, not sent yet',
    sent: 'File sent',
    none: 'No file',
    open: 'Open file',
    change: 'Replace file',
    again: 'Attach again',
    hours: 'Hours this week',
    send: 'Send',
    sending: 'Sending…',
    done: 'Timesheet sent',
    range: 'Enter hours from 0 to 168',
    badType: 'The file must be a PDF, JPG or PNG',
    tooBig: (mb: number) => `The file is larger than ${mb} MB`,
    failed: 'That did not work. Please try again',
    revise: 'Mentor asked for changes',
    note: 'Note from your mentor',
    result: (sent: number | null, confirmed: number | null) =>
      confirmed === null ? `Sent ${sent} h` : `Sent ${sent} h · confirmed ${confirmed} h`,
  },
}

export function StudentTimesheetsModule() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const w = weekText(language)
  const { data, failed, reload } = useLoaded(weeksApi.mine)
  const [picked, setPicked] = useState('')
  const [now] = useState(() => Date.now())

  const page = (content: React.ReactNode) => (
    <WeekPage id="student-timesheets-module" crumb={t.crumb} title={t.title}>
      {content}
    </WeekPage>
  )
  if (!data) return page(<LoadNotice failed={failed} onRetry={reload} />)
  const week = data.weeks.find((item) => item.period_id === picked) ?? currentWeek(data.weeks)
  if (!week) return page(<p className="text-sm text-muted-foreground">{w.noPlacement}</p>)

  return page(
    <>
      {data.writable ? null : <p className="mb-2 text-sm text-muted-foreground">{w.finished}</p>}
      <WeekSheet key={week.period_id} week={week} data={data} reload={reload} />
      <HoursTotal done={data.confirmed_hours} minimum={data.min_total_hours} language={language} />
      <WeekList
        weeks={data.weeks}
        selected={week.period_id}
        onSelect={setPicked}
        language={language}
        badgeOf={(item) => timesheetBadge(item, language, now)}
        details={(item) => [
          item.timesheet?.reported_hours != null && `${item.timesheet.reported_hours} ${w.hours}`,
          item.timesheet?.late && w.late,
        ]}
      />
    </>
  )
}

function WeekSheet({ week, data, reload }: { week: Week; data: Weeks; reload: () => void }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const entry = week.timesheet
  const editable =
    data.writable && week.open && (!entry || entry.status === 'draft' || entry.status === 'revision_requested')
  const asked = entry && entry.status !== 'approved' && entry.status !== 'submitted' && entry.review_note
  const [hours, setHours] = useState(entry?.reported_hours?.toString() ?? '')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const limit = useUploadLimit()

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setProblem(null)
    let done = false
    try {
      await action()
      done = true
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    // Also after a refusal: it usually means the week on screen is old.
    reload()
    setBusy(false)
    return done
  }

  const attach = async (file: File | undefined) => {
    if (input.current) input.current.value = ''
    if (!file) return
    if (!TYPES.includes(file.type)) return setProblem(t.badType)
    if (file.size > limit * 1024 * 1024) return setProblem(t.tooBig(limit))
    if (await run(() => weeksApi.attachTimesheet(week.period_id, file))) setName(file.name)
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    const value = Number(hours)
    if (!hours.trim() || !(value >= 0 && value <= 168)) return setProblem(t.range)
    if (await run(() => weeksApi.sendTimesheet(week.period_id, value))) dashboardToast(t.done)
  }

  const open = () => {
    openFile(weeksApi.myTimesheetFile(entry!.timesheet_id)).catch((failure) =>
      setProblem(refusalText(failure, language, t.failed))
    )
  }

  const box = !entry
    ? t.none
    : entry.status === 'draft'
      ? name
        ? `${name} · ${t.attached}`
        : t.attachedUnnamed
      : t.sent

  return (
    <form onSubmit={send} noValidate>
      <p className="mb-2 text-[13px] text-muted-foreground">
        {weekTitle(week, language)} · {dueText(week.due_at, language)}
      </p>
      {asked ? (
        <div className="mb-3 rounded-[14px] border border-border bg-muted p-3 text-sm">
          <p className="font-semibold">{t.revise}</p>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{entry.review_note}</p>
        </div>
      ) : null}
      <input
        ref={input}
        type="file"
        hidden
        aria-label={t.file}
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={(event) => void attach(event.target.files?.[0])}
      />
      {editable && !entry ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="block w-full rounded-[12px] border-2 border-dashed border-border p-4 text-center text-sm text-muted-foreground outline-none hover:border-primary-text hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {t.attach}
        </button>
      ) : (
        <p className="rounded-[12px] border-2 border-dashed border-border p-3 text-center text-sm text-muted-foreground [overflow-wrap:anywhere]">
          {box}
        </p>
      )}
      {entry ? (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={open} className={outline}>
            {t.open}
          </button>
          {editable ? (
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className={outline}>
              {entry.status === 'revision_requested' ? t.again : t.change}
            </button>
          ) : null}
        </div>
      ) : null}
      {editable ? (
        <>
          <label className="mt-3 block text-sm font-medium">
            {t.hours}
            <input
              inputMode="decimal"
              value={hours}
              onChange={(event) => {
                setHours(event.target.value)
                setProblem(null)
              }}
              className={field}
            />
          </label>
          <div className="mt-3 flex justify-end">
            <button type="submit" disabled={busy || entry?.status !== 'draft'} className={filled}>
              {busy ? t.sending : t.send}
            </button>
          </div>
        </>
      ) : entry && entry.status !== 'draft' ? (
        <p className="mt-3 text-sm">{t.result(entry.reported_hours, entry.approved_hours)}</p>
      ) : null}
      {!editable && entry?.status === 'approved' && entry.review_note ? (
        <p className="mt-1 text-[13px] text-muted-foreground">
          {t.note}: {entry.review_note}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {problem}
        </p>
      ) : null}
    </form>
  )
}
