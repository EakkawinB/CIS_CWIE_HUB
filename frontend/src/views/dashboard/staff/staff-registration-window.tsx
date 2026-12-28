'use client'

// docs/ui-guide.html page p-round, the two registration dates only. The co-op dates,
// phases and extensions wait for the R21 columns.
// The application limit card (R32) is not drawn by the guide.
import { useEffect, useId, useState, type FormEvent } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { ApiError, applicationSettingsApi, registrationReviewApi, type RegistrationWindowSetting } from '@/lib/api'
import { advisorQuotaApi } from '@/src/services/api'
import { useLanguage } from '@/lib/language-context'
import { weeksApi } from '@/src/services/weeks-api'

const TEXT = {
  th: {
    crumb: 'ตั้งค่า /',
    title: 'รอบสหกิจและช่วงเวลา',
    opens: 'เปิดลงทะเบียน',
    closes: 'ปิดลงทะเบียน',
    note: 'ไม่มีปุ่มเปิดหรือปิดระบบ ช่วงเปลี่ยนเองตามวันที่ ปิดรอบแล้วข้อมูลยังอยู่ครบ',
    save: 'บันทึก',
    saving: 'กำลังบันทึก…',
    saved: 'บันทึกช่วงเปิดรับลงทะเบียนแล้ว',
    order: 'วันปิดลงทะเบียนต้องไม่ก่อนวันเปิด',
    both: 'กรอกวันเปิดและวันปิดให้ครบทั้งสองช่อง',
    thresholds: 'ยังไม่ได้ตั้งเกณฑ์ GPAX และหน่วยกิตขั้นต่ำ จึงเปิดรับลงทะเบียนไม่ได้',
    failed: 'บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
  },
  en: {
    crumb: 'Settings /',
    title: 'Co-op round and periods',
    opens: 'Registration opens',
    closes: 'Registration closes',
    note: 'There is no button to open or close the system: each period changes by its dates, and a closed round keeps all its data',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Registration dates saved',
    order: 'The closing day cannot be before the opening day',
    both: 'Fill in both the opening and the closing day',
    thresholds: 'The minimum GPAX and credits are not set yet, so registration cannot open',
    failed: 'Could not save. Please try again',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
  },
}

const SAVE_BUTTON =
  'min-h-10 rounded-[10px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-opacity duration-150 hover:opacity-90 disabled:pointer-events-none disabled:opacity-45 pointer-coarse:min-h-11'

const LIMIT_TEXT = {
  th: {
    heading: 'การสมัครตำแหน่ง',
    label: 'จำนวนใบสมัครพร้อมกันสูงสุด',
    note: 'เว้นว่าง = ไม่จำกัด นับเฉพาะใบสมัครที่ยังดำเนินการอยู่ ใบที่ส่งแล้วไม่ถูกยกเลิก',
    range: 'กรอกจำนวนเต็ม 1–1000 หรือเว้นว่าง',
    saved: 'บันทึกแล้ว',
  },
  en: {
    heading: 'Applications',
    label: 'Most applications open at once',
    note: 'Empty = no limit. Only open applications count; ones already sent are not cancelled',
    range: 'Enter a whole number from 1 to 1000, or leave it empty',
    saved: 'Saved',
  },
}

// Not drawn in the guide; approved by Night (R37).
const QUOTA_TEXT = {
  th: {
    heading: 'อาจารย์ที่ปรึกษา',
    label: 'จำนวนนักศึกษาสูงสุดต่ออาจารย์หนึ่งคน',
    note: 'เว้นว่าง = ไม่เตือน เกินโควตาระบบเตือน แต่ยังยืนยันมอบหมายต่อได้',
    range: 'กรอกจำนวนเต็ม 1–1000 หรือเว้นว่าง',
    saved: 'บันทึกแล้ว',
  },
  en: {
    heading: 'Advisors',
    label: 'Most students for one advisor',
    note: 'Empty = no warning. Over the quota warns, and you may still assign',
    range: 'Enter a whole number from 1 to 1000, or leave it empty',
    saved: 'Saved',
  },
}

const HOURS_TEXT: typeof LIMIT_TEXT = {
  th: {
    heading: 'ชั่วโมงฝึกขั้นต่ำ',
    label: 'ชั่วโมงรวมตลอดการฝึก',
    note: 'ว่าง = ยังไม่ประกาศ นักศึกษาจะเห็นเฉพาะชั่วโมงสะสม',
    range: 'กรอกจำนวนเต็ม 1 ถึง 100000 หรือเว้นว่าง',
    saved: 'บันทึกแล้ว',
  },
  en: {
    heading: 'Minimum internship hours',
    label: 'Total hours over the internship',
    note: 'Empty = not announced; students see only their confirmed hours',
    range: 'Enter a whole number from 1 to 100000, or leave it empty',
    saved: 'Saved',
  },
}

const MINIMUM_HOURS = {
  text: HOURS_TEXT,
  load: async () => (await weeksApi.hours()).min_total_hours,
  save: (value: number | null) => weeksApi.saveHours(value),
  max: 100000,
}

const APPLICATION_LIMIT = {
  text: LIMIT_TEXT,
  load: async () => (await applicationSettingsApi.get()).max_concurrent_applications,
  save: (value: number | null) => applicationSettingsApi.save({ max_concurrent_applications: value }),
}

const ADVISOR_QUOTA = {
  text: QUOTA_TEXT,
  load: async () => (await advisorQuotaApi.get()).advisor_student_quota,
  save: (value: number | null) => advisorQuotaApi.save(value),
}

// The date field shows the browser's own format; this line shows the app's (R8: BE in Thai).
function readable(day: string, language: 'th' | 'en') {
  if (!day) return ''
  return new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`))
}

export function StaffRegistrationWindow() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [setting, setSetting] = useState<RegistrationWindowSetting | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [opens, setOpens] = useState('')
  const [closes, setCloses] = useState('')
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<'order' | 'both' | 'thresholds' | 'failed' | null>(null)

  useEffect(() => {
    let cancelled = false
    registrationReviewApi
      .window()
      .then((loaded) => {
        if (cancelled) return
        setSetting(loaded)
        setOpens(loaded.opens_on ?? '')
        setCloses(loaded.closes_on ?? '')
      })
      .catch(() => !cancelled && setLoadFailed(true))
    return () => {
      cancelled = true
    }
  }, [])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (Boolean(opens) !== Boolean(closes)) return setProblem('both')
    if (opens && closes < opens) return setProblem('order')
    setSaving(true)
    setProblem(null)
    try {
      setSetting(await registrationReviewApi.saveWindow(opens || null, closes || null))
      dashboardToast(t.saved)
    } catch (error) {
      setProblem(error instanceof ApiError && error.statusCode === 409 ? 'thresholds' : 'failed')
    } finally {
      setSaving(false)
    }
  }

  const field = (id: string, label: string, value: string, change: (next: string) => void) => (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(event) => {
          change(event.target.value)
          setProblem(null)
        }}
        className="mt-1 min-h-11 w-full rounded-[10px] border border-input bg-card px-3 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <p className="mt-1 min-h-5 text-[13px] text-muted-foreground">{readable(value, language)}</p>
    </div>
  )

  // A missing threshold blocks opening; clearing the dates stays possible.
  const blocked = setting !== null && !setting.thresholds_set && !setting.opens_on

  return (
    <div id="staff-registration-window">
      <p className="text-xs text-muted-foreground">{t.crumb}</p>
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{t.title}</h2>
      <div className="rounded-[14px] border border-border bg-card p-4">
        {loadFailed ? (
          <p role="alert" className="text-sm text-destructive">
            {t.loadFailed}
          </p>
        ) : setting === null ? (
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        ) : (
          <form onSubmit={save} noValidate>
            {!setting.thresholds_set ? (
              <p className="mb-3 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">{t.thresholds}</p>
            ) : null}
            <div className="grid gap-x-2 gap-y-1 sm:grid-cols-2">
              {field('registration-opens', t.opens, opens, setOpens)}
              {field('registration-closes', t.closes, closes, setCloses)}
            </div>
            <p className="my-2 text-xs text-muted-foreground">{t.note}</p>
            {problem ? (
              <p role="alert" className="mb-2 text-[13px] text-destructive">
                {t[problem]}
              </p>
            ) : null}
            <div className="flex justify-end">
              <button type="submit" disabled={saving || blocked} className={SAVE_BUTTON}>
                {saving ? t.saving : t.save}
              </button>
            </div>
          </form>
        )}
      </div>
      <NumberSetting {...APPLICATION_LIMIT} />
      <NumberSetting {...ADVISOR_QUOTA} />
      <NumberSetting {...MINIMUM_HOURS} />
    </div>
  )
}

/** One optional whole number: empty means the rule is off. */
function NumberSetting({
  text,
  load,
  save: store,
  max = 1000,
}: {
  max?: number
  text: typeof LIMIT_TEXT
  load: () => Promise<number | null>
  save: (value: number | null) => Promise<unknown>
}) {
  const { language } = useLanguage()
  const t = text[language]
  const words = TEXT[language]
  const headingId = useId()
  // Null until loaded; empty text means no limit.
  const [value, setValue] = useState<string | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<'range' | 'failed' | null>(null)

  useEffect(() => {
    let cancelled = false
    load()
      .then((loaded) => !cancelled && setValue(String(loaded ?? '')))
      .catch(() => !cancelled && setLoadFailed(true))
    return () => {
      cancelled = true
    }
  }, [load])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    // A text field: a number field reports a typo as empty, which would remove the limit.
    const typed = (value ?? '').trim()
    if (typed && !(/^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= max)) return setProblem('range')
    setSaving(true)
    setProblem(null)
    try {
      await store(typed ? Number(typed) : null)
      dashboardToast(t.saved)
    } catch {
      setProblem('failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="mt-5 mb-3 text-[22px] font-bold text-foreground">
        {t.heading}
      </h2>
      <div className="rounded-[14px] border border-border bg-card p-4">
        {loadFailed ? (
          <p role="alert" className="text-sm text-destructive">
            {words.loadFailed}
          </p>
        ) : value === null ? (
          <p className="text-sm text-muted-foreground">{words.loading}</p>
        ) : (
          <form onSubmit={save} noValidate>
            <label className="block text-sm font-semibold">
              {t.label}
              <input
                inputMode="numeric"
                value={value}
                onChange={(event) => {
                  setValue(event.target.value)
                  setProblem(null)
                }}
                className="mt-1 min-h-11 w-full rounded-[10px] border border-input bg-card px-3 text-[15px] font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </label>
            <p className="my-2 text-xs text-muted-foreground">{t.note}</p>
            {problem ? (
              <p role="alert" className="mb-2 text-[13px] text-destructive">
                {problem === 'range' ? t.range : words.failed}
              </p>
            ) : null}
            <div className="flex justify-end">
              <button type="submit" disabled={saving} className={SAVE_BUTTON}>
                {saving ? words.saving : words.save}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
