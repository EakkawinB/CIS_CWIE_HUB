'use client'

// The student names their mentor after confirming a placement (R5, R36). docs/ui-guide.html p-mentor.
import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { studentMentorApi, type MentorDetailsDto, type StudentMentorDto } from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { refusalText } from '../application-status'
import { field, filled, outline } from '../staff/guide-styles'

const TEXT = {
  th: {
    title: 'ข้อมูลพี่เลี้ยง',
    first: 'ชื่อ',
    last: 'นามสกุล',
    job: 'ตำแหน่ง',
    email: 'อีเมล',
    send: 'ส่งให้เจ้าหน้าที่ตรวจ',
    sending: 'กำลังส่ง…',
    done: 'ส่งข้อมูลพี่เลี้ยงแล้ว',
    pending: 'รอตรวจ',
    sent: 'ส่งคำเชิญแล้ว รอพี่เลี้ยงตอบรับ',
    expired: 'ลิงก์หมดอายุ รอเจ้าหน้าที่ส่งใหม่',
    accepted: 'พี่เลี้ยงตอบรับแล้ว',
    required: 'กรอกข้อมูลให้ครบ และอีเมลให้ถูกต้อง',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    retry: 'ลองใหม่',
  },
  en: {
    title: 'Mentor details',
    first: 'First name',
    last: 'Last name',
    job: 'Job title',
    email: 'Email',
    send: 'Send for review',
    sending: 'Sending…',
    done: 'Mentor details sent',
    pending: 'Pending review',
    sent: 'Invitation sent, waiting for the mentor',
    expired: 'The link expired. Waiting for staff to send it again',
    accepted: 'The mentor accepted',
    required: 'Fill in every field, with a valid email',
    failed: 'That did not work. Please try again',
    loadFailed: 'Could not load your data',
    retry: 'Try again',
  },
}

const EMPTY: MentorDetailsDto = { first_name: '', last_name: '', job_title: '', email: '' }

/** Renders nothing until the student has a confirmed placement. */
export function StudentMentor() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [data, setData] = useState<StudentMentorDto | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [values, setValues] = useState<MentorDetailsDto>(EMPTY)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(
    () =>
      studentMentorApi
        .get()
        .then((loaded) => {
          setData(loaded)
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    []
  )
  useEffect(() => {
    void load()
  }, [load])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    const typed = {
      first_name: values.first_name.trim(),
      last_name: values.last_name.trim(),
      job_title: values.job_title.trim(),
      email: values.email.trim(),
    }
    if (Object.values(typed).some((value) => !value) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(typed.email)) {
      setProblem(t.required)
      return
    }
    setSending(true)
    setProblem(null)
    try {
      setData(await studentMentorApi.submit(typed))
      setValues(EMPTY)
      dashboardToast(t.done)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
      await load()
    }
    setSending(false)
  }

  if (!loadFailed && !data?.eligible) return null

  const waiting = data?.invitation
  const mentor = data?.mentor
  const input = (key: keyof MentorDetailsDto, label: string, type = 'text') => (
    <label className="block text-sm font-semibold">
      {label}
      <input
        type={type}
        value={values[key]}
        maxLength={key === 'job_title' ? 150 : key === 'email' ? 254 : 100}
        onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
        className={field}
      />
    </label>
  )
  const facts = (rows: [string, string][]) => (
    <dl className="mt-3 grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="break-words text-sm font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  )

  return (
    <section id="student-mentor" aria-label={t.title} className="mt-5">
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{t.title}</h2>
      <div className="max-w-[860px] rounded-[14px] border border-border bg-card p-4">
        {problem ? (
          <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        {loadFailed ? (
          <div className="text-sm">
            <p role="alert" className="text-destructive">
              {t.loadFailed}
            </p>
            <button type="button" onClick={() => void load()} className={`mt-2 ${outline}`}>
              {t.retry}
            </button>
          </div>
        ) : mentor ? (
          <>
            <ApplicationBadge label={t.accepted} tone="success" icon />
            {facts([
              [`${t.first} ${t.last}`, mentor.name],
              [t.job, mentor.job_title ?? '-'],
              [t.email, mentor.email],
            ])}
          </>
        ) : waiting ? (
          <>
            <ApplicationBadge
              label={waiting.status === 'sent' ? t.sent : waiting.status === 'expired' ? t.expired : t.pending}
              tone={waiting.status === 'sent' ? 'info' : waiting.status === 'expired' ? 'destructive' : 'warning'}
              icon
            />
            {facts([
              [t.first, waiting.first_name],
              [t.last, waiting.last_name],
              [t.job, waiting.job_title],
              [t.email, waiting.email],
            ])}
          </>
        ) : (
          <form onSubmit={send} noValidate>
            <div className="grid gap-2 sm:grid-cols-2">
              {input('first_name', t.first)}
              {input('last_name', t.last)}
              {input('job_title', t.job)}
              {input('email', t.email, 'email')}
            </div>
            <div className="mt-3 flex justify-end">
              <button type="submit" disabled={sending} className={filled}>
                {sending ? t.sending : t.send}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
