'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BookOpen, RefreshCw, Send } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  DashboardTextarea,
  DataTable,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import {
  getB4ErrorMessage,
  getStudentDiaries,
  submitStudentDiary,
  type WeeklyDiaryDto,
  type WeeklyDiaryStatus,
} from '@/src/services/phase2b-b4-api'

import {
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

const formatDiaryStatus = createEnumFormatter('weeklyDiaryStatus')

function statusTone(status: WeeklyDiaryStatus) {
  if (status === 'approved') return 'success' as const
  if (status === 'rejected') return 'destructive' as const
  return 'warning' as const
}

function formatDate(value: string, language: 'en' | 'th') {
  const date = new Date(`${value}T00:00:00`)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export function StudentDiariesModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [diaries, setDiaries] = useState<WeeklyDiaryDto[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [weekStartDate, setWeekStartDate] = useState('')
  const [weekEndDate, setWeekEndDate] = useState('')
  const [workContent, setWorkContent] = useState('')
  const [problems, setProblems] = useState('')
  const [totalHours, setTotalHours] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [startError, setStartError] = useState<string | undefined>()
  const [endError, setEndError] = useState<string | undefined>()
  const [hoursError, setHoursError] = useState<string | undefined>()
  const [contentError, setContentError] = useState<string | undefined>()

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setDiaries(await getStudentDiaries())
    } catch (requestError) {
      setDiaries([])
      setLoadError(getB4ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads diaries on mount; restructure when module 6 rebuilds this screen
    void load()
  }, [load])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)

    const hours = Number(totalHours)
    if (!weekStartDate || !weekEndDate) {
      const message = isThai ? 'กรุณาระบุช่วงวันที่' : 'Enter a date range.'
      setStartError(message)
      setEndError(message)
      return
    }
    if (weekEndDate < weekStartDate) {
      const message = isThai ? 'วันที่สิ้นสุดต้องไม่อยู่ก่อนวันที่เริ่มต้น' : 'The end date cannot be before the start date.'
      setStartError(undefined)
      setEndError(message)
      return
    }
    if (!workContent.trim()) {
      const message = isThai ? 'กรุณาระบุรายละเอียดงานในสัปดาห์นี้' : 'Describe the work completed this week.'
      setContentError(message)
      return
    }
    if (!Number.isFinite(hours) || hours <= 0 || hours > 168) {
      setHoursError(isThai ? 'กรุณาระบุชั่วโมงงานระหว่าง 1–168 ชั่วโมง' : 'Enter between 1 and 168 work hours.')
      return
    }

    setStartError(undefined)
    setEndError(undefined)
    setContentError(undefined)
    setHoursError(undefined)
    setSubmitting(true)
    try {
      await submitStudentDiary({
        week_start_date: weekStartDate,
        week_end_date: weekEndDate,
        work_content: workContent.trim(),
        problems: problems.trim() || null,
        total_hours: hours,
      })
      dashboardToast(isThai
          ? 'ส่งบันทึกประจำสัปดาห์เรียบร้อยแล้ว และอยู่ระหว่างการตรวจของอาจารย์ที่ปรึกษา'
          : 'Your weekly diary was submitted and is awaiting advisor review.')
      setWeekStartDate('')
      setWeekEndDate('')
      setWorkContent('')
      setProblems('')
      setTotalHours('')
      await load()
    } catch (requestError) {
      setFeedback({ tone: 'error', message: getB4ErrorMessage(requestError, language) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div id="student-diaries-module" className="space-y-6">
      <StudentModuleHeader
        title={isThai ? 'บันทึกประจำสัปดาห์' : 'Weekly Progress Diaries'}
        description={isThai ? 'ส่งงานรายสัปดาห์และติดตามผลตรวจจากอาจารย์ที่ปรึกษา' : 'Submit weekly work and track advisor review outcomes.'}
        action={<DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void load()}><RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>}
      />

      {loadError ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{loadError}</div> : null}
      {feedback ? <div role={feedback.tone === 'error' ? 'alert' : 'status'} aria-live={feedback.tone === 'error' ? 'assertive' : 'polite'} className={`rounded-lg border px-4 py-3 text-sm ${feedback.tone === 'error' ? 'border-destructive/20 bg-destructive/10 text-destructive' : 'border-success/20 bg-success/10 text-success'}`}>{feedback.message}</div> : null}

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <StudentPanel className="min-w-0">
          <StudentPanelTitle title={isThai ? 'บันทึกของฉัน' : 'My diaries'} description={isThai ? 'บันทึกของคุณพร้อมผลตรวจและคำอธิบายจากอาจารย์' : 'Your weekly submissions and advisor review details.'} action={<BookOpen className="size-5 text-primary" />} />
          {loading ? <LoadingState variant="cards" size="md" tone="primary" label={isThai ? 'กำลังโหลดบันทึกประจำสัปดาห์' : 'Loading weekly diaries'} skeleton="cards" rows={2} columns={2} className="min-h-[18rem]" /> : diaries.length === 0 && !loadError ? <StudentEmptyModule compact title={isThai ? 'ยังไม่มีบันทึกประจำสัปดาห์' : 'No weekly diaries yet'} description={isThai ? 'ส่งบันทึกสัปดาห์แรกจากแบบฟอร์มด้านข้าง' : 'Submit the first diary using the form beside this list.'} /> : (
            <DataTable stack caption={isThai ? 'บันทึกประจำสัปดาห์ของฉัน' : 'My weekly diaries'}>
              <thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'ช่วงวันที่' : 'Week'}</th><th className="px-4 py-3">{isThai ? 'งานที่ทำ' : 'Work'}</th><th className="px-4 py-3">{isThai ? 'ชั่วโมง' : 'Hours'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead>
              <tbody className="divide-y divide-border">{diaries.map((diary) => <tr key={diary.diary_id} className="bg-card align-top hover:bg-muted/25"><td data-label={isThai ? 'ช่วงวันที่' : 'Week'} className="whitespace-nowrap px-4 py-4 font-medium text-foreground">{formatDate(diary.week_start_date, language)} – {formatDate(diary.week_end_date, language)}</td><td data-label={isThai ? 'งานที่ทำ' : 'Work'} className="max-w-md px-4 py-4 text-muted-foreground"><p className="whitespace-pre-wrap text-foreground">{diary.work_content}</p>{diary.problems ? <p className="mt-2 rounded-md bg-warning/10 px-2 py-1 text-foreground">{isThai ? 'ปัญหา: ' : 'Problems: '}{diary.problems}</p> : null}{diary.review_note ? <p className="mt-2 rounded-md bg-muted px-2 py-1 text-foreground">{isThai ? 'คำอธิบาย: ' : 'Review note: '}{diary.review_note}</p> : null}</td><td data-label={isThai ? 'ชั่วโมง' : 'Hours'} className="px-4 py-4 font-bold text-foreground">{diary.total_hours}</td><td data-label={isThai ? 'สถานะ' : 'Status'} className="px-4 py-4 text-right"><DashboardBadge tone={statusTone(diary.status)} label={formatDiaryStatus(diary.status, language)} /></td></tr>)}</tbody>
            </DataTable>
          )}
        </StudentPanel>

        <StudentPanel>
          <StudentPanelTitle title={isThai ? 'ส่งบันทึกประจำสัปดาห์' : 'Submit a weekly diary'} description={isThai ? 'สำหรับการฝึกงานที่กำลังดำเนินอยู่' : 'Record work for your current internship.'} action={<Send className="size-5 text-primary" />} />
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><DashboardInput label={isThai ? 'วันที่เริ่มต้น' : 'Week start'} type="date" value={weekStartDate} onChange={(event) => { setWeekStartDate(event.target.value); setStartError(undefined) }} error={startError} size="lg" /><DashboardInput label={isThai ? 'วันที่สิ้นสุด' : 'Week end'} type="date" value={weekEndDate} onChange={(event) => { setWeekEndDate(event.target.value); setEndError(undefined) }} error={endError} size="lg" /></div>
            <DashboardInput label={isThai ? 'ชั่วโมงงานรวม' : 'Total work hours'} type="number" min="0.01" max="168" step="0.01" value={totalHours} onChange={(event) => { setTotalHours(event.target.value); setHoursError(undefined) }} error={hoursError} placeholder="40" size="lg" />
            <DashboardTextarea label={isThai ? 'รายละเอียดงาน' : 'Work completed'} value={workContent} onChange={(event) => { setWorkContent(event.target.value); setContentError(undefined) }} error={contentError} rows={5} placeholder={isThai ? 'สรุปงานที่ทำในสัปดาห์นี้' : 'Summarize the work completed this week'} />
            <DashboardTextarea label={isThai ? 'ปัญหาและสิ่งที่ต้องการคำแนะนำ' : 'Problems and support needed'} value={problems} onChange={(event) => setProblems(event.target.value)} rows={3} />
            <DashboardButton type="submit" size="lg" disabled={submitting || loading} className="w-full"><Send className="size-4" />{submitting ? (isThai ? 'กำลังส่ง…' : 'Submitting…') : (isThai ? 'ส่งบันทึก' : 'Submit diary')}</DashboardButton>
          </form>
        </StudentPanel>
      </div>
    </div>
  )
}
