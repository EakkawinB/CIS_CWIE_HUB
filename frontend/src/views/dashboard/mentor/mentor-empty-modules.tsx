'use client'

import { useState, type FormEvent } from 'react'
import { Award, CheckCircle2, FileCheck2, RefreshCw, Save, Users, XCircle } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  DashboardSelect,
  DashboardTextarea,
  DataTable,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import { createMentorEvaluation, getPhase2BErrorMessage, type EvaluationDto, type MentorStudentDto } from '@/src/services/phase2b-api'

import { MentorEmptyModule, MentorModuleHeader, MentorPanel, MentorPanelTitle } from './mentor-module-primitives'

const formatInternshipStatus = createEnumFormatter('internshipStatus')

function formatDate(value: string, language: 'en' | 'th') { const date = new Date(`${value}T00:00:00`); if (Number.isNaN(date.getTime())) return value; return new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(date) }

function ModuleFeedback({ tone, children }: { tone: 'success' | 'error'; children: React.ReactNode }) { const Icon = tone === 'success' ? CheckCircle2 : XCircle; return <div className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs leading-5 ${tone === 'success' ? 'border-success/20 bg-success/10 text-success' : 'border-destructive/20 bg-destructive/10 text-destructive'}`} role={tone === 'error' ? 'alert' : 'status'}><Icon className="mt-0.5 size-4 shrink-0" /><span>{children}</span></div> }

export function MentorStudentsModule({ students, loading, error, onRefresh }: { students: MentorStudentDto[]; loading: boolean; error: string | null; onRefresh: () => Promise<void> }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="mentor-students-module" className="space-y-6"><MentorModuleHeader title={isThai ? 'นักศึกษาฝึกงานในความดูแล' : 'Supervised Intern Roster'} description={isThai ? 'รายชื่อนักศึกษาที่เข้าฝึกงานแล้วในบริษัทของคุณ' : 'Students with a placed internship under the mentor’s company.'} action={<DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void onRefresh()}><RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>} />{error ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}<MentorPanel><MentorPanelTitle title={isThai ? 'รายชื่อนักศึกษา' : 'Company intern roster'} description={`${students.length} ${isThai ? 'รายชื่อนักศึกษา' : 'students'}`} action={<Users className="size-5 text-primary" />} />{loading ? <LoadingState variant="table" size="md" tone="primary" label={isThai ? 'กำลังโหลดรายชื่อนักศึกษา' : 'Loading student roster'} skeleton="table" rows={2} columns={4} className="min-h-[16rem]" /> : students.length===0&&!error ? <MentorEmptyModule title={isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No supervised students'} description={isThai ? 'นักศึกษาจะปรากฏเมื่อเข้าฝึกงานในบริษัทเดียวกับคุณ' : 'Students appear when a placed internship belongs to the mentor’s company.'} /> : <><div className="hidden md:block"><DataTable caption={isThai ? 'รายชื่อนักศึกษา' : 'Intern roster'}><thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Intern'}</th><th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / Position'}</th><th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead><tbody className="divide-y divide-border">{students.map((student)=><tr key={student.student_id} className="hover:bg-muted/25"><td className="px-4 py-4"><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.student_code ?? student.email}</p></td><td className="px-4 py-4"><p className="font-medium text-foreground">{student.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.position_name}</p></td><td className="px-4 py-4 text-muted-foreground">{student.start_date&&student.end_date?`${formatDate(student.start_date,language)} – ${formatDate(student.end_date,language)}`:'—'}</td><td className="px-4 py-4 text-right"><DashboardBadge tone="neutral" label={formatInternshipStatus(student.internship_status,language)} /></td></tr>)}</tbody></DataTable></div><div className="grid gap-3 md:hidden">{students.map((student)=><article key={student.student_id} className="rounded-lg border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.student_code ?? student.email}</p></div><DashboardBadge tone="neutral" label={formatInternshipStatus(student.internship_status,language)} /></div><p className="mt-3 text-sm text-foreground">{student.company_name} · {student.position_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.start_date&&student.end_date?`${formatDate(student.start_date,language)} – ${formatDate(student.end_date,language)}`:'—'}</p></article>)}</div></>}</MentorPanel></div>
}

type ModuleFeedbackState = { tone: 'success' | 'error'; message: string }

const evaluationCriteria=[{key:'Professionalism',th:'ความเป็นมืออาชีพ'},{key:'Technical competence',th:'ความสามารถเชิงเทคนิค'},{key:'Collaboration',th:'การทำงานร่วมกัน'},{key:'Deliverable quality',th:'คุณภาพงาน'}]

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
  const [feedback, setFeedback] = useState<ModuleFeedbackState | null>(null)

  const parsedScores = Object.fromEntries(
    Object.entries(scores).map(([key, value]) => [key, Number(value)])
  )
  const calculatedTotal = Number(
    (
      Object.values(parsedScores).reduce(
        (sum, value) => sum + (Number.isFinite(value) ? value : 0),
        0
      ) / evaluationCriteria.length
    ).toFixed(2)
  )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)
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
      dashboardToast(isThai ? 'บันทึกผลการประเมินเรียบร้อยแล้ว' : 'The evaluation was saved.')
      setPeriod('')
      setScores(Object.fromEntries(evaluationCriteria.map((item) => [item.key, ''])))
      setTotalScore('')
      setComments('')
      await onRefresh()
    } catch (requestError) {
      setFeedback({ tone: 'error', message: getPhase2BErrorMessage(requestError, language) })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div id="mentor-evaluation-module" className="space-y-6">
      <MentorModuleHeader
        title={isThai ? 'ประเมินผลการปฏิบัติงาน' : 'Workplace Performance Evaluation'}
        description={isThai ? 'สร้างผลประเมินจากนักศึกษาในความดูแล พร้อมเกณฑ์และคะแนนรวม' : 'Create evaluations for supervised students with criteria and a total score.'}
        action={<DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void onRefresh()}><RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>}
      />
      {error ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? <ModuleFeedback tone={feedback.tone}>{feedback.message}</ModuleFeedback> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(22rem,0.95fr)]">
        <MentorPanel>
          <MentorPanelTitle title={isThai ? 'สร้างผลการประเมิน' : 'Create evaluation'} description={isThai ? 'บันทึกผลการประเมินของนักศึกษาในความดูแล' : 'Save evaluations for students under your supervision.'} action={<Award className="size-5 text-primary" />} />
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <DashboardSelect label={isThai ? 'นักศึกษา' : 'Student'} value={studentId} onChange={(event) => setStudentId(event.target.value)} disabled={loading || students.length === 0} size="lg">
                <option value="">{isThai ? 'เลือกนักศึกษา' : 'Select a student'}</option>
                {students.map((student) => <option key={student.student_id} value={student.student_id}>{student.student_name} · {student.student_code}</option>)}
              </DashboardSelect>
              <DashboardInput label={isThai ? 'รอบการประเมิน' : 'Evaluation period'} value={period} maxLength={20} onChange={(event) => setPeriod(event.target.value)} placeholder={isThai ? 'เช่น midterm หรือ final' : 'e.g. midterm or final'} size="lg" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {evaluationCriteria.map((criterion) => <DashboardInput key={criterion.key} label={isThai ? criterion.th : criterion.key} type="number" min={0} max={100} step={0.01} value={scores[criterion.key] ?? ''} onChange={(event) => setScores((current) => ({ ...current, [criterion.key]: event.target.value }))} size="lg" />)}
            </div>
            <div className="rounded-lg bg-muted p-4">
              <div className="flex items-center justify-between gap-4">
                <div><p className="text-xs font-semibold text-muted-foreground">{isThai ? 'คะแนนเฉลี่ยจากเกณฑ์' : 'Calculated criterion average'}</p><p className="mt-1 font-display text-2xl font-bold text-primary">{calculatedTotal}</p></div>
                <DashboardBadge tone="primary" label={`${isThai ? 'คะแนนรวมที่กรอก' : 'Entered total'}: ${totalScore || '—'}`} />
              </div>
            </div>
            <DashboardInput label={isThai ? 'คะแนนรวม (0–100)' : 'Total score (0–100)'} type="number" min={0} max={100} step={0.01} value={totalScore} onChange={(event) => setTotalScore(event.target.value)} hint={isThai ? 'ค่าเฉลี่ยเป็นข้อมูลช่วยตรวจสอบ และคะแนนรวมที่กรอกจะถูกบันทึก' : 'The average is a review aid, and the entered total will be saved.'} size="lg" />
            <DashboardTextarea label={isThai ? 'ความคิดเห็น' : 'Comments'} value={comments} onChange={(event) => setComments(event.target.value)} placeholder={isThai ? 'บันทึกข้อสังเกตการทำงาน' : 'Record workplace observations'} rows={3} />
            <DashboardButton type="submit" size="lg" disabled={submitting || loading || students.length === 0}><Save className="size-4" />{submitting ? (isThai ? 'กำลังบันทึก…' : 'Saving…') : (isThai ? 'บันทึกผลประเมิน' : 'Save evaluation')}</DashboardButton>
          </form>
        </MentorPanel>
        <MentorPanel>
          <MentorPanelTitle title={isThai ? 'ผลการประเมินที่บันทึกแล้ว' : 'Saved evaluations'} description={`${evaluations.length} ${isThai ? 'ผลการประเมินที่บันทึกแล้ว' : 'saved evaluations'}`} action={<FileCheck2 className="size-5 text-primary" />} />
          {loading ? <LoadingState variant="cards" size="md" tone="primary" label={isThai ? 'กำลังโหลดผลการประเมิน' : 'Loading evaluations'} skeleton="cards" rows={2} columns={2} className="min-h-[18rem]" /> : evaluations.length === 0 && !error ? <MentorEmptyModule compact title={isThai ? 'ยังไม่มีผลการประเมิน' : 'No saved evaluations'} description={isThai ? 'ผลประเมินที่บันทึกแล้วจะปรากฏในรายการนี้' : 'Saved evaluations appear in this list.'} /> : <div className="space-y-4">{evaluations.map((evaluation) => <article key={evaluation.evaluation_id} className="rounded-lg border border-border bg-background p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-foreground">{evaluation.student_name}</p><p className="mt-1 text-xs text-muted-foreground">{evaluation.student_code} · {evaluation.period}</p></div><DashboardBadge tone="primary" label={String(evaluation.total_score)} /></div><dl className="mt-4 grid grid-cols-2 gap-2 text-xs">{Object.entries(evaluation.criteria_scores).map(([key, value]) => <div key={key} className="rounded-lg bg-muted/45 px-3 py-2"><dt className="truncate text-muted-foreground">{isThai ? evaluationCriteria.find((item) => item.key === key)?.th ?? key : key}</dt><dd className="mt-1 font-bold text-foreground">{value}</dd></div>)}</dl>{evaluation.comments ? <p className="mt-3 text-sm leading-6 text-muted-foreground">{evaluation.comments}</p> : null}</article>)}</div>}
        </MentorPanel>
      </div>
    </div>
  )
}
