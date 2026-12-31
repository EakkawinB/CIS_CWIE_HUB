'use client'

// The two visit round windows on the Settings page (R40). Empty = no warning.
import { useState, type FormEvent } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { visitsApi, type VisitWindows } from '@/src/services/visits-api'

import { LoadNotice, useLoaded } from '../document-tools'
import { dayText, visitText } from '../visit-shared'
import { field, filled } from './guide-styles'

const TEXT = {
  th: {
    title: 'ช่วงนิเทศ',
    starts: 'วันเริ่ม',
    ends: 'วันสิ้นสุด',
    note: 'ว่าง = ไม่เตือน ต้องกรอกทั้งสองวัน · นัดนอกช่วงได้ แต่อาจารย์ต้องระบุเหตุผล',
    both: 'กรอกวันเริ่มและวันสิ้นสุดให้ครบทั้งสองช่อง',
    order: 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม',
    save: 'บันทึก',
    saved: 'บันทึกแล้ว',
    failed: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง',
  },
  en: {
    title: 'Visit rounds',
    starts: 'Start date',
    ends: 'End date',
    note: 'Empty = no warning; give both dates. An advisor may book outside a window but must say why',
    both: 'Fill in both the start and the end date',
    order: 'The end date cannot be before the start date',
    save: 'Save',
    saved: 'Saved',
    failed: 'Could not save. Please try again',
  },
}

export function StaffVisitWindows() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const { data, failed, reload } = useLoaded(visitsApi.windows)

  return (
    <section aria-labelledby="visit-windows-title">
      <h2 id="visit-windows-title" className="mt-5 mb-3 text-[22px] font-bold text-foreground">
        {t.title}
      </h2>
      <div className="rounded-[14px] border border-border bg-card p-4">
        {data ? <Form saved={data} /> : <LoadNotice failed={failed} onRetry={reload} />}
      </div>
    </section>
  )
}

function Form({ saved }: { saved: VisitWindows }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [value, setValue] = useState(saved)
  const [problem, setProblem] = useState<'both' | 'order' | 'failed' | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const windows = [
      [value.round1_starts_on, value.round1_ends_on],
      [value.round2_starts_on, value.round2_ends_on],
    ]
    if (windows.some(([first, last]) => Boolean(first) !== Boolean(last))) return setProblem('both')
    if (windows.some(([first, last]) => first && last && last < first)) return setProblem('order')
    setBusy(true)
    setProblem(null)
    try {
      await visitsApi.saveWindows(value)
      dashboardToast(t.saved)
    } catch {
      setProblem('failed')
    }
    setBusy(false)
  }

  const day = (label: string, key: keyof VisitWindows) => (
    <div>
      <label className="block text-sm font-semibold">
        {label}
        <input
          type="date"
          value={value[key] ?? ''}
          onChange={(event) => {
            setValue({ ...value, [key]: event.target.value || null })
            setProblem(null)
          }}
          className={field}
        />
      </label>
      <p className="mt-1 min-h-5 text-[13px] text-muted-foreground">
        {value[key] ? dayText(value[key], language) : ''}
      </p>
    </div>
  )

  return (
    <form onSubmit={save} noValidate>
      {([1, 2] as const).map((round) => (
        <fieldset key={round} className="mt-2 first:mt-0">
          <legend className="mb-1 text-sm text-muted-foreground">{visitText(language).round(round)}</legend>
          <div className="grid gap-x-2 sm:grid-cols-2">
            {day(t.starts, `round${round}_starts_on`)}
            {day(t.ends, `round${round}_ends_on`)}
          </div>
        </fieldset>
      ))}
      <p className="my-2 text-xs text-muted-foreground">{t.note}</p>
      {problem ? (
        <p role="alert" className="mb-2 text-[13px] text-destructive">
          {t[problem]}
        </p>
      ) : null}
      <div className="flex justify-end">
        <button type="submit" disabled={busy} className={filled}>
          {t.save}
        </button>
      </div>
    </form>
  )
}
