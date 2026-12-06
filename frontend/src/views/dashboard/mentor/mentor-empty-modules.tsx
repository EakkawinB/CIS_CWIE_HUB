'use client'

import { useMemo, useState, type FormEvent } from 'react'
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  FileCheck2,
  RefreshCw,
  Save,
  Users,
  X,
  XCircle,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  createMentorEvaluation,
  getPhase2BErrorMessage,
  reviewMentorTimesheet,
  type EvaluationDto,
  type MentorStudentDto,
  type TimesheetDto,
  type TimesheetStatus,
} from '@/src/services/phase2b-api'

import {
  MentorEmptyModule,
  MentorModuleHeader,
  MentorPanel,
  MentorPanelTitle,
} from './mentor-module-primitives'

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
    return language === 'th' ? 'ส่งแก้ไข' : 'Rejected'
  }
  return language === 'th' ? 'รอตรวจ' : 'Pending'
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

function ModuleFeedback({
  tone,
  children,
}: {
  tone: 'success' | 'error'
  children: React.ReactNode
}) {
  const Icon = tone === 'success' ? CheckCircle2 : XCircle
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs leading-5',
        tone === 'success'
          ? 'border-emerald-600/20 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
          : 'border-destructive/20 bg-destructive/8 text-destructive'
      )}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}

function InlineError({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-destructive/20 bg-destructive/8 px-4 py-3 text-sm text-destructive" role="alert">
      {message}
    </div>
  )
}

export function MentorStudentsModule({
  students,
  loading,
  error,
  onRefresh,
}: {
  students: MentorStudentDto[]
  loading: boolean
  error: string | null
  onRefresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="mentor-students-module" className="space-y-6">
      <MentorModuleHeader
        title={isThai ? 'นักศึกษาฝึกงานในความดูแล' : 'Supervised Intern Roster'}
        description={
          isThai
            ? 'รายชื่อนักศึกษาที่มี internship สถานะ placed ภายใต้บริษัทของพี่เลี้ยง'
            : 'Students with a placed internship under the mentor’s company.'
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

      <MentorPanel>
        <MentorPanelTitle
          title={isThai ? 'รายชื่อนักศึกษา' : 'Company intern roster'}
          description={
            isThai
              ? `${students.length} รายการจาก /mentors/me/students`
              : `${students.length} records from /mentors/me/students`
          }
          action={<Users className="size-5 text-primary" />}
        />

        {loading ? (
          <div className="space-y-3" aria-label={isThai ? 'กำลังโหลด' : 'Loading'}>
            {[0, 1].map((item) => (
              <div key={item} className="h-16 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </div>
        ) : students.length === 0 && !error ? (
          <MentorEmptyModule
            title={isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No supervised students'}
            description={
              isThai
                ? 'นักศึกษาจะปรากฏเมื่อมี internship สถานะ placed ในบริษัทเดียวกับพี่เลี้ยง'
                : 'Students appear when a placed internship belongs to the mentor’s company.'
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Intern'}</th>
                  <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / Position'}</th>
                  <th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th>
                  <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((student) => (
                  <tr key={student.student_id} className="bg-card transition hover:bg-muted/25">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-foreground">{student.student_name}</p>
                      <p className="mt-1 text-muted-foreground">{student.student_code ?? student.email}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-foreground">{student.company_name}</p>
                      <p className="mt-1 text-muted-foreground">{student.position_name}</p>
                    </td>
                    <td className="px-4 py-4 text-muted-foreground">
                      {student.start_date && student.end_date
                        ? `${formatDate(student.start_date, language)} – ${formatDate(student.end_date, language)}`
                        : '—'}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 font-bold text-primary ring-1 ring-primary/15">
                        {student.internship_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </MentorPanel>
    </div>
  )
}

export function MentorTimesheetReviewModule({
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
  const [filter, setFilter] = useState<'all' | TimesheetStatus>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)

  const visibleTimesheets = useMemo(
    () => (filter === 'all' ? timesheets : timesheets.filter((item) => item.status === filter)),
    [filter, timesheets]
  )

  const handleReview = async (
    timesheet: TimesheetDto,
    status: 'approved' | 'rejected'
  ) => {
    setBusyId(timesheet.timesheet_id)
    setFeedback(null)
    try {
      await reviewMentorTimesheet(timesheet.timesheet_id, {
        status,
        review_note: notes[timesheet.timesheet_id]?.trim() || null,
      })
      setFeedback({
        tone: 'success',
        message:
          language === 'th'
            ? status === 'approved'
              ? 'อนุมัติใบลงเวลาเรียบร้อยแล้ว'
              : 'ส่งใบลงเวลาเพื่อแก้ไขเรียบร้อยแล้ว'
            : status === 'approved'
              ? 'The timesheet was approved.'
              : 'The timesheet was returned for revision.',
      })
      await onRefresh()
    } catch (requestError) {
      setFeedback({
        tone: 'error',
        message: getPhase2BErrorMessage(requestError, language),
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div id="mentor-timesheets-review-module" className="space-y-6">
      <MentorModuleHeader
        title={isThai ? 'ตรวจใบลงเวลารายสัปดาห์' : 'Weekly Timesheet Review'}
        description={
          isThai
            ? 'อนุมัติหรือส่งแก้ไขใบลงเวลาของนักศึกษาภายใต้บริษัท พร้อมบันทึกคำอธิบาย'
            : 'Approve or return weekly timesheets for students in the mentor’s company, with a review note.'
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
      {feedback ? <ModuleFeedback tone={feedback.tone}>{feedback.message}</ModuleFeedback> : null}

      <MentorPanel>
        <MentorPanelTitle
          title={isThai ? 'คิวใบลงเวลา' : 'Timesheet review queue'}
          description={
            isThai
              ? 'ข้อมูลจาก /mentors/me/timesheets และบันทึกผลด้วย PATCH /mentors/me/timesheets/{id}'
              : 'Loaded from /mentors/me/timesheets and reviewed with PATCH /mentors/me/timesheets/{id}.'
          }
          action={<Clock className="size-5 text-primary" />}
        />

        <div className="mb-5 flex flex-wrap gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-semibold transition',
                filter === status
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              {status === 'all'
                ? isThai
                  ? 'ทั้งหมด'
                  : 'All'
                : statusLabel(status, language)}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-3" aria-label={isThai ? 'กำลังโหลด' : 'Loading'}>
            {[0, 1].map((item) => (
              <div key={item} className="h-40 animate-pulse rounded-xl bg-muted/60" />
            ))}
          </div>
        ) : visibleTimesheets.length === 0 && !error ? (
          <MentorEmptyModule
            title={isThai ? 'ไม่มีใบลงเวลาในคิวนี้' : 'No timesheets in this queue'}
            description={
              isThai
                ? 'ลองเปลี่ยนตัวกรองหรือรอข้อมูลจากนักศึกษาในรอบถัดไป'
                : 'Change the filter or wait for the next student submission.'
            }
          />
        ) : (
          <div className="space-y-4">
            {visibleTimesheets.map((timesheet) => (
              <article key={timesheet.timesheet_id} className="rounded-2xl border border-border bg-background/70 p-4 shadow-sm sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-foreground">{timesheet.student_name}</h3>
                      <span className="text-xs text-muted-foreground">{timesheet.student_code}</span>
                      <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold ring-1', statusClass(timesheet.status))}>
                        {statusLabel(timesheet.status, language)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {timesheet.company_name} · {timesheet.position_name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(timesheet.week_start_date, language)} – {formatDate(timesheet.week_end_date, language)} · {timesheet.total_hours} {isThai ? 'ชั่วโมง' : 'hours'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/45 px-4 py-3 text-sm font-bold text-foreground lg:text-right">
                    {timesheet.total_hours}
                    <span className="ml-1 text-xs font-medium text-muted-foreground">{isThai ? 'ชั่วโมง' : 'hrs'}</span>
                  </div>
                </div>

                {timesheet.description ? (
                  <p className="mt-4 rounded-xl border border-border/70 bg-card px-4 py-3 text-sm leading-6 text-muted-foreground">
                    {timesheet.description}
                  </p>
                ) : null}

                {timesheet.status === 'pending' ? (
                  <div className="mt-4 grid gap-3 border-t border-border pt-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end">
                    <label className="block">
                      <span className="mb-1.5 block text-xs font-bold text-foreground">
                        {isThai ? 'คำอธิบายการตรวจ' : 'Review note'}
                      </span>
                      <input
                        type="text"
                        value={notes[timesheet.timesheet_id] ?? ''}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [timesheet.timesheet_id]: event.target.value,
                          }))
                        }
                        placeholder={isThai ? 'ระบุเหตุผลหรือคำแนะนำ' : 'Add a note or revision request'}
                        className="h-10 w-full rounded-xl border border-border bg-card px-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15"
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === timesheet.timesheet_id}
                        onClick={() => void handleReview(timesheet, 'approved')}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
                      >
                        <Check className="size-4" />
                        {isThai ? 'อนุมัติ' : 'Approve'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === timesheet.timesheet_id}
                        onClick={() => void handleReview(timesheet, 'rejected')}
                        className="inline-flex h-10 items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/8 px-4 text-xs font-bold text-destructive transition hover:bg-destructive/12 disabled:opacity-60"
                      >
                        <X className="size-4" />
                        {isThai ? 'ส่งแก้ไข' : 'Reject'}
                      </button>
                    </div>
                  </div>
                ) : timesheet.review_note ? (
                  <div className="mt-4 border-t border-border pt-4 text-sm">
                    <span className="font-semibold text-foreground">{isThai ? 'คำอธิบายการตรวจ: ' : 'Review note: '}</span>
                    <span className="text-muted-foreground">{timesheet.review_note}</span>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </MentorPanel>
    </div>
  )
}

const evaluationCriteria = [
  { key: 'Professionalism', th: 'ความเป็นมืออาชีพ' },
  { key: 'Technical competence', th: 'ความสามารถเชิงเทคนิค' },
  { key: 'Collaboration', th: 'การทำงานร่วมกัน' },
  { key: 'Deliverable quality', th: 'คุณภาพงาน' },
]

export function MentorEvaluationModule({
  students,
  evaluations,
  loading,
  error,
  onRefresh,
}: {
  students: MentorStudentDto[]
  evaluations: EvaluationDto[]
  loading: boolean
  error: string | null
  onRefresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [studentId, setStudentId] = useState('')
  const [period, setPeriod] = useState('')
  const [scores, setScores] = useState<Record<string, string>>(
    Object.fromEntries(evaluationCriteria.map((item) => [item.key, '']))
  )
  const [totalScore, setTotalScore] = useState('')
  const [comments, setComments] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)

    const parsedScores = Object.fromEntries(
      Object.entries(scores).map(([key, value]) => [key, Number(value)])
    )
    if (!studentId || !period.trim()) {
      setFeedback({
        tone: 'error',
        message: isThai
          ? 'กรุณาเลือกนักศึกษาและระบุรอบการประเมิน'
          : 'Select a student and enter an evaluation period.',
      })
      return
    }
    if (
      Object.values(parsedScores).some(
        (value) => !Number.isFinite(value) || value < 0 || value > 100
      ) ||
      !Number.isFinite(Number(totalScore)) ||
      Number(totalScore) < 0 ||
      Number(totalScore) > 100
    ) {
      setFeedback({
        tone: 'error',
        message: isThai
          ? 'คะแนนแต่ละเกณฑ์และคะแนนรวมต้องอยู่ระหว่าง 0–100'
          : 'Each criterion and the total score must be between 0 and 100.',
      })
      return
    }

    setSubmitting(true)
    try {
      await createMentorEvaluation({
        student_id: Number(studentId),
        period: period.trim(),
        criteria_scores: parsedScores,
        total_score: Number(totalScore),
        comments: comments.trim() || null,
      })
      setFeedback({
        tone: 'success',
        message: isThai
          ? 'บันทึกผลการประเมินเรียบร้อยแล้ว'
          : 'The evaluation was saved.',
      })
      setPeriod('')
      setScores(Object.fromEntries(evaluationCriteria.map((item) => [item.key, ''])))
      setTotalScore('')
      setComments('')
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
    <div id="mentor-evaluation-module" className="space-y-6">
      <MentorModuleHeader
        title={isThai ? 'ประเมินผลการปฏิบัติงาน' : 'Workplace Performance Evaluation'}
        description={
          isThai
            ? 'สร้างผลประเมินจากนักศึกษาในความดูแล พร้อมเกณฑ์และคะแนนรวมที่บันทึกกับ API'
            : 'Create evaluations for supervised students with criteria and a total score persisted through the API.'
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
      {feedback ? <ModuleFeedback tone={feedback.tone}>{feedback.message}</ModuleFeedback> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'สร้างผลการประเมิน' : 'Create evaluation'}
            description={
              isThai
                ? 'POST /mentors/me/evaluations — mentor_id มาจาก JWT และไม่รับจากฟอร์ม'
                : 'POST /mentors/me/evaluations — mentor_id comes from the JWT, never the form.'
            }
            action={<Award className="size-5 text-primary" />}
          />

          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'นักศึกษา' : 'Student'}
                <select
                  value={studentId}
                  onChange={(event) => setStudentId(event.target.value)}
                  disabled={loading || students.length === 0}
                  className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:opacity-60"
                >
                  <option value="">{isThai ? 'เลือกนักศึกษา' : 'Select a student'}</option>
                  {students.map((student) => (
                    <option key={student.student_id} value={student.student_id}>
                      {student.student_name} · {student.student_code}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'รอบการประเมิน' : 'Evaluation period'}
                <input
                  type="text"
                  value={period}
                  maxLength={20}
                  onChange={(event) => setPeriod(event.target.value)}
                  placeholder={isThai ? 'เช่น midterm หรือ final' : 'e.g. midterm or final'}
                  className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {evaluationCriteria.map((criterion) => (
                <label key={criterion.key} className="block text-sm font-semibold text-foreground">
                  {isThai ? criterion.th : criterion.key}
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={scores[criterion.key] ?? ''}
                    onChange={(event) =>
                      setScores((current) => ({
                        ...current,
                        [criterion.key]: event.target.value,
                      }))
                    }
                    className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                </label>
              ))}
            </div>

            <label className="block text-sm font-semibold text-foreground">
              {isThai ? 'คะแนนรวม (0–100)' : 'Total score (0–100)'}
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={totalScore}
                onChange={(event) => setTotalScore(event.target.value)}
                className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </label>

            <label className="block text-sm font-semibold text-foreground">
              {isThai ? 'ความคิดเห็น' : 'Comments'}
              <textarea
                rows={3}
                value={comments}
                onChange={(event) => setComments(event.target.value)}
                placeholder={isThai ? 'บันทึกข้อสังเกตการทำงาน' : 'Record workplace observations'}
                className="mt-2 w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm font-normal text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </label>

            <button
              type="submit"
              disabled={submitting || loading || students.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Save className="size-4" />
              {submitting
                ? isThai
                  ? 'กำลังบันทึก…'
                  : 'Saving…'
                : isThai
                  ? 'บันทึกผลประเมิน'
                  : 'Save evaluation'}
            </button>
          </form>
        </MentorPanel>

        <MentorPanel>
          <MentorPanelTitle
            title={isThai ? 'ผลการประเมินที่บันทึกแล้ว' : 'Saved evaluations'}
            description={
              isThai
                ? `${evaluations.length} รายการจาก /mentors/me/evaluations`
                : `${evaluations.length} records from /mentors/me/evaluations`
            }
            action={<FileCheck2 className="size-5 text-primary" />}
          />

          {loading ? (
            <div className="space-y-3">
              {[0, 1].map((item) => (
                <div key={item} className="h-32 animate-pulse rounded-xl bg-muted/60" />
              ))}
            </div>
          ) : evaluations.length === 0 && !error ? (
            <MentorEmptyModule
              compact
              title={isThai ? 'ยังไม่มีผลการประเมิน' : 'No saved evaluations'}
              description={
                isThai
                  ? 'ผลประเมินที่บันทึกผ่าน API จะปรากฏในรายการนี้'
                  : 'Evaluations persisted through the API appear in this list.'
              }
            />
          ) : (
            <div className="space-y-4">
              {evaluations.map((evaluation) => (
                <article key={evaluation.evaluation_id} className="rounded-2xl border border-border bg-background/70 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-foreground">{evaluation.student_name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {evaluation.student_code} · {evaluation.period}
                      </p>
                    </div>
                    <span className="rounded-full bg-primary/10 px-3 py-1 font-display text-lg font-bold text-primary ring-1 ring-primary/15">
                      {evaluation.total_score}
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    {Object.entries(evaluation.criteria_scores).map(([key, value]) => (
                      <div key={key} className="rounded-xl bg-muted/45 px-3 py-2">
                        <dt className="truncate text-muted-foreground">
                          {isThai
                            ? evaluationCriteria.find((item) => item.key === key)?.th ?? key
                            : key}
                        </dt>
                        <dd className="mt-1 font-bold text-foreground">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {evaluation.comments ? (
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">{evaluation.comments}</p>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </MentorPanel>
      </div>
    </div>
  )
}
