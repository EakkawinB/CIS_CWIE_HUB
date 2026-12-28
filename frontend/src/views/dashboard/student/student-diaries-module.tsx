'use client'

// The weekly diary (R12, R39): a draft that saves itself, sent once, reviewed by the advisor.
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { weeksApi, type DiaryEntry, type DiaryText } from '@/src/services/weeks-api'

import { refusalText } from '../application-status'
import { LoadNotice, useLoaded } from '../document-tools'
import { field, filled } from '../staff/guide-styles'
import { WeekList, WeekPage, currentWeek, diaryBadge, dueText, weekText, weekTitle } from '../week-shared'

const TEXT = {
  th: {
    title: 'บันทึกประจำสัปดาห์',
    work: 'งานที่ทำ',
    problems: 'ปัญหาที่พบ (ไม่บังคับ)',
    problemsRead: 'ปัญหาที่พบ',
    saved: (time: string) => `บันทึกร่างอัตโนมัติ ${time} น.`,
    send: 'ส่ง diary',
    sending: 'กำลังส่ง…',
    done: 'ส่ง diary แล้ว',
    returned: 'อาจารย์ส่งคืนให้แก้',
    comment: 'ความเห็นอาจารย์',
    empty: 'ไม่มีบันทึกในสัปดาห์นี้',
    saveFailed: 'บันทึกร่างไม่สำเร็จ กรุณาลองใหม่',
    failed: 'ส่งไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: 'Weekly diary',
    work: 'Work done',
    problems: 'Problems (optional)',
    problemsRead: 'Problems',
    saved: (time: string) => `Draft saved at ${time}`,
    send: 'Send diary',
    sending: 'Sending…',
    done: 'Diary sent',
    returned: 'Your advisor returned this',
    comment: "Advisor's comment",
    empty: 'Nothing was written this week',
    saveFailed: 'The draft was not saved. Please try again',
    failed: 'Not sent. Please try again',
  },
}

const AUTOSAVE_MS = 1000

export function StudentDiariesModule() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const w = weekText(language)
  const { data, failed, reload } = useLoaded(weeksApi.mine)
  const [picked, setPicked] = useState('')
  const [now] = useState(() => Date.now())
  // What has been typed, and what the server answered since the page loaded, per week.
  const [typed, setTyped] = useState<Record<string, DiaryText>>({})
  const [answered, setAnswered] = useState<Record<string, DiaryEntry>>({})
  const [savedAt, setSavedAt] = useState<{ period: string; time: string } | null>(null)
  const [problem, setProblem] = useState<{ failure: unknown; saving: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const waiting = useRef<{ period: string; body: DiaryText; timer: number } | null>(null)
  // Saves run one after another, so an older text never lands on top of a newer one.
  const saves = useRef<Promise<unknown>>(Promise.resolve())

  const flush = useCallback(() => {
    const next = waiting.current
    if (!next) return
    waiting.current = null
    window.clearTimeout(next.timer)
    saves.current = saves.current.then(async () => {
      try {
        const entry = await weeksApi.saveDiary(next.period, next.body)
        setAnswered((all) => ({ ...all, [next.period]: entry }))
        setSavedAt({ period: next.period, time: new Date(Date.now() + 7 * 3600_000).toISOString().slice(11, 16) })
        setProblem(null)
      } catch (failure) {
        setProblem({ failure, saving: true })
      }
    })
  }, [])

  // Leaving the page keeps what was typed.
  useEffect(() => () => flush(), [flush])

  const page = (content: React.ReactNode) => (
    <WeekPage id="student-diaries-module" crumb={t.title} title={t.title}>
      {content}
    </WeekPage>
  )
  if (!data) return page(<LoadNotice failed={failed} onRetry={reload} />)
  const weeks = data.weeks.map((item) => ({ ...item, diary: answered[item.period_id] ?? item.diary }))
  const week = weeks.find((item) => item.period_id === picked) ?? currentWeek(weeks)
  if (!week) return page(<p className="text-sm text-muted-foreground">{w.noPlacement}</p>)

  const id = week.period_id
  const entry = week.diary
  const editable =
    data.writable && week.open && (!entry || entry.status === 'draft' || entry.status === 'returned')
  const text = typed[id] ?? { work_content: entry?.work_content ?? '', problems: entry?.problems ?? '' }
  const returned = editable && entry?.review_note

  const type = (change: Partial<DiaryText>) => {
    const body = { ...text, ...change }
    setTyped((all) => ({ ...all, [id]: body }))
    if (waiting.current && waiting.current.period !== id) flush()
    window.clearTimeout(waiting.current?.timer)
    waiting.current = { period: id, body, timer: window.setTimeout(flush, AUTOSAVE_MS) }
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    // Sending carries the text, so a save still waiting is not needed.
    window.clearTimeout(waiting.current?.timer)
    waiting.current = null
    setBusy(true)
    setProblem(null)
    await saves.current
    try {
      const sent = await weeksApi.sendDiary(id, text)
      setAnswered((all) => ({ ...all, [id]: sent }))
      dashboardToast(t.done)
    } catch (failure) {
      setProblem({ failure, saving: false })
      setAnswered((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)))
      reload()
    }
    setBusy(false)
  }

  const select = (next: string) => {
    flush()
    setProblem(null)
    setPicked(next)
  }

  const read = (label: string, value: string) => (
    <div className="mt-3 text-sm">
      <p className="font-medium">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{value}</p>
    </div>
  )

  return page(
    <>
      {data.writable ? null : <p className="mb-2 text-sm text-muted-foreground">{w.finished}</p>}
      <p className="mb-2 text-[13px] text-muted-foreground">
        {weekTitle(week, language)} · {dueText(week.due_at, language)}
      </p>
      {returned ? (
        <div className="mb-3 rounded-[14px] border border-border bg-muted p-3 text-sm">
          <p className="font-semibold">{t.returned}</p>
          <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{entry.review_note}</p>
        </div>
      ) : null}
      {editable ? (
        <form onSubmit={send} noValidate>
          <label className="block text-sm font-medium">
            {t.work}
            <textarea
              rows={5}
              maxLength={10000}
              value={text.work_content}
              disabled={busy}
              onChange={(event) => type({ work_content: event.target.value })}
              className={field}
            />
          </label>
          <label className="mt-3 block text-sm font-medium">
            {t.problems}
            <textarea
              rows={3}
              maxLength={10000}
              value={text.problems}
              disabled={busy}
              onChange={(event) => type({ problems: event.target.value })}
              className={field}
            />
          </label>
          <p aria-live="polite" className="mt-1 min-h-5 text-[13px] text-muted-foreground">
            {savedAt?.period === id ? t.saved(savedAt.time) : ''}
          </p>
          <div className="mt-2 flex justify-end">
            <button type="submit" disabled={busy || !text.work_content.trim()} className={filled}>
              {busy ? t.sending : t.send}
            </button>
          </div>
        </form>
      ) : entry ? (
        <>
          {read(t.work, entry.work_content || '—')}
          {read(t.problemsRead, entry.problems || '—')}
          {entry.review_note ? read(t.comment, entry.review_note) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      )}
      {problem ? (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {refusalText(problem.failure, language, problem.saving ? t.saveFailed : t.failed)}
        </p>
      ) : null}
      <WeekList
        weeks={weeks}
        selected={id}
        onSelect={select}
        language={language}
        badgeOf={(item) => diaryBadge(item, language, now)}
        details={(item) => [item.diary?.late && w.late]}
      />
    </>
  )
}
