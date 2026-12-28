'use client'

// The logo box of the company form, after docs/ui-guide.html "อัปโหลดไฟล์: ลากวาง" and the transcript
// box built from it. The file stays in a hidden input so the dialog's form carries it.
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ArrowLeftRight, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

// R30; the server checks the same.
const MAX_BYTES = 2 * 1024 * 1024
const TYPES = ['image/png', 'image/jpeg']

const TEXT = {
  th: {
    logo: 'โลโก้',
    drop: '⇪ ลากไฟล์มาวาง หรือ',
    choose: 'เลือกไฟล์',
    hint: 'PNG หรือ JPG ไม่เกิน 2 MB',
    replace: 'เปลี่ยนไฟล์',
    remove: 'ลบไฟล์',
    chooseAgain: 'เลือกใหม่',
    wrongType: 'ไฟล์ต้องเป็น PNG หรือ JPG เท่านั้น',
    tooLarge: 'ไฟล์ใหญ่เกิน 2 MB',
  },
  en: {
    logo: 'Logo',
    drop: '⇪ Drop a file here or',
    choose: 'choose a file',
    hint: 'PNG or JPG up to 2 MB',
    replace: 'Replace file',
    remove: 'Remove file',
    chooseAgain: 'Choose again',
    wrongType: 'Only PNG or JPG files are accepted',
    tooLarge: 'File is over 2 MB',
  },
}

const lit = 'data-[over=true]:border-primary-text data-[over=true]:bg-primary-soft'
const card = cn('flex items-center gap-2.5 rounded-[14px] border border-border bg-card p-3', lit)
const iconButton =
  'grid size-9 shrink-0 place-items-center rounded-[10px] text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring'

export function CompanyLogoUpload({ language }: { language: 'th' | 'en' }) {
  const t = TEXT[language]
  const input = useRef<HTMLInputElement>(null)
  // The main button of whichever of the three states is showing.
  const action = useRef<HTMLButtonElement>(null)
  const acted = useRef(false)
  const [file, setFile] = useState<File | null>(null)
  const [refused, setRefused] = useState<{ name: string; reason: string } | null>(null)
  const [over, setOver] = useState(false)

  // The button that was pressed is gone once the state changes; keep the keyboard here.
  useEffect(() => {
    if (!acted.current) return
    acted.current = false
    if (document.activeElement === document.body) action.current?.focus()
  }, [file, refused])

  // A refused file is not kept: the form must not carry it.
  const take = (found: File | undefined) => {
    const reason = !found ? null : found.size > MAX_BYTES ? t.tooLarge : !TYPES.includes(found.type) || !found.size ? t.wrongType : null
    if (reason && input.current) input.current.value = ''
    setRefused(found && reason ? { name: found.name, reason } : null)
    setFile(found && !reason ? found : null)
  }

  const browse = () => {
    acted.current = true
    input.current?.click()
  }
  const dragged = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setOver(true)
  }
  const left = (event: DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
  }
  const dropped = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    if (!input.current || !event.dataTransfer.files.length) return
    input.current.files = event.dataTransfer.files
    take(event.dataTransfer.files[0])
  }

  return (
    <div className="sm:col-span-2">
      <span id="logo-label" className="mb-1 block text-sm font-semibold">
        {t.logo}
      </span>
      <input ref={input} name="logo" type="file" accept={TYPES.join(',')} hidden onChange={(event) => take(event.target.files?.[0])} />
      <div data-dropzone onDragEnter={dragged} onDragOver={dragged} onDragLeave={left} onDrop={dropped}>
        {file ? (
          <div data-over={over} className={card}>
            <div className="min-w-0 flex-1">
              <strong className="block text-sm [overflow-wrap:anywhere]">{file.name}</strong>
              <span className="block text-xs text-muted-foreground">{Math.max(1, Math.round(file.size / 1024))} KB</span>
            </div>
            <button ref={action} type="button" onClick={browse} title={t.replace} aria-label={t.replace} className={iconButton}>
              <ArrowLeftRight className="size-[18px]" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => {
                acted.current = true
                if (input.current) input.current.value = ''
                setFile(null)
              }}
              title={t.remove}
              aria-label={t.remove}
              className={iconButton}
            >
              <Trash2 className="size-[18px]" aria-hidden />
            </button>
          </div>
        ) : refused ? (
          <div data-over={over} className={card}>
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-destructive-bg text-destructive">
              <X className="size-5" strokeWidth={2.4} />
            </span>
            <div role="alert" className="min-w-0 flex-1 text-sm">
              <strong className="block [overflow-wrap:anywhere]">{refused.name}</strong>
              <span className="block text-[13px] text-destructive">{refused.reason}</span>
            </div>
            <button
              ref={action}
              type="button"
              onClick={browse}
              className="min-h-9 shrink-0 rounded-[10px] border border-border px-2.5 text-[13px] font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t.chooseAgain}
            </button>
          </div>
        ) : (
          <button
            ref={action}
            type="button"
            onClick={browse}
            data-over={over}
            aria-labelledby="logo-label logo-drop logo-hint"
            className={cn(
              'block w-full cursor-pointer rounded-[12px] border-2 border-dashed border-border p-5 text-center text-sm text-muted-foreground outline-none transition-[background-color,border-color] duration-[220ms] hover:border-primary-text hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring',
              lit,
            )}
          >
            <span id="logo-drop" className="block">
              {t.drop} <span className="font-semibold text-primary-text underline">{t.choose}</span>
            </span>
            <span id="logo-hint" className="block text-xs">
              {t.hint}
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
