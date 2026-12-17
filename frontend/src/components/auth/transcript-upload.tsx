'use client'

// The transcript box (docs/ui-guide.html "อัปโหลดไฟล์: ลากวาง + preview PDF", with the check line of
// #register). The server checks the file again; the checks here only save a round trip.
import { useEffect, useRef, useState, type DragEvent } from 'react'
import { ArrowLeftRight, Check, Trash2, TriangleAlert, X } from 'lucide-react'
import type { RegistrationCopy } from '@/lib/copy/registration'
import { cn } from '@/lib/utils'

export type FileRefusal = 'notPdf' | 'tooLarge'
export type RefusedFile = { name: string; reason: FileRefusal }

/** R3: at most `maxMb`, and a PDF by name, type and first bytes. */
export async function refusalOf(file: File, maxMb: number): Promise<FileRefusal | null> {
  if (file.size > maxMb * 1024 * 1024) return 'tooLarge'
  const isPdf =
    file.name.toLowerCase().endsWith('.pdf') && file.type === 'application/pdf' && (await file.slice(0, 5).text()) === '%PDF-'
  return isPdf ? null : 'notPdf'
}

const sizeInMb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1)
const readableSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${sizeInMb(bytes)} MB`)

const lit = 'data-[over=true]:border-primary-text data-[over=true]:bg-primary-soft'
const iconButton =
  'grid size-9 shrink-0 place-items-center rounded-[10px] text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45'

export function TranscriptUpload({
  file,
  refused,
  missing,
  maxMb,
  disabled,
  sending,
  onPick,
  onRemove,
  t,
}: {
  file: File | null
  refused: RefusedFile | null
  /** The form was sent with nothing attached. */
  missing: boolean
  maxMb: number
  disabled: boolean
  sending: boolean
  onPick: (file: File) => void
  onRemove: () => void
  t: RegistrationCopy
}) {
  const picker = useRef<HTMLInputElement>(null)
  // The main button of whichever of the three states is showing.
  const action = useRef<HTMLButtonElement>(null)
  const acted = useRef(false)
  const [over, setOver] = useState(false)

  // The button that was pressed is gone once the state changes; keep the keyboard here.
  useEffect(() => {
    if (!acted.current) return
    acted.current = false
    if (document.activeElement === document.body) action.current?.focus()
  }, [file, refused])

  const browse = () => {
    acted.current = true
    picker.current?.click()
  }

  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files')
  const dragged = (event: DragEvent) => {
    if (!hasFiles(event)) return
    // Also when disabled: otherwise the browser opens the dropped file and the form is lost.
    event.preventDefault()
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
    setOver(!disabled)
  }
  const left = (event: DragEvent) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
  }
  const dropped = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    const found = event.dataTransfer.files[0]
    if (found && !disabled) onPick(found)
  }

  return (
    <div>
      <span id="reg-transcript-label" className="mb-1 mt-3 block text-sm font-medium">
        {t.transcript}
        <span className="text-destructive" aria-hidden>
          {' '}
          *
        </span>
      </span>
      <input
        ref={picker}
        id="reg-transcript"
        type="file"
        accept="application/pdf,.pdf"
        disabled={disabled}
        hidden
        onChange={(event) => {
          const found = event.target.files?.[0]
          if (found) onPick(found)
          event.target.value = ''
        }}
      />
      <div data-dropzone onDragEnter={dragged} onDragOver={dragged} onDragLeave={left} onDrop={dropped}>
        {file ? (
          <div data-over={over} className={cn('flex items-center gap-2.5 rounded-[14px] border border-border bg-card p-3', lit)}>
            <span aria-hidden className="transcript-frame">
              <i />
              <i />
              <i />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1">
                <div className="min-w-0">
                  <strong className="block text-sm [overflow-wrap:anywhere]">{file.name}</strong>
                  <span className="block text-xs text-muted-foreground">{readableSize(file.size)}</span>
                </div>
                <div className="flex shrink-0">
                  <button ref={action} type="button" onClick={browse} disabled={disabled} title={t.replace} aria-label={t.replace} className={iconButton}>
                    <ArrowLeftRight className="size-[18px]" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      acted.current = true
                      onRemove()
                    }}
                    disabled={disabled}
                    title={t.remove}
                    aria-label={t.remove}
                    className={iconButton}
                  >
                    <Trash2 className="size-[18px]" aria-hidden />
                  </button>
                </div>
              </div>
              {sending && (
                <div role="progressbar" aria-label={t.sendingFile} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="transcript-progress" />
                </div>
              )}
            </div>
          </div>
        ) : refused ? (
          <div data-over={over} className={cn('flex items-center gap-2.5 rounded-[14px] border border-border bg-card p-3', lit)}>
            <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-destructive-bg text-destructive">
              <X className="size-5" strokeWidth={2.4} />
            </span>
            <div role="alert" className="min-w-0 flex-1 text-sm">
              <strong className="block [overflow-wrap:anywhere]">{refused.name}</strong>
              <span className="block text-[13px] text-destructive">{refused.reason === 'tooLarge' ? t.tooLarge(maxMb) : t.notPdf}</span>
            </div>
            <button
              ref={action}
              type="button"
              onClick={browse}
              disabled={disabled}
              className="min-h-9 shrink-0 rounded-[10px] border border-border px-2.5 text-[13px] font-semibold outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-45"
            >
              {t.chooseAgain}
            </button>
          </div>
        ) : (
          <button
            ref={action}
            type="button"
            onClick={browse}
            disabled={disabled}
            data-over={over}
            aria-labelledby="reg-transcript-label reg-transcript-drop reg-transcript-hint"
            aria-describedby="reg-transcript-mistake"
            className={cn(
              'block w-full cursor-pointer rounded-[12px] border-2 border-dashed border-border p-5 text-center text-sm text-muted-foreground outline-none transition-[background-color,border-color] duration-[220ms] hover:border-primary-text hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60',
              lit,
            )}
          >
            <span id="reg-transcript-drop" className="block">
              {t.drop} <span className="font-semibold text-primary-text underline">{t.choose}</span>
            </span>
            <span id="reg-transcript-hint" className="block text-xs">
              {t.dropHint(maxMb)}
            </span>
          </button>
        )}
      </div>
      {file && (
        <div role="status" className="transcript-check mt-2.5 flex items-start gap-2.5 text-sm">
          <span aria-hidden className="grid size-[22px] shrink-0 place-items-center rounded-full bg-success-bg text-success">
            <Check className="size-3.5" strokeWidth={2.4} />
          </span>
          {t.fileOk(sizeInMb(file.size), maxMb)}
        </div>
      )}
      <p id="reg-transcript-mistake" aria-live="polite" className={cn(missing && 'mt-1 flex items-start gap-1.5 text-[13px] font-semibold text-destructive')}>
        {missing && <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
        {missing && t.needFile}
      </p>
      <p className="mt-2 text-xs text-muted-foreground">{t.fileNote}</p>
    </div>
  )
}
