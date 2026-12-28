'use client'

// Staff give students an advisor (R12, R36). docs/ui-guide.html p-assign and the staff table.
// Changing an advisor is not drawn in the guide; its button and dialog are Night's (R37).
import { useId, useState } from 'react'
import axios from 'axios'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  assignAdvisor,
  type ActiveAdvisorDto,
  type AdvisorAssignmentDto,
  type EligibleAdvisorStudentDto,
} from '@/src/services/api'

import { refusalText } from '../application-status'
import { field, filled, outline, table } from './guide-styles'
import { StaffEndpointError } from './staff-module-primitives'

const TEXT = {
  th: {
    crumb: 'ที่ฝึกและพี่เลี้ยง /',
    title: 'มอบหมายอาจารย์ที่ปรึกษา',
    code: 'รหัส',
    name: 'ชื่อ',
    company: 'สถานประกอบการ',
    advisor: 'อาจารย์',
    selected: (n: number) => `เลือก ${n} รายการ`,
    assignThem: 'มอบหมายอาจารย์',
    pickRow: (name: string) => `เลือก ${name}`,
    pickAll: 'เลือกทุกคนที่ยังไม่มีอาจารย์',
    none: '-',
    empty: 'ยังไม่มีนักศึกษาที่มีที่ฝึก',
    several: (n: number) => `${n} คน`,
    full: 'เต็ม',
    people: (n: number) => `${n} คน`,
    noAdvisor: 'ยังไม่มีอาจารย์ที่ปรึกษาที่ใช้งานอยู่',
    assign: 'มอบหมาย',
    saving: 'กำลังบันทึก…',
    saved: 'มอบหมายอาจารย์ที่ปรึกษาแล้ว',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    conflict: 'ข้อมูลเปลี่ยนไปแล้ว รายการถูกโหลดใหม่ กรุณาตรวจอีกครั้ง',
    quotaTitle: 'อาจารย์ครบโควตา',
    quotaBody: (advisor: string, has: number, quota: number, after: number) =>
      `${advisor} ดูแล ${has} คน ${has === quota ? 'เท่าโควตา' : 'โควตา'} ${quota} คน มอบหมายต่อจะเป็น ${after} คน`,
    other: 'เลือกคนอื่น',
    anyway: 'มอบหมายต่อ',
    close: 'ปิด',
    change: 'เปลี่ยน',
    changeOf: (name: string) => ` อาจารย์ของ ${name}`,
    changeTitle: 'เปลี่ยนอาจารย์ที่ปรึกษา',
    changeBody: (student: string, advisor: string) => `${student} · ปัจจุบัน ${advisor}`,
    newAdvisor: 'อาจารย์คนใหม่',
    choose: 'เลือกอาจารย์',
    reason: 'เหตุผล',
    cancel: 'ยกเลิก',
    confirmChange: 'เปลี่ยนอาจารย์',
  },
  en: {
    crumb: 'Placements /',
    title: 'Assign an advisor',
    code: 'ID',
    name: 'Name',
    company: 'Company',
    advisor: 'Advisor',
    selected: (n: number) => `${n} selected`,
    assignThem: 'Assign an advisor',
    pickRow: (name: string) => `Select ${name}`,
    pickAll: 'Select everyone without an advisor',
    none: '-',
    empty: 'No student has a placement yet',
    several: (n: number) => `${n} students`,
    full: 'full',
    people: (n: number) => `${n} students`,
    noAdvisor: 'No active advisor yet',
    assign: 'Assign',
    saving: 'Saving…',
    saved: 'Advisor assigned',
    failed: 'That did not work. Please try again',
    conflict: 'The data changed and the list was reloaded. Please check again',
    quotaTitle: 'Advisor at quota',
    quotaBody: (advisor: string, has: number, quota: number, after: number) =>
      `${advisor} has ${has}, ${has === quota ? 'equal to' : 'against'} a quota of ${quota}. Assigning makes ${after}`,
    other: 'Choose another',
    anyway: 'Assign anyway',
    close: 'Close',
    change: 'Change',
    changeOf: (name: string) => ` the advisor of ${name}`,
    changeTitle: 'Change the advisor',
    changeBody: (student: string, advisor: string) => `${student} · now ${advisor}`,
    newAdvisor: 'New advisor',
    choose: 'Choose an advisor',
    reason: 'Reason',
    cancel: 'Cancel',
    confirmChange: 'Change advisor',
  },
}

type Row = {
  student_id: number
  student_code: string | null
  student_name: string
  company_name: string
  assignment: AdvisorAssignmentDto | null
}

type OverQuota = { student_count: number; quota: number; adding: number }

function overQuota(failure: unknown): OverQuota | null {
  if (!axios.isAxiosError(failure)) return null
  const detail = (failure.response?.data as { detail?: Partial<OverQuota> & { code?: string } } | undefined)?.detail
  return detail?.code === 'over_quota' ? (detail as OverQuota) : null
}

export function StaffAdvisors({
  students,
  assignments,
  advisors,
  error,
  onChanged,
  onChangeAdvisor,
}: {
  /** Students with a placement and no advisor. */
  students: EligibleAdvisorStudentDto[]
  assignments: AdvisorAssignmentDto[]
  advisors: ActiveAdvisorDto[]
  error?: string
  onChanged: () => Promise<void> | void
  onChangeAdvisor: (
    assignmentId: string,
    advisorId: string,
    reason: string,
    overQuotaConfirmed: boolean
  ) => Promise<void>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const groupName = useId()
  const [picked, setPicked] = useState<number[]>([])
  const [assigning, setAssigning] = useState(false)
  const [advisorId, setAdvisorId] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [quota, setQuota] = useState<OverQuota | null>(null)
  const [changing, setChanging] = useState<AdvisorAssignmentDto | null>(null)

  const rows: Row[] = [
    ...students.map((student) => ({ ...student, assignment: null })),
    ...assignments.map((assignment) => ({ ...assignment, assignment })),
  ]
  const chosen = students.filter((student) => picked.includes(student.student_id))
  const advisor = advisors.find((item) => item.advisor_id === advisorId)

  const close = () => {
    setAssigning(false)
    setAdvisorId('')
    setQuota(null)
  }

  const assign = async (confirmed: boolean) => {
    setBusy(true)
    setProblem(null)
    setQuota(null)
    try {
      await assignAdvisor(chosen.map((student) => student.student_id), advisorId, confirmed)
      dashboardToast(t.saved)
      setPicked([])
      close()
      await onChanged()
    } catch (failure) {
      const over = overQuota(failure)
      if (over) setQuota(over)
      else {
        const conflict = axios.isAxiosError(failure) && failure.response?.status === 409
        setProblem(conflict ? t.conflict : t.failed)
        if (conflict) {
          close()
          await onChanged()
        }
      }
    }
    setBusy(false)
  }

  if (error) return <StaffEndpointError message={error} />

  return (
    <div id="staff-advisors-module">
      <p className="text-xs text-muted-foreground">{t.crumb}</p>
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{t.title}</h2>
      {problem ? (
        <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}

      <div className="rounded-[14px] border border-border bg-card p-4">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <>
            {chosen.length > 0 ? (
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
                <strong>{t.selected(chosen.length)}</strong>
                <button type="button" className={filled} onClick={() => setAssigning(true)}>
                  {t.assignThem}
                </button>
              </div>
            ) : null}
            <div className="relative overflow-x-auto">
              <table className={cn(table, '[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap')}>
                <thead>
                  <tr>
                    <th className="w-11">
                      <input
                        type="checkbox"
                        aria-label={t.pickAll}
                        checked={students.length > 0 && chosen.length === students.length}
                        disabled={students.length === 0}
                        onChange={(event) => setPicked(event.target.checked ? students.map((s) => s.student_id) : [])}
                        className="size-4 pointer-coarse:size-6"
                      />
                    </th>
                    <th>{t.code}</th>
                    <th>{t.name}</th>
                    <th>{t.company}</th>
                    <th>{t.advisor}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.student_id}>
                      <td>
                        {row.assignment ? null : (
                          <input
                            type="checkbox"
                            aria-label={t.pickRow(row.student_name)}
                            checked={picked.includes(row.student_id)}
                            onChange={(event) =>
                              setPicked((current) =>
                                event.target.checked
                                  ? [...current, row.student_id]
                                  : current.filter((id) => id !== row.student_id)
                              )
                            }
                            className="size-4 pointer-coarse:size-6"
                          />
                        )}
                      </td>
                      <td className="whitespace-nowrap">{row.student_code ?? row.student_id}</td>
                      <td>{row.student_name}</td>
                      <td>{row.company_name || t.none}</td>
                      <td>
                        {row.assignment ? (
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            {row.assignment.advisor_name}
                            <button type="button" className={outline} onClick={() => setChanging(row.assignment)}>
                              {t.change}
                              <span className="sr-only">{t.changeOf(row.student_name)}</span>
                            </button>
                          </span>
                        ) : (
                          t.none
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {assigning && chosen.length > 0 ? (
        <form
          aria-label={t.title}
          onSubmit={(event) => {
            event.preventDefault()
            void assign(false)
          }}
          className="mt-4 max-w-[560px] rounded-[14px] border border-border bg-card p-4"
        >
          <p className="mb-1.5 text-[13px] text-muted-foreground">
            {chosen.length === 1 ? `${chosen[0].student_name} · ${chosen[0].company_name}` : t.several(chosen.length)}
          </p>
          {advisors.length === 0 ? <p className="text-sm text-muted-foreground">{t.noAdvisor}</p> : null}
          {advisors.map((item) => {
            const full = item.quota !== null && item.student_count >= item.quota
            return (
              <label
                key={item.advisor_id}
                className="flex min-h-11 items-center justify-between gap-2 border-t border-border py-2 text-sm"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name={groupName}
                    value={item.advisor_id}
                    checked={advisorId === item.advisor_id}
                    onChange={() => setAdvisorId(item.advisor_id)}
                  />
                  {item.advisor_name}
                </span>
                <span className={full ? 'text-[13px] font-semibold text-destructive' : 'text-[13px] text-muted-foreground'}>
                  {item.quota === null ? t.people(item.student_count) : `${item.student_count} / ${item.quota}`}
                  {full ? ` ${t.full}` : ''}
                </span>
              </label>
            )
          })}
          <div className="mt-3 flex justify-end">
            <button type="submit" disabled={busy || !advisor} className={filled}>
              {busy ? t.saving : t.assign}
            </button>
          </div>
        </form>
      ) : null}

      <QuotaBox
        over={quota}
        advisor={advisor?.advisor_name ?? ''}
        busy={busy}
        onOther={() => {
          setQuota(null)
          setAdvisorId('')
        }}
        onAnyway={() => void assign(true)}
        onClose={() => setQuota(null)}
      />

      {changing ? (
        <ChangeAdvisor
          assignment={changing}
          advisors={advisors.filter((item) => item.advisor_id !== changing.advisor_id)}
          onClose={() => setChanging(null)}
          onConfirm={async (id, reason, confirmed) => {
            await onChangeAdvisor(changing.assignment_id, id, reason, confirmed)
            setChanging(null)
            dashboardToast(t.saved)
            await onChanged()
          }}
          onFailed={onChanged}
        />
      ) : null}
    </div>
  )
}

function ChangeAdvisor({
  assignment,
  advisors,
  onClose,
  onConfirm,
  onFailed,
}: {
  assignment: AdvisorAssignmentDto
  advisors: ActiveAdvisorDto[]
  onClose: () => void
  onConfirm: (advisorId: string, reason: string, overQuotaConfirmed: boolean) => Promise<void>
  onFailed: () => Promise<void> | void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [advisorId, setAdvisorId] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [quota, setQuota] = useState<OverQuota | null>(null)

  const confirm = async (overQuotaConfirmed: boolean) => {
    setBusy(true)
    setProblem(null)
    setQuota(null)
    try {
      await onConfirm(advisorId, reason.trim(), overQuotaConfirmed)
      return
    } catch (failure) {
      const over = overQuota(failure)
      if (over) setQuota(over)
      else {
        const conflict = axios.isAxiosError(failure) && failure.response?.status === 409
        setProblem(refusalText(failure, language, conflict ? t.conflict : t.failed))
        await onFailed()
      }
    }
    setBusy(false)
  }

  if (quota) {
    return (
      <QuotaBox
        over={quota}
        advisor={advisors.find((item) => item.advisor_id === advisorId)?.advisor_name ?? ''}
        busy={false}
        onOther={() => {
          setQuota(null)
          setAdvisorId('')
          setBusy(false)
        }}
        onAnyway={() => void confirm(true)}
        onClose={() => {
          setQuota(null)
          setBusy(false)
        }}
      />
    )
  }

  return (
    <DashboardDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t.changeTitle}
      description={t.changeBody(assignment.student_name, assignment.advisor_name)}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" className={outline} onClick={onClose}>
            {t.cancel}
          </button>
          <button
            type="button"
            className={filled}
            disabled={busy || !advisorId || !reason.trim()}
            onClick={() => void confirm(false)}
          >
            {busy ? t.saving : t.confirmChange}
          </button>
        </>
      }
    >
      {problem ? (
        <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      <label className="block text-sm font-semibold">
        {t.newAdvisor}
        <select value={advisorId} onChange={(event) => setAdvisorId(event.target.value)} className={field}>
          <option value="">{t.choose}</option>
          {advisors.map((item) => (
            <option key={item.advisor_id} value={item.advisor_id}>
              {item.advisor_name} ·{' '}
              {item.quota === null ? t.people(item.student_count) : `${item.student_count} / ${item.quota}`}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 block text-sm font-semibold">
        {t.reason}
        <textarea
          value={reason}
          maxLength={500}
          rows={3}
          onChange={(event) => setReason(event.target.value)}
          className={field}
        />
      </label>
    </DashboardDialog>
  )
}

/** Guide p-assign, "อาจารย์ครบโควตา". */
function QuotaBox({
  over,
  advisor,
  busy,
  onOther,
  onAnyway,
  onClose,
}: {
  over: OverQuota | null
  advisor: string
  busy: boolean
  onOther: () => void
  onAnyway: () => void
  onClose: () => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]

  return (
    <DashboardDialog
      open={over !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t.quotaTitle}
      description={over ? t.quotaBody(advisor, over.student_count, over.quota, over.student_count + over.adding) : ''}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" className={outline} onClick={onOther}>
            {t.other}
          </button>
          <button type="button" className={filled} disabled={busy} onClick={onAnyway}>
            {t.anyway}
          </button>
        </>
      }
    >
      {null}
    </DashboardDialog>
  )
}
