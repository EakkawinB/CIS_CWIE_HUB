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
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  DashboardTextarea,
  DataTable,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'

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

const formatTimesheetStatus = createEnumFormatter('timesheetStatus')

function statusTone(status: TimesheetStatus) {
  return status === 'approved'
    ? ('success' as const)
    : status === 'rejected'
      ? ('destructive' as const)
      : ('warning' as const)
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
  const [weekStartError, setWeekStartError] = useState<string | undefined>()
  const [weekEndError, setWeekEndError] = useState<string | undefined>()
  const [hoursError, setHoursError] = useState<string | undefined>()

  const validateWeek = () => {
    if (!weekStartDate || !weekEndDate) {
      const message = isThai ? 'กรุณาระบุช่วงวันที่' : 'Enter a week range.'
      setWeekStartError(message)
      setWeekEndError(message)
      return false
    }
    const start = new Date(`${weekStartDate}T00:00:00`)
    const end = new Date(`${weekEndDate}T00:00:00`)
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000)
    if (end < start) {
      const message = isThai ? 'วันที่สิ้นสุดต้องไม่อยู่ก่อนวันที่เริ่มต้น' : 'The end date cannot be before the start date.'
      setWeekEndError(message)
      setWeekStartError(undefined)
      return false
    }
    if (days > 6) {
      const message = isThai ? 'ช่วงสัปดาห์ต้องไม่เกิน 7 วัน' : 'The week range must not exceed 7 days.'
      setWeekEndError(message)
      setWeekStartError(undefined)
      return false
    }
    setWeekStartError(undefined)
    setWeekEndError(undefined)
    return true
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)

    const hours = Number(totalHours)
    if (!Number.isFinite(hours) || hours <= 0 || hours > 168) {
      setHoursError(isThai ? 'กรุณาระบุชั่วโมงงานระหว่าง 1–168 ชั่วโมง' : 'Enter between 1 and 168 work hours.')
      setFeedback(null)
      return
    }
    setHoursError(undefined)
    if (!validateWeek()) {
      setFeedback(null)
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

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <StudentPanel className="min-w-0">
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
            <DataTable caption={isThai ? 'ประวัติใบลงเวลา' : 'Submitted timesheets'}>
              <thead className="bg-muted/40 text-xs font-bold text-muted-foreground">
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
                      <DashboardBadge tone={statusTone(timesheet.status)} label={formatTimesheetStatus(timesheet.status, language)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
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
              <DashboardInput label={isThai ? 'วันที่เริ่มต้น' : 'Week start'} type="date" value={weekStartDate} onChange={(event) => { setWeekStartDate(event.target.value); setWeekStartError(undefined) }} error={weekStartError} size="lg" />
              <DashboardInput label={isThai ? 'วันที่สิ้นสุด' : 'Week end'} type="date" value={weekEndDate} onChange={(event) => { setWeekEndDate(event.target.value); setWeekEndError(undefined) }} error={weekEndError} hint={isThai ? 'ช่วงสัปดาห์ไม่ควรเกิน 7 วัน' : 'A week range must not exceed 7 days.'} size="lg" />
            </div>

            <DashboardInput label={isThai ? 'ชั่วโมงงานรวม' : 'Total work hours'} type="number" min="0.01" max="168" step="0.01" value={totalHours} onChange={(event) => { setTotalHours(event.target.value); setHoursError(undefined) }} error={hoursError} placeholder="40" size="lg" />

            <DashboardTextarea label={isThai ? 'รายละเอียดงาน' : 'Work description'} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={isThai ? 'สรุปงานที่ทำในสัปดาห์นี้' : 'Summarize the work completed this week'} />

            <DashboardButton type="submit" size="lg" disabled={submitting || loading} className="w-full">
              <Send className="size-4" />
              {submitting ? (isThai ? 'กำลังส่ง…' : 'Submitting…') : (isThai ? 'ส่งใบลงเวลา' : 'Submit timesheet')}
            </DashboardButton>
          </form>
        </StudentPanel>
      </div>
    </div>
  )
}
