'use client'

// Department staff see every visit and may reopen a sent report (R40). The sketch Night approved.
import { useState, type FormEvent } from 'react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { visitsApi, type AdvisorRound, type AdvisorVisit } from '@/src/services/visits-api'

import { refusalText } from '../application-status'
import { LoadNotice, openFile, useLoaded } from '../document-tools'
import { FileRows, Place, ReportTexts, VisitBadge, momentDay, visitText, visitTime } from '../visit-shared'
import { WeekPage } from '../week-shared'
import { field, filled, outline, table } from './guide-styles'

const TEXT = {
  th: {
    crumb: 'ที่ฝึกและพี่เลี้ยง',
    title: 'การนิเทศ',
    student: 'นักศึกษา',
    advisor: 'อาจารย์',
    round: 'รอบ',
    none: 'ยังไม่มีนักศึกษาที่ยืนยันที่ฝึก',
    sentOn: (day: string, author: string | null) => `ส่งแล้ว ${day}${author ? ` โดย ${author}` : ''}`,
    outside: 'นัดนอกช่วง',
    reopen: 'เปิดใหม่',
    reopenTitle: (round: number) => `เปิดรายงานรอบที่ ${round} ใหม่`,
    reopenBody: 'รอบนี้จะไม่นับว่าเสร็จ จนกว่าอาจารย์ส่งอีกครั้ง',
    reason: 'เหตุผล',
    needReason: 'กรุณาระบุเหตุผล',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    reopened: 'เปิดใหม่แล้ว',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    crumb: 'Placements',
    title: 'Visits',
    student: 'Student',
    advisor: 'Advisor',
    round: 'Round',
    none: 'No student has confirmed a placement yet',
    sentOn: (day: string, author: string | null) => `Sent ${day}${author ? ` by ${author}` : ''}`,
    outside: 'Outside the window',
    reopen: 'Reopen',
    reopenTitle: (round: number) => `Reopen the round ${round} report`,
    reopenBody: 'The round does not count as done until the advisor sends it again',
    reason: 'Reason',
    needReason: 'Please give a reason',
    cancel: 'Cancel',
    close: 'Close',
    reopened: 'Reopened',
    failed: 'That did not work. Please try again',
  },
}

export function StaffVisits() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const { data, failed, reload } = useLoaded(visitsApi.staffVisits)
  const [now] = useState(() => Date.now())
  const [picked, setPicked] = useState('')
  const [reopening, setReopening] = useState<AdvisorVisit | null>(null)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [fileProblem, setFileProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const student = data?.find((row) => row.internship_id === picked)

  const reopen = async (event: FormEvent) => {
    event.preventDefault()
    if (!reason.trim()) return setProblem(t.needReason)
    setBusy(true)
    try {
      await visitsApi.reopen(reopening!.visit_id, reason.trim())
      dashboardToast(t.reopened)
      setReopening(null)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    reload()
    setBusy(false)
  }

  const file = (fileId: string) => {
    setFileProblem(null)
    openFile(visitsApi.staffFile(fileId)).catch((failure) => setFileProblem(refusalText(failure, language, t.failed)))
  }

  return (
    <WeekPage id="staff-visits" crumb={t.crumb} title={t.title}>
      {!data ? (
        <LoadNotice failed={failed} onRetry={reload} />
      ) : !data.length ? (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      ) : (
        <>
          <div tabIndex={0} role="region" aria-label={t.title} className="overflow-x-auto">
            <table className={table}>
              <thead>
                <tr>
                  <th>{t.student}</th>
                  <th>{t.advisor}</th>
                  <th>{t.round} 1</th>
                  <th>{t.round} 2</th>
                </tr>
              </thead>
              <tbody>
                {data.map((row) => (
                  <tr key={row.internship_id}>
                    <td>
                      <button
                        type="button"
                        aria-pressed={row.internship_id === picked}
                        onClick={() => {
                          setPicked(row.internship_id)
                          setFileProblem(null)
                        }}
                        className="min-h-6 rounded text-left underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold aria-pressed:text-primary-text pointer-coarse:min-h-11"
                      >
                        {row.student_name}
                      </button>
                    </td>
                    <td>{row.advisor_name ?? '—'}</td>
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
          {fileProblem ? (
            <p role="alert" className="mt-2 text-[13px] text-destructive">
              {fileProblem}
            </p>
          ) : null}
          {student ? (
            <div className="mt-3">
              <p className="mb-2 font-semibold">{student.student_name}</p>
              {student.rounds.map((round) => (
                <RoundReport
                  key={`${student.internship_id}|${round.round_no}`}
                  round={round}
                  now={now}
                  onOpen={file}
                  onReopen={(visit) => {
                    setReopening(visit)
                    setReason('')
                    setProblem(null)
                  }}
                />
              ))}
            </div>
          ) : null}
        </>
      )}
      <DashboardDialog
        open={reopening !== null}
        onOpenChange={(open) => (open ? null : setReopening(null))}
        title={reopening ? t.reopenTitle(reopening.round_no) : ''}
        description={t.reopenBody}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setReopening(null)} className={outline}>
              {t.cancel}
            </button>
            <button type="submit" form="reopen-visit" disabled={busy} className={filled}>
              {t.reopen}
            </button>
          </>
        }
      >
        <form id="reopen-visit" onSubmit={reopen} noValidate>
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
    </WeekPage>
  )
}

function RoundReport({
  round,
  now,
  onOpen,
  onReopen,
}: {
  round: AdvisorRound
  now: number
  onOpen: (fileId: string) => void
  onReopen: (visit: AdvisorVisit) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const label = visitText(language).round(round.round_no)
  const { visit } = round
  // A draft that was never sent stays with the advisor.
  const sent = visit?.submitted_at ?? null

  return (
    <section aria-label={label} className="mb-2 rounded-[14px] border border-border p-3.5 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span>
          <strong>{label}</strong>
          {visit ? ` · ${visitTime(visit.visit_at, language)}` : ''}
        </span>
        <VisitBadge visit={visit} now={now} language={language} />
      </div>
      {visit ? (
        <p className="mt-1 text-[13px] text-muted-foreground">
          <Place value={visit.location} />
          {/* A reopened report may already be rewritten: only a completed one is what was sent. */}
          {sent && visit.status === 'completed' ? ` · ${t.sentOn(momentDay(sent, language), visit.author_name)}` : ''}
        </p>
      ) : null}
      {visit?.outside_window_reason ? (
        <p className="mt-1 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
          {t.outside}: {visit.outside_window_reason}
        </p>
      ) : null}
      {visit && sent ? (
        <>
          <ReportTexts visit={visit} language={language} />
          <div className="mt-3">
            <FileRows files={visit.files} language={language} onOpen={onOpen} />
          </div>
          {visit.status === 'completed' ? (
            <div className="mt-2 flex justify-end">
              <button type="button" onClick={() => onReopen(visit)} className={outline}>
                {t.reopen}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
