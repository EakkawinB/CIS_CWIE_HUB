'use client'

// The second click of an application: which resume goes with it (R12). Not drawn in docs/ui-guide.html.
import { useState } from 'react'

import { DashboardDialog } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { getMyResume } from '@/src/services/api'

import { FilePick, LoadNotice, useLoaded, useUploadLimit } from '../document-tools'
import { filled, outline } from '../staff/guide-styles'

const TEXT = {
  th: {
    title: (position: string) => `สมัคร ${position}?`,
    legend: 'Resume (ไม่บังคับ)',
    profile: 'ใช้ Resume ในโปรไฟล์',
    other: (mb: number) => `แนบไฟล์อื่นสำหรับใบสมัครนี้ (PDF ไม่เกิน ${mb} MB)`,
    none: 'ไม่แนบ',
    file: 'ไฟล์ Resume',
    back: 'กลับ',
    send: 'ส่งใบสมัคร',
    close: 'ปิด',
  },
  en: {
    title: (position: string) => `Apply for ${position}?`,
    legend: 'Resume (optional)',
    profile: 'Use the resume on my profile',
    other: (mb: number) => `Attach a different file for this application (PDF, up to ${mb} MB)`,
    none: 'No resume',
    file: 'Resume file',
    back: 'Go back',
    send: 'Send application',
    close: 'Close',
  },
}

type Choice = 'profile' | 'file' | 'none'

export function ApplyDialog({
  positionName,
  companyName,
  onClose,
  onSend,
}: {
  positionName: string
  companyName: string
  onClose: () => void
  /** The refusal to show, or null once the application is in. */
  onSend: (resume: File | 'profile' | null) => Promise<string | null>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const maxMb = useUploadLimit()
  const profile = useLoaded(async () => ({ resume: await getMyResume() }))
  const [picked, setPicked] = useState<Choice | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const onProfile = Boolean(profile.data?.resume)
  const choice: Choice = picked ?? (onProfile ? 'profile' : 'none')

  const send = async () => {
    setSending(true)
    setRefused(null)
    const why = await onSend(choice === 'file' ? file : choice === 'profile' ? 'profile' : null)
    setSending(false)
    if (why) setRefused(why)
    else onClose()
  }

  const option = (value: Choice, label: string) => (
    <label className="flex items-start gap-2">
      <input
        type="radio"
        name="application-resume"
        checked={choice === value}
        onChange={() => setPicked(value)}
        className="mt-0.5 size-4 shrink-0 accent-primary pointer-coarse:size-6"
      />
      <span>{label}</span>
    </label>
  )

  return (
    <DashboardDialog
      open
      onOpenChange={(open) => {
        if (!open && !sending) onClose()
      }}
      title={t.title(positionName)}
      description={companyName}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" disabled={sending} onClick={onClose} className={outline}>
            {t.back}
          </button>
          <button
            type="button"
            disabled={sending || !profile.data || (choice === 'file' && !file)}
            onClick={() => void send()}
            className={filled}
          >
            {t.send}
          </button>
        </>
      }
    >
      {profile.data ? (
        <fieldset className="min-w-0 space-y-2 text-sm">
          <legend className="mb-2 font-medium">{t.legend}</legend>
          {onProfile ? option('profile', t.profile) : null}
          {option('file', t.other(maxMb))}
          {choice === 'file' ? <FilePick label={t.file} accept=".pdf" file={file} onPick={setFile} /> : null}
          {option('none', t.none)}
        </fieldset>
      ) : (
        <LoadNotice failed={profile.failed} onRetry={profile.reload} />
      )}
      {refused ? (
        <p role="alert" className="mt-3 text-[13px] text-destructive">
          {refused}
        </p>
      ) : null}
    </DashboardDialog>
  )
}
