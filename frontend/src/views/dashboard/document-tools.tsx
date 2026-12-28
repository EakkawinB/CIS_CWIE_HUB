'use client'

// What the document screens share (module 5): loading, signed links, the upload limit, a file button.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { publicRegistrationApi } from '@/lib/api'
import { useLanguage } from '@/lib/language-context'

import { outline } from './staff/guide-styles'

const TEXT = {
  th: { loading: 'กำลังโหลด…', failed: 'โหลดข้อมูลไม่สำเร็จ', retry: 'ลองใหม่', choose: 'เลือกไฟล์', none: 'ยังไม่ได้เลือกไฟล์' },
  en: { loading: 'Loading…', failed: 'Could not load your data', retry: 'Try again', choose: 'Choose file', none: 'No file chosen' },
}

/** `data` is null until the answer for this `key` is in: rows of another view are never shown. */
export function useLoaded<T>(load: () => Promise<T>, key = '') {
  const [state, setState] = useState<{ key: string; data: T | null; failed: boolean }>({ key, data: null, failed: false })
  const [version, setVersion] = useState(0)
  const latest = useRef(load)
  useLayoutEffect(() => {
    latest.current = load
  })
  useEffect(() => {
    let stale = false
    latest.current().then(
      (data) => {
        if (!stale) setState({ key, data, failed: false })
      },
      () => {
        if (!stale) setState({ key, data: null, failed: true })
      }
    )
    return () => {
      stale = true
    }
  }, [key, version])
  const current = state.key === key
  return { data: current ? state.data : null, failed: current && state.failed, reload: () => setVersion((v) => v + 1) }
}

export function LoadNotice({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  if (!failed) return <p className="text-sm text-muted-foreground">{t.loading}</p>
  return (
    <div className="text-sm">
      <p role="alert" className="text-destructive">
        {t.failed}
      </p>
      <button type="button" onClick={onRetry} className={`mt-2 ${outline}`}>
        {t.retry}
      </button>
    </div>
  )
}

export async function openFile(link: Promise<{ download_url: string }>) {
  window.open((await link).download_url, '_blank', 'noopener,noreferrer')
}

/** The size the server enforces; 10 MB (R12) stands in until it answers. */
export function useUploadLimit() {
  const [limit, setLimit] = useState(10)
  useEffect(() => {
    publicRegistrationApi.info().then(
      (info) => setLimit(info.max_upload_mb),
      () => {}
    )
  }, [])
  return limit
}

/** The browser's own file control only speaks the browser's language. */
export function FilePick({
  label,
  accept,
  file,
  onPick,
}: {
  label: string
  accept: string
  file: File | null
  onPick: (file: File | null) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        hidden
        aria-label={label}
        accept={accept}
        onChange={(event) => onPick(event.target.files?.[0] ?? null)}
      />
      <button type="button" onClick={() => input.current?.click()} className={outline}>
        {t.choose}
      </button>
      <span className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{file?.name ?? t.none}</span>
    </div>
  )
}
