'use client'

// The advisor's co-op visits (R10, R12, R40). The guide draws the table; the rest follows the sketches Night approved.
import { useState, type FormEvent, type ReactNode } from 'react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { visitsApi, type AdvisorRound, type AdvisorStudentVisits, type AdvisorVisit } from '@/src/services/visits-api'

import { refusalText } from '../application-status'
import { LoadNotice, useLoaded } from '../document-tools'
import { field, filled, outline, table } from '../staff/guide-styles'
import { VisitBadge, bangkok, dayText, visitState, visitText, visitTime } from '../visit-shared'
import { WeekPage, weekRange, type Language } from '../week-shared'
import { AdvisorVisitReport } from './advisor-visit-report'

const TEXT = {
  th: {
    title: 'การนิเทศ',
    student: 'นักศึกษา',
    none: 'ยังไม่มีนักศึกษาที่ยืนยันที่ฝึก',
    schedule: 'นัดนิเทศ',
    edit: (round: number) => `แก้นัดรอบที่ ${round}`,
    round: 'รอบ',
    date: 'วันที่',
    time: 'เวลา',
    place: 'สถานที่หรือลิงก์ออนไลน์',
    outside: (round: number, span: string) => `อยู่นอกช่วงรอบที่ ${round} (${span})`,
    outsideReason: 'เหตุผลที่นัดนอกช่วง',
    mailed: 'นักศึกษาและพี่เลี้ยงจะได้อีเมล',
    needAll: 'กรุณากรอกวันที่ เวลา และสถานที่',
    needNewTime: 'เลือกวันหรือเวลาใหม่',
    needReason: 'กรุณาระบุเหตุผล',
    save: 'บันทึกนัด',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    saved: 'บันทึกนัดแล้ว',
    mailFailed: 'บันทึกแล้ว แต่ส่งอีเมลแจ้งไม่สำเร็จ',
    cancelVisit: 'ยกเลิกนัด',
    cancelTitle: (round: number) => `ยกเลิกนัดรอบที่ ${round}`,
    cancelNote: 'นักศึกษาและพี่เลี้ยงจะได้อีเมลว่านัดถูกยกเลิก (ไม่ส่งเหตุผล)',
    cancelled: 'ยกเลิกนัดแล้ว',
    reason: 'เหตุผล',
    change: 'แก้นัด',
    write: 'เขียนรายงาน',
    readReport: 'กดเพื่อดูรายงาน',
    asked: 'นักศึกษาขอเลื่อน',
    keep: 'ใช้วันเดิม',
    pick: 'เลือกวันใหม่',
    kept: 'ใช้วันเดิมแล้ว',
    seen: 'นักศึกษารับทราบแล้ว',
    moved: 'วันนัดอยู่นอกช่วงฝึก',
    reopened: 'เจ้าหน้าที่ภาควิชาเปิดรายงานให้แก้ แก้แล้วส่งอีกครั้ง',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: 'Visits',
    student: 'Student',
    none: 'No student has confirmed a placement yet',
    schedule: 'Schedule a visit',
    edit: (round: number) => `Change the round ${round} visit`,
    round: 'Round',
    date: 'Date',
    time: 'Time',
    place: 'Place or online link',
    outside: (round: number, span: string) => `Outside the round ${round} window (${span})`,
    outsideReason: 'Why outside the window',
    mailed: 'The student and the mentor get an email',
    needAll: 'Please give the date, the time and the place',
    needNewTime: 'Choose a different date or time',
    needReason: 'Please give a reason',
    save: 'Save the visit',
    cancel: 'Cancel',
    close: 'Close',
    saved: 'Visit saved',
    mailFailed: 'Saved, but the email could not be sent',
    cancelVisit: 'Cancel visit',
    cancelTitle: (round: number) => `Cancel the round ${round} visit`,
    cancelNote: 'The student and the mentor get an email that it is cancelled (without the reason)',
    cancelled: 'Visit cancelled',
    reason: 'Reason',
    change: 'Change',
    write: 'Write report',
    readReport: 'Tap to read the report',
    asked: 'The student asked for another date',
    keep: 'Keep the date',
    pick: 'Choose a new date',
    kept: 'Date kept',
    seen: 'Seen by the student',
    moved: 'The date is outside the internship',
    reopened: 'Department staff reopened this report. Correct it and send it again',
    failed: 'That did not work. Please try again',
  },
}

interface Scheduling {
  /** Empty for a new appointment. */
  student?: AdvisorStudentVisits
  round?: AdvisorRound
  /** True after "choose a new date": only the place changing would leave the request open. */
  mustMove?: boolean
}

/** The round a student can be given next: 2 only once 1 is booked. */
const nextRound = (student: AdvisorStudentVisits) =>
  !student.rounds[0]?.visit ? student.rounds[0] : !student.rounds[1]?.visit ? student.rounds[1] : undefined

const linkButton =
  'min-h-6 rounded text-left text-primary-text underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11'

export function AdvisorVisitsModule() {
  const { language } = useLanguage()
  const t = TEXT[language]
  // A new key after a report drops the old list: reopening from it would save old text over the draft.
  const [listKey, setListKey] = useState(0)
  const { data, failed, reload } = useLoaded(visitsApi.advisorVisits, String(listKey))
  const [now] = useState(() => Date.now())
  const [picked, setPicked] = useState('')
  const [reporting, setReporting] = useState<{ student: AdvisorStudentVisits; visit: AdvisorVisit } | null>(null)
  const [scheduling, setScheduling] = useState<Scheduling | null>(null)
  const [cancelling, setCancelling] = useState<AdvisorVisit | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const student = data?.find((row) => row.internship_id === picked)
  const crumb = (label: string, back: () => void) => (
    <button type="button" onClick={back} className="underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
      {label}
    </button>
  )

  if (reporting) {
    return (
      <AdvisorVisitReport
        key={reporting.visit.visit_id}
        studentName={reporting.student.student_name}
        visit={reporting.visit}
        crumb={crumb(t.title, () => {
          setReporting(null)
          setListKey((key) => key + 1)
        })}
      />
    )
  }

  const keepDate = async (visit: AdvisorVisit) => {
    setProblem(null)
    try {
      await visitsApi.keepDate(visit.visit_id, visit.updated_at)
      dashboardToast(t.kept)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    reload()
  }

  const open = data?.some((row) => row.writable && nextRound(row))

  return (
    <WeekPage
      id="advisor-visits-module"
      crumb={student ? crumb(t.title, () => setPicked('')) : t.title}
      title={student ? student.student_name : t.title}
    >
      {!data ? (
        <LoadNotice failed={failed} onRetry={reload} />
      ) : student ? (
        <>
          <p className="mb-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {[
              student.company_name,
              student.start_date && student.end_date
                ? `${dayText(student.start_date, language)} – ${dayText(student.end_date, language)}`
                : null,
              student.student_email,
              student.student_phone,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {problem ? (
            <p role="alert" className="mb-2 text-[13px] text-destructive">
              {problem}
            </p>
          ) : null}
          {student.rounds.map((round) => (
            <RoundCard
              key={round.round_no}
              student={student}
              round={round}
              now={now}
              onReport={(visit) => setReporting({ student, visit })}
              onChange={(mustMove) => setScheduling({ student, round, mustMove })}
              onCancel={setCancelling}
              onKeep={(visit) => void keepDate(visit)}
            />
          ))}
        </>
      ) : (
        <>
          {!data.length ? (
            <p className="text-sm text-muted-foreground">{t.none}</p>
          ) : (
            <div tabIndex={0} role="region" aria-label={t.title} className="overflow-x-auto">
              <table className={table}>
                <thead>
                  <tr>
                    <th>{t.student}</th>
                    <th>{t.round} 1</th>
                    <th>{t.round} 2</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row) => (
                    <tr key={row.internship_id}>
                      <td>
                        <button type="button" onClick={() => setPicked(row.internship_id)} className={linkButton}>
                          {row.student_name}
                        </button>
                      </td>
                      {row.rounds.map((round) => (
                        <td key={round.round_no}>
                          {round.round_no === 2 && !row.rounds[0]?.visit && !round.visit ? (
                            '–'
                          ) : (
                            <VisitBadge visit={round.visit} now={now} language={language} short />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-3 flex justify-end">
            <button type="button" disabled={!open} onClick={() => setScheduling({})} className={filled}>
              {t.schedule}
            </button>
          </div>
        </>
      )}
      {scheduling && data ? (
        <ScheduleDialog
          students={data.filter((row) => row.writable && nextRound(row))}
          editing={scheduling}
          onClose={() => setScheduling(null)}
          onSaved={() => {
            setScheduling(null)
            reload()
          }}
          onStale={reload}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          visit={cancelling}
          now={now}
          onClose={() => setCancelling(null)}
          onDone={() => {
            setCancelling(null)
            reload()
          }}
          onStale={reload}
        />
      ) : null}
    </WeekPage>
  )
}

function RoundCard({
  student,
  round,
  now,
  onReport,
  onChange,
  onCancel,
  onKeep,
}: {
  student: AdvisorStudentVisits
  round: AdvisorRound
  now: number
  onReport: (visit: AdvisorVisit) => void
  onChange: (mustMove: boolean) => void
  onCancel: (visit: AdvisorVisit) => void
  onKeep: (visit: AdvisorVisit) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const label = visitText(language).round(round.round_no)
  const { visit } = round

  const card = (content: ReactNode) => (
    <section aria-label={label} className="mb-2 rounded-[14px] border border-border p-3.5 text-sm">
      {content}
    </section>
  )
  const heading = (
    <span className="flex items-center justify-between gap-2">
      <span>
        <strong>{label}</strong>
        {visit ? ` · ${visitTime(visit.visit_at, language)}` : ''}
      </span>
      <VisitBadge visit={visit} now={now} language={language} />
    </span>
  )

  if (!visit) return card(heading)

  if (visit.status === 'completed') {
    return card(
      <button type="button" onClick={() => onReport(visit)} className="block w-full rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {heading}
        <span className="mt-1 block text-[13px] text-muted-foreground">{t.readReport}</span>
      </button>
    )
  }

  const reopened = visit.submitted_at !== null
  const asked = !reopened && visit.reschedule_requested_at !== null && visit.reschedule_answered_at === null
  const moved = visit.waiting_new_date && !asked
  // A closed placement, or a report that was once sent, leaves only the report.
  const editable = student.writable && !reopened
  const facts = reopened
    ? [t.reopened]
    : [
        visit.location,
        visit.acknowledged_at && !visit.waiting_new_date && visitState(visit, now) === 'booked' ? t.seen : null,
        moved ? t.moved : null,
      ]

  const write = (primary: boolean) => (
    <button type="button" onClick={() => onReport(visit)} className={primary ? filled : outline}>
      {t.write}
    </button>
  )

  return card(
    <>
      {heading}
      <p className="mt-1 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">{facts.filter(Boolean).join(' · ')}</p>
      {asked && editable ? (
        <div className="mt-2 rounded-[14px] border border-border bg-muted p-3">
          <p className="font-semibold">{t.asked}</p>
          <p className="mt-1 whitespace-pre-wrap text-[13px] text-muted-foreground [overflow-wrap:anywhere]">{visit.reschedule_reason}</p>
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => onKeep(visit)} className={outline}>
              {t.keep}
            </button>
            <button type="button" onClick={() => onChange(true)} className={filled}>
              {t.pick}
            </button>
          </div>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {editable ? (
          <>
            <button type="button" onClick={() => onCancel(visit)} className={outline}>
              {t.cancelVisit}
            </button>
            <button type="button" onClick={() => onChange(false)} className={moved ? filled : outline}>
              {t.change}
            </button>
            {moved ? null : write(!asked)}
          </>
        ) : (
          write(true)
        )}
      </div>
    </>
  )
}

function ScheduleDialog({
  students,
  editing,
  onClose,
  onSaved,
  onStale,
}: {
  students: AdvisorStudentVisits[]
  editing: Scheduling
  onClose: () => void
  onSaved: () => void
  onStale: () => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const visit = editing.round?.visit ?? null
  const [savedDay, savedTime] = visit ? bangkok(visit.visit_at) : ['', '']
  const [studentId, setStudentId] = useState(editing.student?.internship_id ?? students[0]?.internship_id ?? '')
  const [day, setDay] = useState(savedDay)
  const [time, setTime] = useState(savedTime)
  const [place, setPlace] = useState(visit?.location ?? '')
  const [reason, setReason] = useState(visit?.outside_window_reason ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now] = useState(() => Date.now())

  const student = editing.student ?? students.find((row) => row.internship_id === studentId)
  const round = editing.round ?? (student ? nextRound(student) : undefined)
  const starts = round?.window_starts_on
  const ends = round?.window_ends_on
  const outside = Boolean(day && starts && ends && (day < starts || day > ends))
  const past = Boolean(day && time) && Date.parse(`${day}T${time}:00+07:00`) <= now

  const typed = (change: (value: string) => void) => (value: string) => {
    change(value)
    setProblem(null)
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!student || !round) return
    if (!day || !time || !place.trim()) return setProblem(t.needAll)
    if (editing.mustMove && day === savedDay && time === savedTime) return setProblem(t.needNewTime)
    if (outside && !reason.trim()) return setProblem(t.needReason)
    setBusy(true)
    const body = {
      visit_at: `${day}T${time}:00+07:00`,
      location: place.trim(),
      ...(outside ? { outside_window_reason: reason.trim() } : {}),
    }
    try {
      const saved = visit
        ? await visitsApi.change(visit.visit_id, { ...body, updated_at: visit.updated_at })
        : await visitsApi.schedule(student.internship_id, round.round_no, body)
      dashboardToast(saved.email_failed ? t.mailFailed : t.saved, saved.email_failed ? 'error' : 'success')
      onSaved()
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
      onStale()
      setBusy(false)
    }
  }

  return (
    <DashboardDialog
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={visit ? t.edit(round?.round_no ?? 1) : t.schedule}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" onClick={onClose} className={outline}>
            {t.cancel}
          </button>
          <button type="submit" form="schedule-visit" disabled={busy} className={filled}>
            {t.save}
          </button>
        </>
      }
    >
      <form id="schedule-visit" onSubmit={save} noValidate className="space-y-2.5 text-sm font-medium">
        {visit ? null : (
          <>
            <label className="block">
              {t.student}
              <select
                value={studentId}
                onChange={(event) => {
                  setStudentId(event.target.value)
                  setReason('')
                  setProblem(null)
                }}
                className={field}
              >
                {students.map((row) => (
                  <option key={row.internship_id} value={row.internship_id}>
                    {row.student_name} · {row.company_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              {t.round}
              <select value={round?.round_no ?? ''} onChange={() => {}} className={field}>
                {round ? <option value={round.round_no}>{visitText(language).round(round.round_no)}</option> : null}
              </select>
            </label>
          </>
        )}
        <div>
          <label className="block">
            {t.date}
            <input
              type="date"
              value={day}
              onChange={(event) => {
                typed(setDay)(event.target.value)
                // A reason belongs to the date it was written for.
                setReason('')
              }}
              className={field}
            />
          </label>
          <p className="mt-1 min-h-5 text-[13px] font-normal text-muted-foreground">{day ? dayText(day, language) : ''}</p>
        </div>
        <label className="block">
          {t.time}
          <input type="time" value={time} onChange={(event) => typed(setTime)(event.target.value)} className={field} />
        </label>
        <label className="block">
          {t.place}
          <input maxLength={500} value={place} onChange={(event) => typed(setPlace)(event.target.value)} className={field} />
        </label>
        {outside && round ? (
          <>
            <p className="inline-block rounded-full bg-warning-bg px-2.5 text-[13px] font-semibold text-warning">
              {t.outside(round.round_no, windowText(starts!, ends!, language))}
            </p>
            <label className="block">
              {t.outsideReason}
              <textarea rows={2} maxLength={500} value={reason} onChange={(event) => typed(setReason)(event.target.value)} className={field} />
            </label>
          </>
        ) : null}
        {past ? null : <p className="text-[13px] font-normal text-muted-foreground">{t.mailed}</p>}
        {problem ? (
          <p role="alert" className="text-[13px] font-normal text-destructive">
            {problem}
          </p>
        ) : null}
      </form>
    </DashboardDialog>
  )
}

/** "5 – 31 ม.ค. 2570"; a window across the new year names both years. */
const windowText = (first: string, last: string, language: Language) =>
  first.slice(0, 4) === last.slice(0, 4)
    ? `${weekRange(first, last, language)} ${language === 'th' ? Number(last.slice(0, 4)) + 543 : last.slice(0, 4)}`
    : `${dayText(first, language)} – ${dayText(last, language)}`

function CancelDialog({
  visit,
  now,
  onClose,
  onDone,
  onStale,
}: {
  visit: AdvisorVisit
  now: number
  onClose: () => void
  onDone: () => void
  onStale: () => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const cancel = async (event: FormEvent) => {
    event.preventDefault()
    if (!reason.trim()) return setProblem(t.needReason)
    setBusy(true)
    try {
      const saved = await visitsApi.cancel(visit.visit_id, reason.trim(), visit.updated_at)
      dashboardToast(saved.email_failed ? t.mailFailed : t.cancelled, saved.email_failed ? 'error' : 'success')
      onDone()
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
      onStale()
      setBusy(false)
    }
  }

  return (
    <DashboardDialog
      open
      onOpenChange={(open) => (open ? null : onClose())}
      title={t.cancelTitle(visit.round_no)}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" onClick={onClose} className={outline}>
            {t.close}
          </button>
          <button type="submit" form="cancel-visit" disabled={busy} className={filled}>
            {t.cancelVisit}
          </button>
        </>
      }
    >
      <form id="cancel-visit" onSubmit={cancel} noValidate>
        <label className="block text-sm font-medium">
          {t.reason}
          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setProblem(null)
            }}
            className={field}
          />
        </label>
        {Date.parse(visit.visit_at) > now ? <p className="mt-1 text-[13px] text-muted-foreground">{t.cancelNote}</p> : null}
        {problem ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {problem}
          </p>
        ) : null}
      </form>
    </DashboardDialog>
  )
}
