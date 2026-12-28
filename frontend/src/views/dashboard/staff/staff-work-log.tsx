'use client'

// Department staff look at one student's weeks and reopen a wrong confirmation (R39).
// The guide does not draw it: the sketch Night approved.
import { useState, type FormEvent } from 'react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { weeksApi, type Week } from '@/src/services/weeks-api'

import { refusalText } from '../application-status'
import { LoadNotice, openFile, useLoaded } from '../document-tools'
import { StateBadge, WeekPage, diaryBadge, timesheetBadge, weekRange, weekText } from '../week-shared'
import { field, filled, outline, table } from './guide-styles'

const TEXT = {
  th: {
    crumb: 'ที่ฝึกและพี่เลี้ยง',
    title: 'ชั่วโมงและบันทึก',
    student: 'นักศึกษา',
    choose: 'เลือกนักศึกษา',
    none: 'ยังไม่มีนักศึกษาที่ยืนยันที่ฝึก',
    confirmed: 'ยืนยันแล้ว',
    read: 'รับแล้ว',
    open: 'เปิดไฟล์',
    reopen: 'เปิดใหม่',
    diaryTitle: (week: number) => `เปิดบันทึกสัปดาห์ ${week} ใหม่`,
    diaryName: (week: number) => `บันทึกสัปดาห์ ${week}`,
    sheetName: (week: number) => `ใบลงเวลาสัปดาห์ ${week}`,
    diaryBody: 'บันทึกจะกลับไปรออาจารย์ตรวจอีกครั้ง',
    sheetTitle: (week: number) => `เปิดใบลงเวลาสัปดาห์ ${week} ใหม่`,
    sheetBody: (hours: number | null) => `ชั่วโมงที่ยืนยัน ${hours} ชม. จะถูกถอนออก แล้วรอพี่เลี้ยงยืนยันอีกครั้ง`,
    reason: 'เหตุผล',
    needReason: 'กรุณาระบุเหตุผล',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    saved: 'เปิดใหม่แล้ว',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    crumb: 'Placements',
    title: 'Hours and diaries',
    student: 'Student',
    choose: 'Choose a student',
    none: 'No student has confirmed a placement yet',
    confirmed: 'Confirmed',
    read: 'Acknowledged',
    open: 'Open file',
    reopen: 'Reopen',
    diaryTitle: (week: number) => `Reopen the week ${week} diary`,
    diaryName: (week: number) => `week ${week} diary`,
    sheetName: (week: number) => `week ${week} timesheet`,
    diaryBody: 'The diary goes back to the advisor to review again',
    sheetTitle: (week: number) => `Reopen the week ${week} timesheet`,
    sheetBody: (hours: number | null) => `The ${hours} confirmed hours are withdrawn until the mentor confirms again`,
    reason: 'Reason',
    needReason: 'Please give a reason',
    cancel: 'Cancel',
    close: 'Close',
    saved: 'Reopened',
    failed: 'That did not work. Please try again',
  },
}

export function StaffWorkLog() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const students = useLoaded(weeksApi.students)
  const [studentId, setStudentId] = useState('')

  return (
    <WeekPage id="staff-work-log" crumb={t.crumb} title={t.title}>
      {!students.data ? (
        <LoadNotice failed={students.failed} onRetry={students.reload} />
      ) : !students.data.length ? (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      ) : (
        <>
          <label className="block text-sm font-medium">
            {t.student}
            <select value={studentId} onChange={(event) => setStudentId(event.target.value)} className={field}>
              <option value="">{t.choose}</option>
              {students.data.map((student) => (
                <option key={student.student_id} value={student.student_id}>
                  {[student.student_code, student.student_name, student.company_name].filter(Boolean).join(' · ')}
                </option>
              ))}
            </select>
          </label>
          {studentId ? <StudentLog key={studentId} studentId={Number(studentId)} /> : null}
        </>
      )}
    </WeekPage>
  )
}

interface Reopening {
  kind: 'diaries' | 'timesheets'
  id: string
  week: Week
}

function StudentLog({ studentId }: { studentId: number }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const w = weekText(language)
  const { data, failed, reload } = useLoaded(() => weeksApi.studentWeeks(studentId), String(studentId))
  const [now] = useState(() => Date.now())
  const [reopening, setReopening] = useState<Reopening | null>(null)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [fileProblem, setFileProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!data) return <div className="mt-3"><LoadNotice failed={failed} onRetry={reload} /></div>

  const ask = (next: Reopening) => {
    setReopening(next)
    setReason('')
    setProblem(null)
  }

  const reopen = async (event: FormEvent) => {
    event.preventDefault()
    const why = reason.trim()
    if (!why) return setProblem(t.needReason)
    setBusy(true)
    try {
      await weeksApi.reopen(reopening!.kind, reopening!.id, why)
      dashboardToast(t.saved)
      setReopening(null)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    reload()
    setBusy(false)
  }

  const file = (timesheetId: string) => {
    setFileProblem(null)
    openFile(weeksApi.staffTimesheetFile(timesheetId)).catch((failure) =>
      setFileProblem(refusalText(failure, language, t.failed))
    )
  }

  const weeks = data.weeks.filter((week) => week.open).reverse()

  return (
    <>
      <p className="mt-3 mb-2 text-sm text-muted-foreground">
        {t.confirmed} {data.confirmed_hours}
        {data.min_total_hours === null ? '' : ` / ${data.min_total_hours}`} {w.hours}
      </p>
      {fileProblem ? (
        <p role="alert" className="mb-2 text-[13px] text-destructive">
          {fileProblem}
        </p>
      ) : null}
      <div tabIndex={0} role="region" aria-label={t.title} className="overflow-x-auto">
        <table className={table}>
          <thead>
            <tr>
              <th>{w.week}</th>
              <th>Diary</th>
              <th>Timesheet</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => {
              const { diary, timesheet } = week
              const state = diaryBadge(week, language, now)
              return (
                <tr key={week.period_id}>
                  <td className="whitespace-nowrap">
                    {week.week_no} · {weekRange(week.start_date, week.end_date, language)}
                  </td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <StateBadge {...(diary?.status === 'acknowledged' ? { ...state, label: t.read } : state)} />
                      {diary?.status === 'acknowledged' ? (
                        <button
                          type="button"
                          aria-label={`${t.reopen} · ${t.diaryName(week.week_no)}`}
                          onClick={() => ask({ kind: 'diaries', id: diary.diary_id, week })}
                          className={outline}
                        >
                          {t.reopen}
                        </button>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <div className="flex flex-wrap items-center gap-2">
                      <StateBadge {...timesheetBadge(week, language, now)} />
                      {timesheet ? (
                        <button type="button" onClick={() => file(timesheet.timesheet_id)} className={outline}>
                          {t.open}
                        </button>
                      ) : null}
                      {timesheet?.status === 'approved' ? (
                        <button
                          type="button"
                          aria-label={`${t.reopen} · ${t.sheetName(week.week_no)}`}
                          onClick={() => ask({ kind: 'timesheets', id: timesheet.timesheet_id, week })}
                          className={outline}
                        >
                          {t.reopen}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <DashboardDialog
        open={reopening !== null}
        onOpenChange={(open) => (open ? null : setReopening(null))}
        title={
          reopening
            ? (reopening.kind === 'diaries' ? t.diaryTitle : t.sheetTitle)(reopening.week.week_no)
            : ''
        }
        description={
          reopening?.kind === 'timesheets' ? t.sheetBody(reopening.week.timesheet?.approved_hours ?? null) : t.diaryBody
        }
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setReopening(null)} className={outline}>
              {t.cancel}
            </button>
            <button type="submit" form="reopen-week" disabled={busy} className={filled}>
              {t.reopen}
            </button>
          </>
        }
      >
        <form id="reopen-week" onSubmit={reopen} noValidate>
          <label className="block text-sm font-medium">
            {t.reason}
            <textarea
              rows={3}
              maxLength={5000}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                setProblem(null)
              }}
              className={field}
            />
          </label>
          {problem ? (
            <p role="alert" className="mt-2 text-[13px] text-destructive">
              {problem}
            </p>
          ) : null}
        </form>
      </DashboardDialog>
    </>
  )
}
