'use client'

// docs/ui-guide.html page p-appstaff: one card per position, then the chosen applicant.
import { Fragment, useId, useState, type FormEvent } from 'react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import {
  documentsApi,
  offerPlacement,
  recordInterviewResult,
  recordNotChosen,
  cancelPlacement,
  scheduleApplicationInterview,
  setPlacementDates,
  stepBackApplication,
  type PositionResponseDto,
  type StaffApplicationResponseDto,
} from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { applicationBadge, OPEN_STATUSES, refusalText } from '../application-status'
import { openFile } from '../document-tools'
import { field, filled, outline, table } from './guide-styles'
import { StaffEndpointError } from './staff-module-primitives'

const TEXT = {
  th: {
    crumb: 'ที่ฝึกและพี่เลี้ยง /',
    title: 'ใบสมัครและนัดสัมภาษณ์',
    taken: (taken: number, capacity: number) => `รับแล้ว ${taken}/${capacity}`,
    places: (n: number) => `รับ ${n} คน`,
    applicants: (n: number) => `ผู้สมัคร ${n} คน`,
    deadline: (day: string) => `ปิดรับสมัคร ${day}`,
    applicant: 'ผู้สมัคร',
    status: 'สถานะ',
    takenNote: 'รับแล้วนับจากคนที่ได้รับเลือกแต่ยังไม่ยืนยัน รวมกับคนที่ยืนยันที่ฝึกแล้ว ระบบนับใหม่ทุกครั้ง',
    chosen: 'ผู้สมัครที่เลือก',
    interview: 'นัดสัมภาษณ์',
    date: 'วันที่',
    time: 'เวลา',
    place: 'สถานที่หรือลิงก์ออนไลน์',
    save: 'บันทึกและส่งอีเมล',
    saveNote: 'บันทึกหรือแก้นัดแล้วระบบส่งอีเมลให้นักศึกษาทันที (แก้นัดส่งอีเมลเลื่อนนัด) บริษัทยังไม่มีบัญชีในขั้นนี้ เจ้าหน้าที่ลงให้',
    incomplete: 'กรอกวันที่ เวลา และสถานที่ให้ครบ',
    result: '1. ผลสัมภาษณ์',
    notPassed: 'ไม่ผ่านสัมภาษณ์',
    passed: 'ผ่านสัมภาษณ์',
    choice: '2. ผลที่บริษัทเลือก (หลังผ่านสัมภาษณ์)',
    notChosen: 'บริษัทไม่รับ',
    offer: 'เสนอที่ฝึก',
    openResume: 'เปิด Resume ของใบสมัคร',
    resumeFailed: 'เปิดไฟล์ไม่ได้ กรุณาลองใหม่',
    choiceNote: 'เจ้าหน้าที่ลงตามที่บริษัทแจ้ง เสนอที่ฝึกได้ไม่เกินจำนวนที่รับ แต่ละขั้นส่งอีเมลให้นักศึกษา',
    noCapacity: 'ตำแหน่งนี้ยังไม่ได้ระบุจำนวนรับ แก้ที่แท็บบริษัทก่อนจึงเสนอที่ฝึกได้',
    confirmTitle: 'บันทึกผลสัมภาษณ์?',
    confirmBody: 'ยังไม่มีนัดสัมภาษณ์ในระบบ ต้องการบันทึกผลเลยใช่ไหม',
    confirm: 'บันทึกผล',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    saved: 'บันทึกแล้ว',
    mailFailed: (name: string) => `บันทึกแล้ว แต่ส่งอีเมลแจ้ง ${name} ไม่สำเร็จ กรุณาแจ้งนักศึกษาโดยตรง`,
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    empty: 'ยังไม่มีใบสมัคร',
    stepBack: 'ถอยสถานะ',
    stepBackTitle: 'ถอยสถานะใบสมัคร',
    stepBackBody: (name: string) => `${name} จะกลับไปหนึ่งขั้น (ใช้เมื่อบันทึกผลผิด) และได้อีเมลแจ้ง`,
    stepBackReason: 'เหตุผลที่แก้',
    retract: 'ถอนข้อเสนอ',
    retractTitle: 'ถอนข้อเสนอที่ฝึก',
    retractBody: (name: string) => `${name} จะเป็น ไม่ผ่าน และได้อีเมลแจ้ง สมัครตำแหน่งนี้อีกไม่ได้`,
    retractReason: 'เหตุผล (บริษัทถอนตัว หรือนักศึกษาไม่ตอบ)',
    needReason: 'กรอกเหตุผล',
    placement: 'ที่ฝึกของนักศึกษาคนนี้',
    startDay: 'วันเริ่มฝึก',
    endDay: 'วันสิ้นสุด',
    saveDays: 'บันทึกวัน',
    daysNote: 'แก้เฉพาะคนนี้ ตำแหน่งไม่เปลี่ยน · เลยวันเริ่มแล้วนักศึกษากดยืนยันไม่ได้',
    cancelPlacement: 'ยกเลิกที่ฝึก',
    cancelTitle: (name: string) => `ยกเลิกที่ฝึกของ ${name}?`,
    cancelBody: 'ใช้เมื่อที่ฝึกล้มก่อนวันเริ่ม ที่ว่างจะคืนให้ตำแหน่ง นักศึกษาสมัครใหม่ได้ และได้อีเมลแจ้ง',
    cancelReason: 'เหตุผล (นักศึกษาไม่เห็น)',
    keep: 'ไม่ยกเลิก',
    startedNote: 'เริ่มฝึกแล้ว ยกเลิกไม่ได้',
    badRange: 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม',
    changeDays: 'แก้วันฝึก',
    changeTitle: (name: string) => `แก้วันฝึก · ${name}`,
    changeNote: 'สัปดาห์ที่มีบันทึกหรือใบลงเวลาแล้ว (รวมร่าง) จะสั้นลงหรือถูกลบไม่ได้',
    changeSave: 'บันทึก',
    changeKeep: 'ยกเลิก',
  },
  en: {
    crumb: 'Placements /',
    title: 'Application and interview',
    taken: (taken: number, capacity: number) => `Taken ${taken}/${capacity}`,
    places: (n: number) => `${n} places`,
    applicants: (n: number) => `${n} applicants`,
    deadline: (day: string) => `applications close ${day}`,
    applicant: 'Applicant',
    status: 'Status',
    takenNote: 'Taken counts offers not yet confirmed plus confirmed placements, recounted every time',
    chosen: 'Selected applicant',
    interview: 'Interview',
    date: 'Date',
    time: 'Time',
    place: 'Place or online link',
    save: 'Save and email student',
    saveNote: 'Saving or changing it emails the student at once (a change sends a reschedule email). Companies have no account yet, so staff enter it',
    incomplete: 'Fill in the date, the time and the place',
    result: '1. Interview result',
    notPassed: 'Not passed',
    passed: 'Passed',
    choice: "2. The company's choice (after the interview)",
    notChosen: 'Not chosen',
    offer: 'Offer placement',
    openResume: 'Open the application resume',
    resumeFailed: 'The file could not be opened. Please try again',
    choiceNote: "Staff record what the company tells them. Offers can't exceed the places. Each step emails the student",
    noCapacity: 'This position has no number of places. Set it in the companies tab before offering',
    confirmTitle: 'Record the interview result?',
    confirmBody: 'No interview is set in the system. Record the result anyway?',
    confirm: 'Record result',
    cancel: 'Cancel',
    close: 'Close',
    saved: 'Saved',
    mailFailed: (name: string) => `Saved, but the e-mail to ${name} could not be sent. Please tell the student directly`,
    failed: 'That did not work. Please try again',
    empty: 'No applications yet',
    stepBack: 'Step back',
    stepBackTitle: 'Step the application back',
    stepBackBody: (name: string) => `${name} goes back one step (for a result recorded by mistake) and is emailed`,
    stepBackReason: 'Reason for the correction',
    retract: 'Withdraw offer',
    retractTitle: 'Withdraw the offer',
    retractBody: (name: string) => `${name} becomes "not chosen", is emailed, and cannot apply to this position again`,
    retractReason: 'Reason (the company withdrew, or no answer from the student)',
    needReason: 'Enter a reason',
    placement: "This student's placement",
    startDay: 'Start date',
    endDay: 'End date',
    saveDays: 'Save dates',
    daysNote: "Changes this student only, not the position. After the start date the student cannot confirm",
    cancelPlacement: 'Cancel placement',
    cancelTitle: (name: string) => `Cancel the placement of ${name}?`,
    cancelBody: 'For a placement that falls through before it starts. The place is freed, the student can apply again and is emailed',
    cancelReason: 'Reason (the student does not see it)',
    keep: 'Keep it',
    startedNote: 'The internship has started, so it cannot be cancelled',
    badRange: 'The end date must not be before the start date',
    changeDays: 'Change dates',
    changeTitle: (name: string) => `Change dates · ${name}`,
    changeNote: 'A week with a diary or a timesheet (drafts too) cannot be shortened or removed',
    changeSave: 'Save',
    changeKeep: 'Cancel',
  },
}

type Text = (typeof TEXT)['th']
/** True when the server accepted the action. */
type Act = (
  application: StaffApplicationResponseDto,
  run: () => Promise<StaffApplicationResponseDto>,
  refused?: (message: string) => void
) => Promise<boolean>

// The statuses the server can step back one step (R32).
const CAN_STEP_BACK = ['interview_passed', 'interview_rejected', 'placement_offered', 'placement_rejected']

const nameOf = (application: StaffApplicationResponseDto) =>
  application.student_name || application.student_code || String(application.student_id)

// Thailand keeps one offset all year (R8), so the clock reads are plain arithmetic.
const bangkok = (iso: string | null) => {
  if (!iso) return ['', '']
  const shifted = new Date(Date.parse(iso) + 7 * 3600_000).toISOString()
  return [shifted.slice(0, 10), shifted.slice(11, 16)]
}

const readableDay = (day: string, language: 'th' | 'en') =>
  day
    ? new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${day.slice(0, 10)}T00:00:00Z`))
    : ''

export function StaffApplications({
  applications,
  positions,
  error,
  onReload,
}: {
  applications: StaffApplicationResponseDto[]
  positions: PositionResponseDto[]
  error?: string
  onReload: () => Promise<void>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [mailFailed, setMailFailed] = useState<string[]>([])

  const selected =
    applications.find((item) => item.application_id === selectedId) ??
    applications.find((item) => item.status === 'pending_review') ??
    applications.find((item) => OPEN_STATUSES.includes(item.status))

  const groups = new Map<string, StaffApplicationResponseDto[]>()
  for (const item of applications) groups.set(item.position_id, [...(groups.get(item.position_id) ?? []), item])

  const act: Act = async (application, run, refused = setProblem) => {
    setSelectedId(application.application_id)
    setBusy(true)
    setProblem(null)
    let done = false
    try {
      const result = await run()
      done = true
      dashboardToast(t.saved)
      if (result.email_sent === false) setMailFailed((names) => [...names, nameOf(application)])
    } catch (failure) {
      refused(refusalText(failure, language, t.failed))
    }
    // Also after a refusal: it usually means the lists on screen are old.
    await onReload()
    setBusy(false)
    return done
  }

  return (
    <div id="staff-applications">
      <p className="text-xs text-muted-foreground">{t.crumb}</p>
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{t.title}</h2>
      {error ? (
        <StaffEndpointError message={error} onRetry={() => void onReload()} />
      ) : (
        <div className="max-w-[860px] rounded-[14px] border border-border bg-card p-4">
          {mailFailed.map((name, index) => (
            <p key={index} role="alert" className="mb-3 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">
              {t.mailFailed(name)}
            </p>
          ))}
          {problem ? (
            <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          {applications.length === 0 ? <p className="text-sm text-muted-foreground">{t.empty}</p> : null}
          {[...groups].map(([positionId, items]) => {
            const position = positions.find((item) => item.position_id === positionId)
            return (
              <Fragment key={positionId}>
                <PositionCard
                  t={t}
                  language={language}
                  position={position}
                  items={items}
                  selectedId={selected?.application_id}
                  onSelect={setSelectedId}
                />
                {selected && selected.position_id === positionId ? (
                  <Applicant
                    // A new appointment from the server starts the form again.
                    key={`${selected.application_id}|${selected.interview_at}|${selected.interview_location}`}
                    t={t}
                    language={language}
                    application={selected}
                    position={position}
                    busy={busy}
                    act={act}
                  />
                ) : null}
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}

function PositionCard({
  t,
  language,
  position,
  items,
  selectedId,
  onSelect,
}: {
  t: Text
  language: 'th' | 'en'
  position?: PositionResponseDto
  items: StaffApplicationResponseDto[]
  selectedId?: string
  onSelect: (id: string) => void
}) {
  const headingId = useId()
  const capacity = position?.capacity
  const facts = [
    capacity ? t.places(capacity) : null,
    t.applicants(items.length),
    position?.application_deadline ? t.deadline(readableDay(position.application_deadline, language)) : null,
  ].filter(Boolean)

  return (
    <section aria-labelledby={headingId} className="mb-3.5 rounded-[14px] border border-border bg-muted p-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <h3 id={headingId} className="text-sm font-semibold text-foreground">
          {items[0].position_name} · {items[0].company_name}
        </h3>
        {capacity ? <ApplicationBadge tone="info" label={t.taken(position.taken ?? 0, capacity)} /> : null}
      </div>
      <p className="mt-1 mb-2 text-xs text-muted-foreground">{facts.join(' · ')}</p>
      <div className="overflow-x-auto rounded-lg bg-card">
        <table className={table}>
          <thead>
            <tr>
              <th scope="col">{t.applicant}</th>
              <th scope="col">{t.status}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.application_id}>
                <td>
                  <button
                    type="button"
                    aria-pressed={item.application_id === selectedId}
                    onClick={() => onSelect(item.application_id)}
                    className="min-h-6 rounded text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold aria-pressed:text-primary-text pointer-coarse:min-h-11"
                  >
                    {nameOf(item)}
                  </button>
                </td>
                <td>
                  <ApplicationBadge {...applicationBadge(item, language, 'staff')} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {capacity ? <p className="mt-1.5 text-xs text-muted-foreground">{t.takenNote}</p> : null}
    </section>
  )
}

function Applicant({
  t,
  language,
  application,
  position,
  busy,
  act,
}: {
  t: Text
  language: 'th' | 'en'
  application: StaffApplicationResponseDto
  position?: PositionResponseDto
  busy: boolean
  act: Act
}) {
  const id = application.application_id
  const [savedDay, savedTime] = bangkok(application.interview_at)
  const [day, setDay] = useState(savedDay)
  const [time, setTime] = useState(savedTime)
  const [place, setPlace] = useState(application.interview_location ?? '')
  const [incomplete, setIncomplete] = useState(false)
  // The result waiting for the second click, when no interview was ever set.
  const [unbooked, setUnbooked] = useState<boolean | null>(null)
  const [correction, setCorrection] = useState<'back' | 'retract' | null>(null)
  // One text per kind of correction; kept after a refusal, so it does not have to be typed again.
  const [reasons, setReasons] = useState({ back: '', retract: '' })
  const [noReason, setNoReason] = useState(false)
  const [resumeFailed, setResumeFailed] = useState(false)

  const waiting = application.status === 'pending_review'
  const passed = application.status === 'interview_passed'
  const offered = application.status === 'placement_offered'
  const canStepBack = CAN_STEP_BACK.includes(application.status) && !application.closed_reason
  const noCapacity = position !== undefined && !position.capacity
  const full = Boolean(position?.capacity) && (position?.taken ?? 0) >= (position?.capacity ?? 0)

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!day || !time || !place.trim()) return setIncomplete(true)
    void act(application, () =>
      scheduleApplicationInterview(id, {
        interview_at: `${day}T${time}:00+07:00`,
        interview_location: place.trim(),
      })
    )
  }
  const record = (result: boolean) => void act(application, () => recordInterviewResult(id, result))
  const decide = (result: boolean) => (application.interview_at ? record(result) : setUnbooked(result))
  const retracting = correction === 'retract'
  const kind = retracting ? 'retract' : 'back'
  const reason = reasons[kind]
  const setReason = (text: string) => setReasons((all) => ({ ...all, [kind]: text }))
  const openCorrection = (kind: 'back' | 'retract') => {
    setNoReason(false)
    setCorrection(kind)
  }
  const correct = async () => {
    const why = reason.trim()
    if (!why) return setNoReason(true)
    setCorrection(null)
    const send = retracting ? recordNotChosen : stepBackApplication
    if (await act(application, () => send(id, why))) setReason('')
  }

  const input = (name: string, label: string, type: string, value: string, change: (next: string) => void) => (
    <div>
      <label htmlFor={`${id}-${name}`} className="mt-3 block text-sm font-medium">
        {label}
      </label>
      <input
        id={`${id}-${name}`}
        type={type}
        value={value}
        maxLength={type === 'text' ? 500 : undefined}
        disabled={!waiting}
        onChange={(event) => {
          change(event.target.value)
          setIncomplete(false)
        }}
        className={field}
      />
    </div>
  )
  const heading = 'mb-1.5 text-sm font-semibold'

  return (
    <section aria-label={`${t.chosen} ${nameOf(application)}`} className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">
            {nameOf(application)} · {application.student_code}
          </p>
          <p className="text-[13px] text-muted-foreground">
            {application.position_name} · {application.company_name}
          </p>
        </div>
        <ApplicationBadge {...applicationBadge(application, language, 'staff')} icon />
      </div>

      <form onSubmit={save} noValidate>
        <p className={`mt-3.5 ${heading}`}>{t.interview}</p>
        <div className="grid gap-x-2 sm:grid-cols-2">
          <div>
            {input('day', t.date, 'date', day, setDay)}
            <p className="mt-1 text-[13px] text-muted-foreground">{readableDay(day, language)}</p>
          </div>
          {input('time', t.time, 'time', time, setTime)}
        </div>
        {input('place', t.place, 'text', place, setPlace)}
        {incomplete ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {t.incomplete}
          </p>
        ) : null}
        <div className="mt-3 flex justify-end">
          <button type="submit" disabled={!waiting || busy} className={filled}>
            {t.save}
          </button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t.saveNote}</p>
      </form>

      <hr className="my-4 border-border" />
      <p className={heading}>{t.result}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!waiting || busy} onClick={() => decide(false)} className={outline}>
          {t.notPassed}
        </button>
        <button type="button" disabled={!waiting || busy} onClick={() => decide(true)} className={filled}>
          {t.passed}
        </button>
      </div>
      <p className={`mt-3.5 ${heading}`}>{t.choice}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!(passed || offered) || busy}
          onClick={() => (offered ? openCorrection('retract') : void act(application, () => recordNotChosen(id)))}
          className={outline}
        >
          {t.notChosen}
        </button>
        <button
          type="button"
          disabled={!passed || busy || full || noCapacity}
          onClick={() => void act(application, () => offerPlacement(id))}
          className={filled}
        >
          {t.offer}
        </button>
      </div>
      {passed && noCapacity ? <p className="mt-2 text-[13px] text-warning">{t.noCapacity}</p> : null}
      <p className="mt-2 text-xs text-muted-foreground">{t.choiceNote}</p>
      {application.has_resume ? (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setResumeFailed(false)
              openFile(documentsApi.applicationResume(id)).catch(() => setResumeFailed(true))
            }}
            className={outline}
          >
            {t.openResume}
          </button>
        </div>
      ) : null}
      {resumeFailed ? (
        <p role="alert" className="mt-2 text-right text-[13px] text-destructive">
          {t.resumeFailed}
        </p>
      ) : null}
      {canStepBack ? (
        <div className="mt-3 flex justify-end">
          <button type="button" disabled={busy} onClick={() => openCorrection('back')} className={outline}>
            {t.stepBack}
          </button>
        </div>
      ) : null}

      {offered || application.status === 'confirmed' ? (
        <Placement
          key={`${application.start_date}|${application.end_date}`}
          t={t}
          language={language}
          application={application}
          busy={busy}
          act={act}
        />
      ) : null}

      <DashboardDialog
        open={correction !== null}
        onOpenChange={(open) => {
          if (!open) setCorrection(null)
        }}
        title={retracting ? t.retractTitle : t.stepBackTitle}
        description={(retracting ? t.retractBody : t.stepBackBody)(nameOf(application))}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setCorrection(null)} className={outline}>
              {t.cancel}
            </button>
            <button type="button" onClick={() => void correct()} className={filled}>
              {retracting ? t.retract : t.stepBack}
            </button>
          </>
        }
      >
        <label className="block text-sm font-medium">
          {retracting ? t.retractReason : t.stepBackReason}
          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setNoReason(false)
            }}
            className={field}
          />
        </label>
        {noReason ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {t.needReason}
          </p>
        ) : null}
      </DashboardDialog>

      <DashboardDialog
        open={unbooked !== null}
        onOpenChange={(open) => {
          if (!open) setUnbooked(null)
        }}
        title={t.confirmTitle}
        description={t.confirmBody}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setUnbooked(null)} className={outline}>
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                const result = unbooked === true
                setUnbooked(null)
                record(result)
              }}
              className={filled}
            >
              {t.confirm}
            </button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {nameOf(application)} · {unbooked ? t.passed : t.notPassed}
        </p>
      </DashboardDialog>
    </section>
  )
}

/** The placement itself (R32, R35): dates before the student confirms, cancelling afterwards. */
function Placement({
  t,
  language,
  application,
  busy,
  act,
}: {
  t: Text
  language: 'th' | 'en'
  application: StaffApplicationResponseDto
  busy: boolean
  act: Act
}) {
  const id = application.application_id
  const [start, setStart] = useState(application.start_date ?? '')
  const [end, setEnd] = useState(application.end_date ?? '')
  const [badRange, setBadRange] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [noReason, setNoReason] = useState(false)
  const [changing, setChanging] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const offered = application.status === 'placement_offered'
  const [today] = bangkok(new Date().toISOString())
  const started = !offered && Boolean(application.start_date) && (application.start_date as string) <= today

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (end < start) return setBadRange(true)
    void act(application, () => setPlacementDates(id, { start_date: start, end_date: end }))
  }
  const openChange = () => {
    setStart(application.start_date ?? '')
    setEnd(application.end_date ?? '')
    setBadRange(false)
    setRefusal(null)
    setChanging(true)
  }
  // After confirmation the weeks move too, so a refusal is shown in the dialog that asked.
  const change = async (event: FormEvent) => {
    event.preventDefault()
    if (end < start) return setBadRange(true)
    setRefusal(null)
    if (await act(application, () => setPlacementDates(id, { start_date: start, end_date: end }), setRefusal)) {
      setChanging(false)
    }
  }
  const cancel = async () => {
    const why = reason.trim()
    if (!why) return setNoReason(true)
    setCancelling(false)
    if (await act(application, () => cancelPlacement(id, why))) setReason('')
  }

  const input = (name: string, label: string, value: string, change: (next: string) => void, locked = !offered) => (
    <div>
      <label htmlFor={`${id}-${name}`} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={`${id}-${name}`}
        type="date"
        value={value}
        disabled={locked}
        onChange={(event) => {
          change(event.target.value)
          setBadRange(false)
        }}
        className={field}
      />
      <p className="mt-1 text-[13px] text-muted-foreground">{readableDay(value, language)}</p>
    </div>
  )

  return (
    <>
      <hr className="my-4 border-border" />
      <form onSubmit={save} noValidate>
        <p className="mb-1.5 text-sm font-semibold">{t.placement}</p>
        <div className="grid gap-x-2 gap-y-2 sm:grid-cols-2">
          {input('start', t.startDay, offered ? start : (application.start_date ?? ''), setStart)}
          {input('end', t.endDay, offered ? end : (application.end_date ?? ''), setEnd)}
        </div>
        {badRange && offered ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {t.badRange}
          </p>
        ) : null}
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {offered ? null : (
            <button type="button" disabled={busy} onClick={openChange} className={outline}>
              {t.changeDays}
            </button>
          )}
          {offered ? (
            <button type="submit" disabled={busy || !start || !end} className={filled}>
              {t.saveDays}
            </button>
          ) : (
            <button type="button" disabled={busy || started} onClick={() => setCancelling(true)} className={outline}>
              {t.cancelPlacement}
            </button>
          )}
        </div>
        {offered || started ? (
          <p className="mt-2 text-xs text-muted-foreground">{offered ? t.daysNote : t.startedNote}</p>
        ) : null}
      </form>
      <DashboardDialog
        open={changing}
        onOpenChange={setChanging}
        title={t.changeTitle(nameOf(application))}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setChanging(false)} className={outline}>
              {t.changeKeep}
            </button>
            <button type="submit" form={`${id}-change`} disabled={busy || !start || !end} className={filled}>
              {t.changeSave}
            </button>
          </>
        }
      >
        <form id={`${id}-change`} onSubmit={change} noValidate className="space-y-2">
          {input('new-start', t.startDay, start, setStart, false)}
          {input('new-end', t.endDay, end, setEnd, false)}
          <p className="text-[13px] text-muted-foreground">{t.changeNote}</p>
          {badRange || refusal ? (
            <p role="alert" className="text-[13px] text-destructive">
              {badRange ? t.badRange : refusal}
            </p>
          ) : null}
        </form>
      </DashboardDialog>
      <DashboardDialog
        open={cancelling}
        onOpenChange={(open) => {
          setCancelling(open)
          setNoReason(false)
        }}
        title={t.cancelTitle(nameOf(application))}
        description={t.cancelBody}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setCancelling(false)} className={outline}>
              {t.keep}
            </button>
            <button type="button" onClick={() => void cancel()} className={filled}>
              {t.cancelPlacement}
            </button>
          </>
        }
      >
        <label className="block text-sm font-medium">
          {t.cancelReason}
          <textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              setNoReason(false)
            }}
            className={field}
          />
        </label>
        {noReason ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {t.needReason}
          </p>
        ) : null}
      </DashboardDialog>
    </>
  )
}
