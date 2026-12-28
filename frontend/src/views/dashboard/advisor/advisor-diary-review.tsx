'use client'

// The advisor's diary queue (R10, R12): waiting ones on top, the box below, reviewed at the bottom.
import { useState } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { weeksApi, type DiaryRow } from '@/src/services/weeks-api'

import { refusalText } from '../application-status'
import { LoadNotice, useLoaded } from '../document-tools'
import { field, filled, outline } from '../staff/guide-styles'
import { StateBadge, WeekPage, listRow, weekText, weekTitle } from '../week-shared'

const TEXT = {
  th: {
    title: 'ตรวจบันทึกประจำสัปดาห์',
    waiting: 'รอตรวจ',
    done: 'ตรวจแล้ว',
    none: 'ไม่มีบันทึกที่รอตรวจ',
    work: 'งานที่ทำ',
    problems: 'ปัญหาที่พบ',
    note: 'ความเห็น (บังคับเมื่อส่งคืน)',
    comment: 'ความเห็น',
    accept: 'รับแล้ว',
    back: 'ส่งคืน',
    noteNeeded: 'กรุณาระบุเหตุผล',
    saved: 'บันทึกผลตรวจแล้ว',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: 'Weekly diary review',
    waiting: 'Waiting',
    done: 'Reviewed',
    none: 'No diary is waiting for review',
    work: 'Work done',
    problems: 'Problems',
    note: 'Comment (required to return)',
    comment: 'Comment',
    accept: 'Acknowledge',
    back: 'Return',
    noteNeeded: 'Please give a reason',
    saved: 'Review saved',
    failed: 'That did not work. Please try again',
  },
}

export function AdvisorDiaryReviewModule() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const w = weekText(language)
  const { data, failed, reload } = useLoaded(weeksApi.advisorDiaries)
  const [picked, setPicked] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  const page = (content: React.ReactNode) => (
    <WeekPage id="advisor-diary-review-module" crumb={t.title} title={t.title}>
      {content}
    </WeekPage>
  )
  if (!data) return page(<LoadNotice failed={failed} onRetry={reload} />)

  const waiting = data.filter((row) => row.status === 'submitted')
  const reviewed = data.filter((row) => row.status !== 'submitted')
  const open = data.find((row) => row.diary_id === picked) ?? waiting[0]

  const state = (row: DiaryRow) =>
    row.status === 'submitted'
      ? { label: w.waitingDiary, tone: 'warning' as const }
      : row.status === 'acknowledged'
        ? { label: t.accept, tone: 'success' as const }
        : { label: w.returned, tone: 'destructive' as const }

  const list = (rows: DiaryRow[], details: (row: DiaryRow) => (string | false)[]) => (
    <ul>
      {rows.map((row) => (
        <li key={row.diary_id} className="border-t border-border">
          <button
            type="button"
            aria-current={row.diary_id === open?.diary_id ? 'true' : undefined}
            onClick={() => {
              setPicked(row.diary_id)
              setProblem(null)
            }}
            className={listRow}
          >
            <span className="min-w-0">
              {[row.student_name, `${w.week} ${row.week_no}`, ...details(row)].filter(Boolean).join(' · ')}
            </span>
            <StateBadge {...state(row)} />
          </button>
        </li>
      ))}
    </ul>
  )

  return page(
    <>
      <p className="mb-1.5 text-sm font-semibold">
        {t.waiting} {waiting.length}
      </p>
      {waiting.length ? (
        list(waiting, (row) => [row.company_name, row.late && w.late])
      ) : (
        <p className="text-sm text-muted-foreground">{t.none}</p>
      )}
      {open ? (
        <DiaryBox
          key={`${open.diary_id}|${open.updated_at}`}
          row={open}
          problem={problem}
          onProblem={setProblem}
          onChanged={() => {
            setPicked('')
            reload()
          }}
          onStale={reload}
        />
      ) : null}
      {reviewed.length ? (
        <>
          <p className="mt-4 mb-1.5 text-sm font-semibold">{t.done}</p>
          {list(reviewed, () => [])}
        </>
      ) : null}
    </>
  )
}

function DiaryBox({
  row,
  problem,
  onProblem,
  onChanged,
  onStale,
}: {
  row: DiaryRow
  problem: string | null
  onProblem: (problem: string | null) => void
  onChanged: () => void
  onStale: () => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  const review = async (decision: 'acknowledged' | 'returned') => {
    const text = note.trim()
    if (decision === 'returned' && !text) return onProblem(t.noteNeeded)
    setBusy(true)
    onProblem(null)
    try {
      await weeksApi.reviewDiary(row.diary_id, { decision, updated_at: row.updated_at, ...(text ? { note: text } : {}) })
      dashboardToast(t.saved)
      onChanged()
    } catch (failure) {
      onProblem(refusalText(failure, language, t.failed))
      onStale()
    }
    setBusy(false)
  }

  const read = (label: string, value: string) => (
    <div className="mt-2">
      <p className="font-medium">{label}</p>
      <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{value}</p>
    </div>
  )

  return (
    <div className="mt-3 rounded-[14px] border border-border p-3.5 text-sm">
      <p className="font-semibold">
        {row.student_name} · {weekTitle(row, language)}
      </p>
      {read(t.work, row.work_content)}
      {read(t.problems, row.problems || '—')}
      {row.status === 'submitted' ? (
        <>
          <label className="mt-3 block font-medium">
            {t.note}
            <textarea
              rows={3}
              maxLength={5000}
              value={note}
              onChange={(event) => {
                setNote(event.target.value)
                onProblem(null)
              }}
              className={field}
            />
          </label>
          {problem ? (
            <p role="alert" className="mt-2 text-[13px] text-destructive">
              {problem}
            </p>
          ) : null}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={() => void review('returned')} className={outline}>
              {t.back}
            </button>
            <button type="button" disabled={busy} onClick={() => void review('acknowledged')} className={filled}>
              {t.accept}
            </button>
          </div>
        </>
      ) : row.review_note ? (
        read(t.comment, row.review_note)
      ) : null}
    </div>
  )
}
