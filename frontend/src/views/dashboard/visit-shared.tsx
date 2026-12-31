'use client'

// What the visit screens share (module 7): Bangkok dates, the state of an appointment, a sent report.
import type { DashboardTone } from '@/components/dashboard/dashboard-primitives'
import type { AdvisorVisit, Visit, VisitFile } from '@/src/services/visits-api'

import { ApplicationBadge } from './application-badge'
import { isWebLink } from './application-status'
import { outline } from './staff/guide-styles'
import { dayMonth, type Language } from './week-shared'

const TEXT = {
  th: {
    round: (number: number) => `รอบที่ ${number}`,
    done: 'เสร็จ',
    waiting: 'รอนัดใหม่',
    past: 'รอรายงาน',
    booked: 'นัดแล้ว',
    none: 'ยังไม่นัด',
    findings: 'สิ่งที่พบ',
    mentorTalk: 'สรุปการพูดคุยกับพี่เลี้ยง',
    progress: 'ความก้าวหน้าของนักศึกษา',
    open: 'เปิด',
    remove: 'ลบ',
  },
  en: {
    round: (number: number) => `Round ${number}`,
    done: 'Done',
    waiting: 'Waiting for a new date',
    past: 'Report due',
    booked: 'Scheduled',
    none: 'Not scheduled',
    findings: 'Findings',
    mentorTalk: 'Talk with the mentor',
    progress: "Student's progress",
    open: 'Open',
    remove: 'Remove',
  },
}

export const visitText = (language: Language) => TEXT[language]

/** ["2027-01-15", "13:00"] in Bangkok, which keeps one offset all year (R8). */
export function bangkok(iso: string) {
  const shifted = new Date(Date.parse(iso) + 7 * 3600_000).toISOString()
  return [shifted.slice(0, 10), shifted.slice(11, 16)]
}

/** "15 ม.ค. 2570" / "15 Jan 2027" from "2027-01-15". */
export const dayText = (day: string, language: Language) =>
  new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`))

export const momentDay = (iso: string, language: Language) => dayText(bangkok(iso)[0], language)

/** "15 ม.ค. 2570 13:00 น." */
export function visitTime(iso: string, language: Language) {
  const [day, time] = bangkok(iso)
  return `${dayText(day, language)} ${time}${language === 'th' ? ' น.' : ''}`
}

export type VisitState = 'none' | 'done' | 'waiting' | 'past' | 'booked'

export function visitState(visit: Visit | null, now: number): VisitState {
  if (!visit) return 'none'
  if (visit.status === 'completed') return 'done'
  if (visit.waiting_new_date) return 'waiting'
  return Date.parse(visit.visit_at) <= now ? 'past' : 'booked'
}

const TONES: Record<VisitState, DashboardTone> = {
  none: 'neutral',
  done: 'success',
  waiting: 'destructive',
  past: 'info',
  booked: 'warning',
}

/** `short` is for tables: a coming appointment shows its day instead of "scheduled". */
export function VisitBadge({
  visit,
  now,
  language,
  short = false,
}: {
  visit: Visit | null
  now: number
  language: Language
  short?: boolean
}) {
  const state = visitState(visit, now)
  const label =
    short && state === 'booked' && visit ? dayMonth(bangkok(visit.visit_at)[0], language) : TEXT[language][state]
  return (
    <span className="shrink-0 whitespace-nowrap">
      <ApplicationBadge label={label} tone={TONES[state]} icon={state === 'done'} />
    </span>
  )
}

/** A place or a link: only a web address is made clickable. */
export function Place({ value }: { value: string }) {
  return isWebLink(value) ? (
    <a href={value} target="_blank" rel="noopener noreferrer" className="text-primary-text underline [overflow-wrap:anywhere]">
      {value}
    </a>
  ) : (
    <span className="[overflow-wrap:anywhere]">{value}</span>
  )
}

export function ReportTexts({ visit, language }: { visit: AdvisorVisit; language: Language }) {
  const t = TEXT[language]
  const rows: [string, string | null][] = [
    [t.findings, visit.findings],
    [t.mentorTalk, visit.mentor_notes],
    [t.progress, visit.student_progress],
  ]
  return (
    <>
      {rows.map(([label, value]) => (
        <div key={label} className="mt-3">
          <p className="font-semibold">{label}</p>
          <p className="mt-0.5 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{value || '—'}</p>
        </div>
      ))}
    </>
  )
}

export function FileRows({
  files,
  language,
  onOpen,
  onRemove,
  busy = false,
}: {
  files: VisitFile[]
  language: Language
  onOpen: (fileId: string) => void
  onRemove?: (fileId: string) => void
  busy?: boolean
}) {
  const t = TEXT[language]
  return (
    <ul>
      {files.map((file) => (
        <li key={file.file_id} className="flex items-center justify-between gap-2 border-t border-border py-2">
          <span className="min-w-0 [overflow-wrap:anywhere]">{file.file_name}</span>
          <span className="flex shrink-0 gap-2">
            <button type="button" aria-label={`${t.open} · ${file.file_name}`} onClick={() => onOpen(file.file_id)} className={outline}>
              {t.open}
            </button>
            {onRemove ? (
              <button
                type="button"
                disabled={busy}
                aria-label={`${t.remove} · ${file.file_name}`}
                onClick={() => onRemove(file.file_id)}
                className={outline}
              >
                {t.remove}
              </button>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  )
}
