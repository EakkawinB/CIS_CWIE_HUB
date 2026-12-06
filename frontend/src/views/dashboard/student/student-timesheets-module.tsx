'use client'

import { useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  XCircle,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  getPhase2BErrorMessage,
  submitStudentTimesheet,
  type TimesheetDto,
  type TimesheetStatus,
} from '@/src/services/phase2b-api'

import {
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

function formatDate(value: string, language: 'en' | 'th') {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

function statusLabel(status: TimesheetStatus, language: 'en' | 'th') {
  if (status === 'approved') {
    return language === 'th' ? 'อนุมัติแล้ว' : 'Approved'
  }
  if (status === 'rejected') {
    return language === 'th' ? 'ส่งแก้ไข' : 'Revision requested'
  }
  return language === 'th' ? 'รอตรวจ' : 'Pending review'
}

function statusClass(status: TimesheetStatus) {
  if (status === 'approved') {
    return 'bg-emerald-500/12 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300'
  }
  if (status === 'rejected') {
    return 'bg-destructive/10 text-destructive ring-destructive/20'
  }
  return 'bg-amber-500/12 text-amber-700 ring-amber-600/20 dark:text-amber-300'
}

function InlineError({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
      {message}
    </div>
  )
}

export function StudentTimesheetsModule({
  timesheets,
  loading,
  error,
  onRefresh,
}: {
  timesheets: TimesheetDto[]
  loading: boolean
  error: string | null
  onRefresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [weekStartDate, setWeekStartDate] = useState('')
  const [weekEndDate, setWeekEndDate] = useState('')
  const [totalHours, setTotalHours] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)

    const hours = Number(totalHours)
    if (!weekStartDate || !weekEndDate || !Number.isFinite(hours) || hours <= 0 || hours > 168) {
      setFeedback({
        tone: 'error',
        message: isThai
          ? 'กรุณาระบุช่วงวันที่และชั่วโมงงานระหว่าง 1–168 ชั่วโมง'
          : 'Enter a week range and between 1 and 168 work hours.',
      })
      return
    }
    if (weekEndDate < weekStartDate) {
      setFeedback({
        tone: 'error',
        message: isThai
          ? 'วันที่สิ้นสุดต้องไม่อยู่ก่อนวันที่เริ่มต้น'
          : 'The end date cannot be before the start date.',
      })
      return
    }

    setSubmitting(true)
    try {
      await submitStudentTimesheet({
        week_start_date: weekStartDate,
        week_end_date: weekEndDate,
        total_hours: hours,
        description: description.trim() || null,
      })
      setFeedback({
        tone: 'success',
        message: isThai
          ? 'ส่งใบลงเวลาเรียบร้อยแล้ว และอยู่ระหว่างการตรวจของพี่เลี้ยง'
          : 'Your timesheet was submitted and is awaiting mentor review.',
      })
      setWeekStartDate('')
      setWeekEndDate('')
      setTotalHours('')
      setDescription('')
      await onRefresh()
    } catch (requestError) {
      setFeedback({
        tone: 'error',
        message: getPhase2BErrorMessage(requestError, language),
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div id="student-timesheets-module" className="space-y-6">
      <StudentModuleHeader
        title={isThai ? 'ใบลงเวลาการทำงานรายสัปดาห์' : 'Weekly Timesheets & Work Logs'}
        description={
          isThai
            ? 'ส่งชั่วโมงงานรายสัปดาห์และติดตามสถานะการตรวจจากพี่เลี้ยง'
            : 'Submit weekly work hours and track the mentor’s review status.'
        }
        action={
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      {error ? <InlineError message={error} /> : null}
      {feedback ? (
        <div
          className={cn(
            'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-5',
            feedback.tone === 'success'
              ? 'border-emerald-600/20 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
              : 'border-destructive/20 bg-destructive/10 text-destructive'
          )}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <StudentPanel>
          <StudentPanelTitle
            title={isThai ? 'ประวัติใบลงเวลาของฉัน' : 'My submitted timesheets'}
            description={
              isThai
                ? 'ข้อมูลจาก /students/me/timesheets พร้อมผลตรวจและคำอธิบายจากพี่เลี้ยง'
                : 'Loaded from /students/me/timesheets with mentor review details.'
            }
            action={<Clock className="size-5 text-primary" />}
          />

          {loading ? (
            <div className="space-y-3" aria-label={isThai ? 'กำลังโหลด' : 'Loading'}>
              {[0, 1].map((item) => (
                <div key={item} className="h-28 animate-pulse rounded-xl bg-muted/60" />
              ))}
            </div>
          ) : timesheets.length === 0 && !error ? (
            <StudentEmptyModule
              compact
              title={isThai ? 'ยังไม่มีใบลงเวลา' : 'No timesheets yet'}
              description={
                isThai
                  ? 'ส่งใบลงเวลาสัปดาห์แรกจากแบบฟอร์มด้านข้าง'
                  : 'Submit the first weekly log using the form beside this list.'
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{isThai ? 'ช่วงวันที่' : 'Week'}</th>
                    <th className="px-4 py-3">{isThai ? 'ชั่วโมง' : 'Hours'}</th>
                    <th className="px-4 py-3">{isThai ? 'รายละเอียด' : 'Description'}</th>
                    <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {timesheets.map((timesheet) => (
                    <tr key={timesheet.timesheet_id} className="bg-card align-top transition hover:bg-muted/25">
                      <td className="px-4 py-4 font-medium text-foreground">
                        {formatDate(timesheet.week_start_date, language)} – {formatDate(timesheet.week_end_date, language)}
                      </td>
                      <td className="px-4 py-4 font-bold text-foreground">{timesheet.total_hours}</td>
                      <td className="max-w-xs px-4 py-4 text-muted-foreground">
                        <p>{timesheet.description ?? '—'}</p>
                        {timesheet.review_note ? (
                          <p className="mt-2 border-l-2 border-primary/30 pl-2 text-foreground/80">
                            {isThai ? 'คำอธิบาย: ' : 'Note: '}{timesheet.review_note}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className={cn('inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ring-1', statusClass(timesheet.status))}>
                          {statusLabel(timesheet.status, language)}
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
            title={isThai ? 'ส่งใบลงเวลา' : 'Submit a timesheet'}
            description={
              isThai
                ? 'POST /students/me/timesheets สำหรับ internship ที่กำลัง placed'
                : 'POST /students/me/timesheets for the current placed internship.'
            }
            action={<Send className="size-5 text-primary" />}
          />

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'วันที่เริ่มต้น' : 'Week start'}
                <input
                  type="date"
                  value={weekStartDate}
                  onChange={(event) => setWeekStartDate(event.target.value)}
                  className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'วันที่สิ้นสุด' : 'Week end'}
                <input
                  type="date"
                  value={weekEndDate}
                  onChange={(event) => setWeekEndDate(event.target.value)}
                  className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
            </div>

            <label className="block text-sm font-semibold text-foreground">
              {isThai ? 'ชั่วโมงงานรวม' : 'Total work hours'}
              <input
                type="number"
                min="0.01"
                max="168"
                step="0.01"
                value={totalHours}
                onChange={(event) => setTotalHours(event.target.value)}
                placeholder="40"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </label>

            <label className="block text-sm font-semibold text-foreground">
              {isThai ? 'รายละเอียดงาน' : 'Work description'}
              <textarea
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder={isThai ? 'สรุปงานที่ทำในสัปดาห์นี้' : 'Summarize the work completed this week'}
                className="mt-2 w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || loading}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="size-4" />
              {submitting
                ? isThai
                  ? 'กำลังส่ง…'
                  : 'Submitting…'
                : isThai
                  ? 'ส่งใบลงเวลา'
                  : 'Submit timesheet'}
            </button>
          </form>
        </StudentPanel>
      </div>
    </div>
  )
}
