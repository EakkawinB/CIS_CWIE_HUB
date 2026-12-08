'use client'

import { useCallback, useEffect, useState } from 'react'
import { Award, BookOpen, Calendar, Check, FileText, RefreshCw, X } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardTextarea,
  LoadingState,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import type { AdvisorStudentDto } from '@/src/services/api'
import {
  getAdvisorDiaries,
  getB4ErrorMessage,
  reviewAdvisorDiary,
  type WeeklyDiaryDto,
  type WeeklyDiaryStatus,
} from '@/src/services/phase2b-b4-api'

import {
  AdvisorEmptyModule,
  AdvisorModuleHeader,
  AdvisorPanel,
  AdvisorPanelTitle,
} from './advisor-module-primitives'

const formatDiaryStatus = createEnumFormatter('weeklyDiaryStatus')

function AdvisorCapabilityNotice({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof BookOpen
  title: string
  description: string
}) {
  return (
    <div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-5">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15"><Icon className="size-5" /></span>
        <div><DashboardBadge tone="warning" label="Not available" /><h3 className="mt-3 font-display text-lg font-bold text-foreground">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p></div>
      </div>
    </div>
  )
}

export function AdvisorDocumentsModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="advisor-documents-module" className="space-y-6">
      <AdvisorModuleHeader title={isThai ? 'เอกสารของนักศึกษาที่ดูแล' : 'Documents of Supervised Students'} description={isThai ? 'เอกสารของนักศึกษาที่อยู่ในความดูแลจะแสดงเมื่อมีข้อมูล' : 'Documents for assigned students will appear when available.'} />
      <AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ข้อมูลที่มี' : 'Information'} /><AdvisorCapabilityNotice icon={FileText} title={isThai ? 'ยังไม่มีข้อมูลเอกสารของอาจารย์' : 'No advisor document records'} description={isThai ? `ยังไม่มีเอกสารของนักศึกษา ${students.length} คนที่อยู่ในความดูแล` : `No documents are available for the ${students.length} supervised students.`} /></AdvisorPanel>
    </div>
  )
}

export function AdvisorDiaryReviewModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [diaries, setDiaries] = useState<WeeklyDiaryDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [filter, setFilter] = useState<'all' | WeeklyDiaryStatus>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setDiaries(await getAdvisorDiaries(filter === 'all' ? undefined : filter))
    } catch (requestError) {
      setDiaries([])
      setError(getB4ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [filter, language])

  useEffect(() => {
    void load()
  }, [load])

  const review = async (diary: WeeklyDiaryDto, status: 'approved' | 'rejected') => {
    setBusyId(diary.diary_id)
    setFeedback(null)
    try {
      await reviewAdvisorDiary(diary.diary_id, {
        status,
        review_note: notes[diary.diary_id]?.trim() || null,
      })
      setFeedback({
        tone: 'success',
        message: status === 'approved'
          ? (isThai ? 'อนุมัติบันทึกเรียบร้อยแล้ว' : 'The diary was approved.')
          : (isThai ? 'ส่งบันทึกให้นักศึกษาแก้ไขแล้ว' : 'The diary was returned to the student for revision.'),
      })
      await load()
    } catch (requestError) {
      setFeedback({ tone: 'error', message: getB4ErrorMessage(requestError, language) })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div id="advisor-diary-review-module" className="space-y-6">
      <AdvisorModuleHeader title={isThai ? 'ตรวจบันทึกประจำสัปดาห์' : 'Weekly Diary Review'} description={isThai ? 'ตรวจงานรายสัปดาห์ของนักศึกษาที่อยู่ในความดูแลและบันทึกผลตรวจ' : 'Review weekly work from assigned students and record the outcome.'} action={<DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void load()}><RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>} />
      {error ? <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? <div role={feedback.tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${feedback.tone === 'error' ? 'border-destructive/20 bg-destructive/10 text-destructive' : 'border-success/20 bg-success/10 text-success'}`}>{feedback.message}</div> : null}
      <AdvisorPanel>
        <AdvisorPanelTitle title={isThai ? 'คิวตรวจบันทึก' : 'Diary review queue'} description={isThai ? 'บันทึกประจำสัปดาห์ของนักศึกษาในความดูแลที่รอตรวจ' : 'Assigned students’ weekly diaries awaiting review.'} action={<BookOpen className="size-5 text-primary" />} />
        <div className="mb-5 flex flex-wrap gap-2">{(['all', 'pending', 'approved', 'rejected'] as const).map((status) => <DashboardButton key={status} type="button" variant={filter === status ? 'primary' : 'outline'} size="sm" onClick={() => setFilter(status)}>{status === 'all' ? (isThai ? 'ทั้งหมด' : 'All') : formatDiaryStatus(status, language)}</DashboardButton>)}</div>
        {loading ? <LoadingState variant="cards" size="md" tone="primary" label={isThai ? 'กำลังโหลดบันทึกประจำสัปดาห์' : 'Loading weekly diaries'} skeleton="cards" rows={2} columns={2} className="min-h-[18rem]" /> : diaries.length === 0 && !error ? <AdvisorEmptyModule title={isThai ? 'ไม่มีบันทึกในคิวนี้' : 'No diaries in this queue'} description={isThai ? 'เปลี่ยนตัวกรองหรือรอการส่งบันทึกรายสัปดาห์ถัดไป' : 'Change the filter or wait for the next weekly submission.'} /> : <div className="space-y-4">{diaries.map((diary) => <article key={diary.diary_id} className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5"><div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><h3 className="font-semibold text-foreground">{diary.student_name}</h3><p className="mt-1 text-xs text-muted-foreground">{diary.student_code} · {diary.company_name} · {diary.position_name}</p><p className="mt-1 text-xs text-muted-foreground">{diary.week_start_date} – {diary.week_end_date} · {diary.total_hours} {isThai ? 'ชั่วโมง' : 'hours'}</p></div><DashboardBadge tone={diary.status === 'approved' ? 'success' : diary.status === 'rejected' ? 'destructive' : 'warning'} label={formatDiaryStatus(diary.status, language)} /></div><div className="mt-4 space-y-3"><p className="whitespace-pre-wrap rounded-xl border border-border/70 bg-muted/30 px-4 py-3 text-sm leading-6 text-foreground">{diary.work_content}</p>{diary.problems ? <p className="rounded-xl border border-warning/20 bg-warning/10 px-4 py-3 text-sm leading-6 text-foreground"><span className="font-semibold">{isThai ? 'ปัญหา: ' : 'Problems: '}</span>{diary.problems}</p> : null}</div>{diary.status === 'pending' ? <div className="mt-4 grid gap-3 border-t border-border pt-4 xl:grid-cols-[minmax(0,1fr)_auto] xl:items-end"><DashboardTextarea label={isThai ? 'คำอธิบายการตรวจ' : 'Review note'} value={notes[diary.diary_id] ?? ''} onChange={(event) => setNotes((current) => ({ ...current, [diary.diary_id]: event.target.value }))} placeholder={isThai ? 'คำแนะนำหรือเหตุผลในการส่งแก้ไข' : 'Feedback or a reason for revision'} rows={3} /><div className="flex flex-wrap gap-2"><DashboardButton type="button" size="lg" disabled={busyId === diary.diary_id} onClick={() => void review(diary, 'approved')}><Check className="size-4" />{isThai ? 'อนุมัติ' : 'Approve'}</DashboardButton><DashboardButton type="button" variant="destructive" size="lg" disabled={busyId === diary.diary_id} onClick={() => void review(diary, 'rejected')}><X className="size-4" />{isThai ? 'ส่งแก้ไข' : 'Return'}</DashboardButton></div></div> : diary.review_note ? <p className="mt-4 border-t border-border pt-4 text-sm"><span className="font-semibold text-foreground">{isThai ? 'คำอธิบาย: ' : 'Review note: '}</span><span className="text-muted-foreground">{diary.review_note}</span></p> : null}</article>)}</div>}
      </AdvisorPanel>
    </div>
  )
}

export function AdvisorCoopVisitModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-coop-visit-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'การนิเทศงานสหกิจศึกษา' : 'Co-op Supervision Visits'} description={isThai ? 'รอบนิเทศและตารางจะแสดงเมื่อมีข้อมูลให้แสดงผล' : 'Visit rounds and schedules will appear when available.'} /><AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ข้อมูลที่มี' : 'Information'} /><AdvisorCapabilityNotice icon={Calendar} title={isThai ? 'ยังไม่มีตารางนิเทศ' : 'No visit schedule'} description={isThai ? `ยังไม่มีตารางนิเทศสำหรับนักศึกษาที่อยู่ในความดูแล ${students.length} คน` : `No visit schedule is available for ${students.length} supervised students.`} /></AdvisorPanel></div>
}

export function AdvisorExaminationModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  return <div id="advisor-examination-module" className="space-y-6"><AdvisorModuleHeader title={isThai ? 'การสอบและการประเมินผล' : 'Examination & Evaluation'} description={isThai ? 'ตารางสอบ คณะกรรมการ และคะแนนจะแสดงเมื่อมีข้อมูล' : 'Schedules, committees, and scores will appear when available.'} /><AdvisorPanel><AdvisorPanelTitle title={isThai ? 'ข้อมูลที่มี' : 'Information'} /><AdvisorCapabilityNotice icon={Award} title={isThai ? 'ยังไม่มีข้อมูลการสอบ' : 'No examination data'} description={isThai ? `ยังไม่มีข้อมูลการสอบสำหรับนักศึกษาที่อยู่ในความดูแล เอกสาร หรือการบันทึกคะแนนของอาจารย์ที่ปรึกษา ${students.length} คน` : `No examination information is available for ${students.length} supervised students.`} /></AdvisorPanel></div>
}
