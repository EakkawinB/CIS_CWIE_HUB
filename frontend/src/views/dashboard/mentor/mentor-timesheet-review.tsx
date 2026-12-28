'use client'

// The mentor confirms or corrects each week's hours (R4, R12): guide p-confirm and the approved sketch.
import { useState } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { weeksApi, type TimesheetRow } from '@/src/services/weeks-api'

import { refusalText } from '../application-status'
import { LoadNotice, openFile } from '../document-tools'
import { field, filled, outline } from '../staff/guide-styles'
import { StateBadge, WeekPage, listRow, weekText, weekTitle } from '../week-shared'

const TEXT = {
  th: {
    title: 'ยืนยันชั่วโมง',
    crumb: 'Timesheet',
    waiting: 'รอยืนยัน',
    done: 'ตรวจแล้ว',
    none: 'ไม่มีใบลงเวลาที่รอยืนยัน',
    sent: (hours: number | null) => `ส่ง ${hours} ชม.`,
    open: 'เปิดไฟล์',
    hours: 'ชั่วโมงที่ยืนยัน',
    note: 'เหตุผล (บังคับเมื่อแก้ตัวเลขหรือขอให้แก้)',
    reason: 'เหตุผล',
    revise: 'ขอให้แก้',
    confirm: (hours: string) => `ยืนยัน ${hours} ชม.`,
    asked: 'ขอให้แก้',
    noteNeeded: 'กรุณาระบุเหตุผล',
    range: 'กรอกชั่วโมง 0 ถึง 168',
    saved: 'บันทึกผลตรวจแล้ว',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: 'Confirm hours',
    crumb: 'Timesheet',
    waiting: 'Waiting to confirm',
    done: 'Reviewed',
    none: 'No timesheet is waiting',
    sent: (hours: number | null) => `sent ${hours} h`,
    open: 'Open file',
    hours: 'Confirmed hours',
    note: 'Reason (required when you change the hours or ask for changes)',
    reason: 'Reason',
    revise: 'Ask for changes',
    confirm: (hours: string) => `Confirm ${hours} h`,
    asked: 'Changes asked',
    noteNeeded: 'Please give a reason',
    range: 'Enter hours from 0 to 168',
    saved: 'Review saved',
    failed: 'That did not work. Please try again',
  },
}

export function MentorTimesheetReviewModule({
  timesheets,
  loading,
  error,
  onRefresh,
}: {
  timesheets: TimesheetRow[]
  loading: boolean
  error: string | null
  onRefresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const w = weekText(language)
  const [picked, setPicked] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const page = (content: React.ReactNode) => (
    <WeekPage id="mentor-timesheets-review-module" crumb={t.crumb} title={t.title}>
      {content}
    </WeekPage>
  )
  if (error) return page(<LoadNotice failed onRetry={() => void onRefresh()} />)
  if (loading && !timesheets.length) return page(<LoadNotice failed={false} onRetry={() => void onRefresh()} />)

  const waiting = timesheets.filter((row) => row.status === 'submitted')
  const reviewed = timesheets.filter((row) => row.status !== 'submitted')
  const open = timesheets.find((row) => row.timesheet_id === picked) ?? waiting[0]

  const state = (row: TimesheetRow) =>
    row.status === 'submitted'
      ? { label: w.waitingHours, tone: 'warning' as const }
      : row.status === 'approved'
        ? { label: `${w.confirmed} ${row.approved_hours}`, tone: 'success' as const }
        : { label: t.asked, tone: 'destructive' as const }

  const list = (rows: TimesheetRow[], details: (row: TimesheetRow) => (string | false)[]) => (
    <ul>
      {rows.map((row) => (
        <li key={row.timesheet_id} className="border-t border-border">
          <button
            type="button"
            aria-current={row.timesheet_id === open?.timesheet_id ? 'true' : undefined}
            onClick={() => {
              setPicked(row.timesheet_id)
              setProblem(null)
            }}
            className={listRow}
          >
            <span className="min-w-0">
              {[row.student_name, `${w.week} ${row.week_no}`, ...details(row)].filter(Boolean).join(' · ')}
            </span>
            <StateBadge {...state(row)} />
          </button>
        </li>
      ))}
    </ul>
  )

  return page(
    <>
      <p className="mb-1.5 text-sm font-semibold">
        {t.waiting} {waiting.length}
      </p>
      {waiting.length ? (
        list(waiting, (row) => [t.sent(row.reported_hours), row.late && w.late])
      ) : (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      )}
      {open ? (
        <HoursBox
          key={`${open.timesheet_id}|${open.updated_at}`}
          row={open}
          problem={problem}
          onProblem={setProblem}
          onChanged={() => {
            setPicked('')
            void onRefresh()
          }}
          onStale={() => void onRefresh()}
        />
      ) : null}
      {reviewed.length ? (
        <>
          <p className="mt-4 mb-1.5 text-sm font-semibold">{t.done}</p>
          {list(reviewed, () => [])}
        </>
      ) : null}
    </>
  )
}

function HoursBox({
  row,
  problem,
  onProblem,
  onChanged,
  onStale,
}: {
  row: TimesheetRow
  problem: string | null
  onProblem: (problem: string | null) => void
  onChanged: () => void
  onStale: () => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [hours, setHours] = useState(String(row.reported_hours ?? ''))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const review = async (decision: 'approved' | 'revision_requested') => {
    const text = note.trim()
    const value = Number(hours)
    const approving = decision === 'approved'
    if (approving && (!hours.trim() || !(value >= 0 && value <= 168))) return onProblem(t.range)
    if (!text && (!approving || value !== row.reported_hours)) return onProblem(t.noteNeeded)
    setBusy(true)
    onProblem(null)
    try {
      await weeksApi.reviewTimesheet(row.timesheet_id, {
        decision,
        updated_at: row.updated_at,
        ...(approving ? { approved_hours: value } : {}),
        ...(text ? { note: text } : {}),
      })
      dashboardToast(t.saved)
      onChanged()
    } catch (failure) {
      onProblem(refusalText(failure, language, t.failed))
      onStale()
    }
    setBusy(false)
  }

  const file = () => {
    openFile(weeksApi.mentorTimesheetFile(row.timesheet_id)).catch((failure) =>
      onProblem(refusalText(failure, language, t.failed))
    )
  }

  const alert = problem ? (
    <p role="alert" className="mt-2 text-[13px] text-destructive">
      {problem}
    </p>
  ) : null

  return (
    <div className="mt-3 rounded-[14px] border border-border p-3.5 text-sm">
      <p className="font-semibold">
        {row.student_name} · {weekTitle(row, language)}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span>{t.sent(row.reported_hours)}</span>
        <button type="button" onClick={file} className={outline}>
          {t.open}
        </button>
      </div>
      {row.status === 'submitted' ? (
        <>
          <label className="mt-3 block font-medium">
            {t.hours}
            <input
              inputMode="decimal"
              value={hours}
              onChange={(event) => {
                setHours(event.target.value)
                onProblem(null)
              }}
              className={field}
            />
          </label>
          <label className="mt-3 block font-medium">
            {t.note}
            <textarea
              rows={2}
              maxLength={5000}
              value={note}
              onChange={(event) => {
                setNote(event.target.value)
                onProblem(null)
              }}
              className={field}
            />
          </label>
          {alert}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => void review('revision_requested')} className={outline}>
              {t.revise}
            </button>
            <button type="button" disabled={busy} onClick={() => void review('approved')} className={filled}>
              {t.confirm(hours.trim() || '—')}
            </button>
          </div>
        </>
      ) : (
        <>
          {row.review_note ? (
            <p className="mt-2 text-muted-foreground">
              {t.reason}: {row.review_note}
            </p>
          ) : null}
          {alert}
        </>
      )}
    </div>
  )
}
