'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Award, BarChart3, Calendar, Pencil, Plus, RefreshCw, Settings } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  DashboardSelect,
  DashboardTextarea,
  DataTable,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import type { AdvisorAssignmentDto, EligibleAdvisorStudentDto } from '@/src/services/api'
import {
  getB4ErrorMessage,
  getStaffExaminations,
  scheduleStaffExamination,
  updateStaffExamination,
  type ExaminationDto,
  type ExaminationStatus,
} from '@/src/services/phase2b-b4-api'

import {
  StaffEmptyModule,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'

function StaffCapabilityNotice({
  title,
  description,
  icon: Icon,
}: {
  title: string
  description: string
  icon: typeof Calendar
}) {
  return (
    <div className="rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-5">
      <div className="flex items-start gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15">
          <Icon className="size-5" />
        </span>
        <div>
          <DashboardBadge tone="warning" label="Capability notice" />
          <h3 className="mt-3 font-display text-lg font-bold text-foreground">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  )
}

const formatExaminationStatus = createEnumFormatter('examinationStatus')

function examinationStatusTone(status: ExaminationStatus) {
  if (status === 'completed') return 'success' as const
  if (status === 'cancelled') return 'destructive' as const
  return 'warning' as const
}

function toDateTimeLocal(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function StaffExaminationModule({
  eligibleStudents = [],
  assignments = [],
}: {
  eligibleStudents?: EligibleAdvisorStudentDto[]
  assignments?: AdvisorAssignmentDto[]
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [examinations, setExaminations] = useState<ExaminationDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [editing, setEditing] = useState<ExaminationDto | null>(null)
  const [busy, setBusy] = useState(false)
  const [internshipId, setInternshipId] = useState('')
  const [examDate, setExamDate] = useState('')
  const [location, setLocation] = useState('')
  const [examiners, setExaminers] = useState('')
  const [result, setResult] = useState('')
  const [grade, setGrade] = useState('')
  const [status, setStatus] = useState<ExaminationStatus>('scheduled')
  const [dateError, setDateError] = useState<string | undefined>()

  const placedStudents = useMemo(() => {
    const options = [
      ...eligibleStudents
        .filter((student) => student.internship_status === 'placed')
        .map((student) => ({
          internship_id: student.internship_id,
          student_name: student.student_name,
          student_code: student.student_code,
          company_name: student.company_name,
        })),
      ...assignments
        .filter((assignment) => assignment.internship_status === 'placed')
        .map((assignment) => ({
          internship_id: assignment.internship_id,
          student_name: assignment.student_name,
          student_code: assignment.student_code,
          company_name: assignment.company_name,
        })),
    ]
    return Array.from(
      new Map(options.map((option) => [option.internship_id, option])).values()
    )
  }, [assignments, eligibleStudents])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setExaminations(await getStaffExaminations())
    } catch (requestError) {
      setExaminations([])
      setError(getB4ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language])

  useEffect(() => {
    void load()
  }, [load])

  const resetForm = () => {
    setEditing(null)
    setInternshipId('')
    setExamDate('')
    setLocation('')
    setExaminers('')
    setResult('')
    setGrade('')
    setStatus('scheduled')
    setDateError(undefined)
  }

  const startEdit = (examination: ExaminationDto) => {
    setEditing(examination)
    setInternshipId(examination.internship_id)
    setExamDate(toDateTimeLocal(examination.exam_date))
    setLocation(examination.location ?? '')
    setExaminers(examination.examiners ?? '')
    setResult(examination.result ?? '')
    setGrade(examination.grade ?? '')
    setStatus(examination.status)
    setDateError(undefined)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)
    if (!examDate) {
      setDateError(isThai ? 'กรุณาระบุวันและเวลาสอบ' : 'Enter the examination date and time.')
      return
    }
    const timezoneAwareDate = new Date(examDate).toISOString()
    setBusy(true)
    try {
      if (editing) {
        await updateStaffExamination(editing.examination_id, {
          exam_date: timezoneAwareDate,
          location: location.trim() || null,
          examiners: examiners.trim() || null,
          result: result.trim() || null,
          grade: grade.trim() || null,
          status,
        })
        setFeedback({ tone: 'success', message: isThai ? 'อัปเดตข้อมูลการสอบเรียบร้อยแล้ว' : 'The examination was updated.' })
      } else {
        if (!internshipId) {
          setFeedback({ tone: 'error', message: isThai ? 'กรุณาเลือกนักศึกษาที่เข้าฝึกงานแล้ว' : 'Select a placed student.' })
          return
        }
        await scheduleStaffExamination({
          internship_id: internshipId,
          exam_date: timezoneAwareDate,
          location: location.trim() || null,
          examiners: examiners.trim() || null,
          result: result.trim() || null,
          grade: grade.trim() || null,
          status,
        })
        setFeedback({ tone: 'success', message: isThai ? 'กำหนดการสอบเรียบร้อยแล้ว' : 'The examination was scheduled.' })
      }
      resetForm()
      await load()
    } catch (requestError) {
      setFeedback({ tone: 'error', message: getB4ErrorMessage(requestError, language) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div id="staff-examination-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'การสอบและการจัดห้องสอบ' : 'Examinations & Room Planning'} description={isThai ? 'กำหนดตารางสอบ บันทึกผลและคะแนนจากข้อมูลฝึกงานจริง' : 'Schedule examinations and record results from live internship data.'} action={<DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void load()}><RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>} />
      {error ? <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? <div role={feedback.tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${feedback.tone === 'error' ? 'border-destructive/20 bg-destructive/10 text-destructive' : 'border-success/20 bg-success/10 text-success'}`}>{feedback.message}</div> : null}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(20rem,0.75fr)]">
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'ตารางการสอบ' : 'Examination schedule'} description={isThai ? 'ข้อมูลจาก /staffs/examinations และอัปเดตผลได้โดยตรง' : 'Loaded from /staffs/examinations with direct result updates.'} action={<Calendar className="size-5 text-primary" />} />
          {loading ? <div className="space-y-3" aria-label={isThai ? 'กำลังโหลด' : 'Loading'}>{[0, 1].map((item) => <div key={item} className="h-28 animate-pulse rounded-xl bg-muted/60" />)}</div> : examinations.length === 0 && !error ? <StaffEmptyModule compact title={isThai ? 'ยังไม่มีการสอบ' : 'No examinations yet'} description={isThai ? 'เลือกนักศึกษาและกำหนดการสอบจากแบบฟอร์มด้านข้าง' : 'Select a student and schedule an examination using the form beside this list.'} /> : <DataTable caption={isThai ? 'ตารางการสอบ' : 'Examination schedule'}><thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">{isThai ? 'กำหนดการสอบ' : 'Schedule'}</th><th className="px-4 py-3">{isThai ? 'ผล / คะแนน' : 'Result / grade'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead><tbody className="divide-y divide-border">{examinations.map((examination) => <tr key={examination.examination_id} className="bg-card align-top hover:bg-muted/25"><td className="px-4 py-4"><p className="font-semibold text-foreground">{examination.student_name}</p><p className="mt-1 text-xs text-muted-foreground">{examination.student_code} · {examination.company_name}</p></td><td className="px-4 py-4"><p className="text-foreground">{new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(examination.exam_date))}</p><p className="mt-1 text-xs text-muted-foreground">{examination.location || '—'}</p></td><td className="px-4 py-4 text-sm text-muted-foreground">{examination.result || '—'}<span className="ml-1 font-semibold text-foreground">{examination.grade || ''}</span></td><td className="px-4 py-4 text-right"><div className="flex flex-wrap justify-end gap-2"><DashboardBadge tone={examinationStatusTone(examination.status)} label={formatExaminationStatus(examination.status, language)} /><DashboardButton type="button" variant="ghost" size="sm" onClick={() => startEdit(examination)}><Pencil className="size-4" />{isThai ? 'แก้ไข' : 'Edit'}</DashboardButton></div></td></tr>)}</tbody></DataTable>}
        </StaffPanel>
        <StaffPanel>
          <StaffPanelTitle title={editing ? (isThai ? 'แก้ไขการสอบ' : 'Edit examination') : (isThai ? 'กำหนดการสอบ' : 'Schedule examination')} description={isThai ? 'วันและเวลาจะถูกส่งพร้อม timezone ตาม contract' : 'Date and time are sent with a timezone as required by the API.'} action={<Plus className="size-5 text-primary" />} />
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <DashboardSelect label={isThai ? 'นักศึกษา / ฝึกงาน' : 'Student / internship'} value={internshipId} onChange={(event) => setInternshipId(event.target.value)} disabled={Boolean(editing)} size="lg"><option value="">{isThai ? 'เลือกนักศึกษาที่เข้าฝึกงานแล้ว' : 'Select a placed student'}</option>{placedStudents.map((student) => <option key={student.internship_id} value={student.internship_id}>{student.student_name} · {student.student_code} · {student.company_name}</option>)}</DashboardSelect>
            <DashboardInput label={isThai ? 'วันและเวลาสอบ' : 'Examination date and time'} type="datetime-local" value={examDate} onChange={(event) => { setExamDate(event.target.value); setDateError(undefined) }} error={dateError} size="lg" />
            <DashboardInput label={isThai ? 'สถานที่' : 'Location'} value={location} onChange={(event) => setLocation(event.target.value)} size="lg" />
            <DashboardTextarea label={isThai ? 'คณะกรรมการ' : 'Examiners'} value={examiners} onChange={(event) => setExaminers(event.target.value)} rows={3} />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><DashboardInput label={isThai ? 'ผลการสอบ' : 'Result'} value={result} onChange={(event) => setResult(event.target.value)} size="lg" /><DashboardInput label={isThai ? 'เกรด' : 'Grade'} value={grade} onChange={(event) => setGrade(event.target.value)} size="lg" /></div>
            <DashboardSelect label={isThai ? 'สถานะ' : 'Status'} value={status} onChange={(event) => setStatus(event.target.value as ExaminationStatus)} size="lg"><option value="scheduled">{formatExaminationStatus('scheduled', language)}</option><option value="completed">{formatExaminationStatus('completed', language)}</option><option value="cancelled">{formatExaminationStatus('cancelled', language)}</option></DashboardSelect>
            <div className="flex flex-wrap gap-2"><DashboardButton type="submit" size="lg" disabled={busy}><Plus className="size-4" />{busy ? (isThai ? 'กำลังบันทึก…' : 'Saving…') : editing ? (isThai ? 'บันทึกการแก้ไข' : 'Save changes') : (isThai ? 'กำหนดการสอบ' : 'Schedule examination')}</DashboardButton>{editing ? <DashboardButton type="button" variant="outline" size="lg" onClick={resetForm}>{isThai ? 'ยกเลิก' : 'Cancel'}</DashboardButton> : null}</div>
          </form>
        </StaffPanel>
      </div>
    </div>
  )
}

export function StaffEvaluationModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-evaluation-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'การประเมินผลการฝึกงาน' : 'Workplace Evaluation'} description={isThai ? 'รอบประเมินและผลคะแนนจะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Evaluation cycles and results will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={Award} title={isThai ? 'ยังไม่มีผลการประเมิน' : 'No evaluation records'} description={isThai ? 'backend ยังไม่มี endpoint สำหรับรอบประเมิน ผู้สมัคร หรือคะแนนของนักศึกษา' : 'The backend does not expose evaluation cycles, candidates, or scores.'} />
      </StaffPanel>
    </div>
  )
}

export function StaffReportsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-reports-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'รายงานและการส่งออกข้อมูล' : 'Reports & Exports'} description={isThai ? 'รายงานเฉพาะเจ้าหน้าที่จะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Staff-specific reports will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={BarChart3} title={isThai ? 'ยังไม่มีรายงานสำหรับเจ้าหน้าที่' : 'No staff reports'} description={isThai ? 'สถิติสาธารณะไม่ถูกใช้แทนรายงานสำหรับเจ้าหน้าที่ และไม่มีไฟล์ส่งออกจำลอง' : 'Public statistics are not substituted for staff reports, and no mock export is generated.'} />
      </StaffPanel>
    </div>
  )
}

export function StaffSettingsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-settings-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'การตั้งค่าระบบ' : 'System Settings'} description={isThai ? 'การตั้งค่าเฉพาะเจ้าหน้าที่จะแสดงเมื่อมี endpoint ที่ตรวจสอบข้อมูลได้' : 'Staff-scoped settings will appear when a verified endpoint is available.'} />
      <StaffPanel>
        <StaffPanelTitle title={isThai ? 'ความพร้อมของข้อมูล' : 'Data availability'} />
        <StaffCapabilityNotice icon={Settings} title={isThai ? 'ยังไม่มีข้อมูลตั้งค่าระบบ' : 'System configuration is unavailable'} description={isThai ? 'backend ยังไม่มี endpoint สำหรับอ่านหรือบันทึกค่าตั้งค่า และไม่มีค่าตั้งต้นจากต้นแบบ' : 'The backend does not expose staff configuration reads or writes, and no prototype defaults are applied.'} />
      </StaffPanel>
    </div>
  )
}
