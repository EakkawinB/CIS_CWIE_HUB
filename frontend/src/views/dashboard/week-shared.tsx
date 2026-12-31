'use client'

// What the weekly screens share (module 6): week names, due text, badges, the week list, hours.
import type { ReactNode } from 'react'

import type { DashboardTone } from '@/components/dashboard/dashboard-primitives'
import { cn } from '@/lib/utils'
import type { Week } from '@/src/services/weeks-api'

import { ApplicationBadge } from './application-badge'

export type Language = 'th' | 'en'

const TEXT = {
  th: {
    week: 'สัปดาห์',
    hours: 'ชม.',
    late: 'ส่งช้า',
    all: 'ทุกสัปดาห์ (กดเพื่อเปิด)',
    total: 'ชั่วโมงสะสม',
    future: 'ยังไม่ถึงสัปดาห์',
    draft: 'ร่าง',
    none: 'ยังไม่ส่ง',
    overdue: 'ยังไม่ส่ง เลยกำหนด',
    waitingDiary: 'รอตรวจ',
    read: 'อาจารย์รับแล้ว',
    returned: 'ส่งคืน',
    waitingHours: 'รอยืนยัน',
    confirmed: 'ยืนยัน',
    revise: 'พี่เลี้ยงขอให้แก้',
    noPlacement: 'ยังไม่มีที่ฝึกที่ยืนยันแล้ว',
    finished: 'การฝึกจบแล้ว ดูได้อย่างเดียว',
  },
  en: {
    week: 'Week',
    hours: 'h',
    late: 'Late',
    all: 'All weeks (tap to open)',
    total: 'Total hours',
    future: 'Not yet',
    draft: 'Draft',
    none: 'Not sent',
    overdue: 'Not sent, overdue',
    waitingDiary: 'Waiting for review',
    read: 'Acknowledged',
    returned: 'Returned',
    waitingHours: 'Waiting to confirm',
    confirmed: 'Confirmed',
    revise: 'Mentor asked for changes',
    noPlacement: 'No confirmed placement yet',
    finished: 'The internship has ended. Read only',
  },
}

export const weekText = (language: Language) => TEXT[language]

const locale = (language: Language) => (language === 'th' ? 'th-TH' : 'en-GB')

/** "14 ธ.ค." from "2026-12-14". */
export function dayMonth(day: string, language: Language) {
  return new Intl.DateTimeFormat(locale(language), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`)
  )
}

export function weekRange(start: string, end: string, language: Language) {
  const first = start.slice(0, 7) === end.slice(0, 7) ? String(Number(start.slice(8))) : dayMonth(start, language)
  return `${first} – ${dayMonth(end, language)}`
}

export const weekTitle = (week: { week_no: number; start_date: string; end_date: string }, language: Language) =>
  `${TEXT[language].week} ${week.week_no} · ${weekRange(week.start_date, week.end_date, language)}`

/** The deadline in Bangkok time: "ส่งภายในอาทิตย์ 20 ธ.ค. 23:59". */
export function dueText(dueAt: string, language: Language) {
  const parts = new Intl.DateTimeFormat(locale(language), {
    weekday: language === 'th' ? 'long' : 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Bangkok',
  }).formatToParts(new Date(dueAt))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  const day = `${get('weekday').replace(/^วัน/, '')} ${get('day')} ${get('month')} ${get('hour')}:${get('minute')}`
  return language === 'th' ? `ส่งภายใน${day}` : `due ${day}`
}

export interface Badge {
  label: string
  tone: DashboardTone
}

const badge = (label: string, tone: DashboardTone): Badge => ({ label, tone })

export function diaryBadge(week: Week, language: Language, now: number): Badge {
  const t = TEXT[language]
  const entry = week.diary
  if (!week.open) return badge(t.future, 'neutral')
  if (entry?.status === 'acknowledged') return badge(t.read, 'success')
  if (entry?.status === 'submitted') return badge(t.waitingDiary, 'warning')
  // An autosave turns a returned diary into a draft; it is still the returned one.
  if (entry && (entry.status === 'returned' || entry.review_note)) return badge(t.returned, 'destructive')
  if (now > Date.parse(week.due_at)) return badge(t.overdue, 'destructive')
  return badge(entry ? t.draft : t.none, 'neutral')
}

export function timesheetBadge(week: Week, language: Language, now: number): Badge {
  const t = TEXT[language]
  const entry = week.timesheet
  if (!week.open) return badge(t.future, 'neutral')
  if (entry?.status === 'approved') {
    return badge(`${t.confirmed} ${entry.approved_hours}`, entry.approved_hours === entry.reported_hours ? 'success' : 'info')
  }
  if (entry?.status === 'submitted') return badge(t.waitingHours, 'warning')
  if (entry && (entry.status === 'revision_requested' || entry.review_note)) return badge(t.revise, 'destructive')
  if (now > Date.parse(week.due_at)) return badge(t.overdue, 'destructive')
  return badge(entry ? t.draft : t.none, 'neutral')
}

export const StateBadge = ({ label, tone }: Badge) => (
  <span className="shrink-0 whitespace-nowrap">
    <ApplicationBadge label={label} tone={tone} icon />
  </span>
)

/** The heading every weekly page has, with its content in the guide's card. */
export function WeekPage({ id, crumb, title, children }: { id: string; crumb: ReactNode; title: string; children: ReactNode }) {
  return (
    <div id={id}>
      <p className="text-xs text-muted-foreground">{crumb} /</p>
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{title}</h2>
      <div className="max-w-[860px] rounded-[14px] border border-border bg-card p-4">{children}</div>
    </div>
  )
}

/** One line of a list: what it is on the left, its state on the right. */
export const listRow =
  'flex min-h-11 w-full items-center justify-between gap-2 py-2 text-left text-sm disabled:text-muted-foreground aria-[current=true]:rounded-lg aria-[current=true]:bg-primary-soft aria-[current=true]:px-2 enabled:hover:bg-muted'

/** Newest first. A week that has not started cannot be opened. */
export function WeekList({
  weeks,
  selected,
  onSelect,
  language,
  badgeOf,
  details,
}: {
  weeks: Week[]
  selected: string
  onSelect: (periodId: string) => void
  language: Language
  badgeOf: (week: Week) => Badge
  details: (week: Week) => (string | false | null | undefined)[]
}) {
  return (
    <>
      <p className="mt-4 mb-1.5 text-sm font-semibold">{TEXT[language].all}</p>
      <ul>
        {[...weeks].reverse().map((week) => (
          <li key={week.period_id} className="border-t border-border">
            <button
              type="button"
              disabled={!week.open}
              aria-current={week.period_id === selected ? 'true' : undefined}
              onClick={() => onSelect(week.period_id)}
              className={listRow}
            >
              <span className="min-w-0">{[weekTitle(week, language), ...details(week)].filter(Boolean).join(' · ')}</span>
              <StateBadge {...badgeOf(week)} />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

export function HoursTotal({ done, minimum, language }: { done: number; minimum: number | null; language: Language }) {
  const t = TEXT[language]
  return (
    <>
      <p className="mt-4 mb-1.5 text-sm font-semibold">{t.total}</p>
      <strong className="text-[22px]">
        {done} <small className="text-sm text-muted-foreground">{minimum === null ? t.hours : `/ ${minimum} ${t.hours}`}</small>
      </strong>
      {minimum ? (
        <div
          role="progressbar"
          aria-label={t.total}
          aria-valuemin={0}
          aria-valuemax={minimum}
          aria-valuenow={Math.min(done, minimum)}
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className={cn('h-full rounded-full bg-primary')} style={{ width: `${Math.min(100, (done / minimum) * 100)}%` }} />
        </div>
      ) : null}
    </>
  )
}

/** The week a page opens on: the latest one that has started. */
export const currentWeek = (weeks: Week[]) => [...weeks].reverse().find((week) => week.open) ?? weeks[0]
