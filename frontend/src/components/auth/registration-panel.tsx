'use client'

// The public form on the register side of the sign-in card (docs/ui-guide.html #register, R25).
// The server checks everything again; the checks here only save a round trip.
import { useCallback, useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { Check, Clock, TriangleAlert, X } from 'lucide-react'
import { refusalOf, TranscriptUpload, type RefusedFile } from '@/components/auth/transcript-upload'
import { ApiError, publicRegistrationApi, type RegistrationFormInfo, type RegistrationReceipt } from '@/lib/api'
import { authCopy } from '@/lib/copy/auth'
import { landingCopy } from '@/lib/copy/landing'
import { registrationCopy, type RegistrationCopy } from '@/lib/copy/registration'
import { useLanguage } from '@/lib/language-context'
import { creditsMistake, gpaxMistake } from '@/lib/registration-rules'
import { cn } from '@/lib/utils'

const input =
  'min-h-11 w-full rounded-[10px] border border-input bg-card px-3 text-[15px] outline-none transition-[border-color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-invalid:border-destructive'
const labelClass = 'mb-1 mt-3 block text-sm font-medium'
const primary =
  'flex min-h-11 w-full items-center justify-center rounded-[10px] bg-primary px-4 text-[15px] font-semibold text-primary-foreground transition-[opacity,transform] duration-150 hover:opacity-90 motion-safe:active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45'

/** R3 limit, used until the server's own number has arrived. */
const DEFAULT_UPLOAD_MB = 10
const STUDENT_ID = /^\d{13}$/

function Field({
  id,
  label,
  mistake,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { id: string; label: string; mistake?: string | null }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        <span className="text-destructive" aria-hidden>
          {' '}
          *
        </span>
      </label>
      <input id={id} required aria-invalid={mistake ? true : undefined} aria-describedby={`${id}-mistake`} className={input} {...props} />
      <p id={`${id}-mistake`} aria-live="polite" className={cn(mistake && 'mt-1 flex items-start gap-1.5 text-[13px] font-semibold text-destructive')}>
        {mistake && <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
        {mistake}
      </p>
    </div>
  )
}

function CheckRow({ passed, children }: { passed: boolean; children: string }) {
  const Icon = passed ? Check : X
  return (
    <li className="flex items-start gap-2">
      <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', passed ? 'bg-success-bg text-success' : 'bg-warning-bg text-warning')}>
        <Icon className="size-3.5" strokeWidth={2.4} aria-hidden />
      </span>
      {children}
    </li>
  )
}

/** The guide's "after you register" card, without its roster line: the sender is not verified. */
export function RegistrationSent({ data }: { data: RegistrationReceipt }) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  return (
    <div data-registration role="status" className="rounded-[12px] border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{t.sentTitle}</strong>
        <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 text-[13px] font-semibold leading-[1.7] text-warning">
          <Clock className="size-3.5" aria-hidden />
          {t.sentBadge}
        </span>
      </div>
      <p className="mb-2.5 mt-1.5 text-[13px] text-muted-foreground">{t.sentBody}</p>
      <ul className="grid gap-1.5 text-sm">
        <CheckRow passed>{t.checkFile(data.max_upload_mb)}</CheckRow>
        {data.checks.map((check) => (
          <CheckRow key={check.rule} passed={check.passed}>
            {check.rule === 'min_gpax'
              ? t.checkGpax(check.value.toFixed(2), check.limit.toFixed(2), check.passed)
              : t.checkCredits(check.value, check.limit, check.passed)}
          </CheckRow>
        ))}
      </ul>
    </div>
  )
}

/** The server's refusals that belong to no single field. */
function failureText(code: string | undefined, status: number, t: RegistrationCopy): string {
  if (status === 429) return t.tooMany
  if (code === 'window_closed') return t.closed
  if (code === 'storage_unavailable') return t.storage
  return t.failed
}

export function RegistrationPanel({ onSent }: { onSent: (result: RegistrationReceipt) => void }) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  const a = authCopy[language]
  // The same sentences the eligibility checker on the landing page uses.
  const words = landingCopy[language].eligibility
  const [info, setInfo] = useState<RegistrationFormInfo | null>(null)
  const [infoFailed, setInfoFailed] = useState(false)
  const [email, setEmail] = useState('')
  const [studentId, setStudentId] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [gpax, setGpax] = useState('')
  const [credits, setCredits] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [refused, setRefused] = useState<RefusedFile | null>(null)
  const [left, setLeft] = useState<{ gpax?: boolean; studentId?: boolean }>({})
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<{ code?: string; status: number } | null>(null)
  const picked = useRef(0)

  const load = useCallback(
    () =>
      publicRegistrationApi.info().then(
        (next) => {
          setInfo(next)
          setInfoFailed(false)
        },
        () => setInfoFailed(true),
      ),
    [],
  )
  useEffect(() => {
    void load()
  }, [load])

  // Until the answer arrives the server decides when the form is sent.
  const open = info ? info.window.is_open : true
  const maxMb = info?.max_upload_mb ?? DEFAULT_UPLOAD_MB
  const max = info?.rules.max_earned_credits ?? null
  const overMax = max === null ? t.failed : words.errOverCredits(max)

  const gpaxWrong = gpaxMistake(gpax, Boolean(left.gpax))
  const creditsWrong = creditsMistake(credits, max)
  const emailText = failure?.code === 'email' ? t.badEmail : null
  const studentIdText =
    failure?.code === 'student_code' || (left.studentId && studentId !== '' && !STUDENT_ID.test(studentId)) ? t.badStudentId : null
  const creditsText =
    creditsWrong === 'errOverCredits' || failure?.code === 'credits_over_max' ? overMax : creditsWrong ? words[creditsWrong] : null
  const filled = [email, firstName, lastName].every((value) => value.trim() !== '') && gpax !== '' && credits !== ''
  const canSend =
    open && !sending && file !== null && filled && STUDENT_ID.test(studentId) && !gpaxMistake(gpax, true) && !creditsMistake(credits, max)

  /** A typed change withdraws what the server said about the last attempt. */
  const typed = (set: (value: string) => void) => (event: { target: { value: string } }) => {
    set(event.target.value)
    setFailure(null)
  }

  const pick = async (found: File) => {
    const turn = ++picked.current
    const reason = await refusalOf(found, maxMb)
    // Another file was chosen, or this one removed, while it was being read.
    if (turn !== picked.current) return
    setRefused(reason ? { name: found.name, reason } : null)
    setFile(reason ? null : found)
  }

  const remove = () => {
    picked.current++
    setRefused(null)
    setFile(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!canSend || !file) return
    setFailure(null)
    setSending(true)
    const body = new FormData()
    body.set('email', email.trim())
    body.set('student_code', studentId)
    body.set('first_name', firstName.trim())
    body.set('last_name', lastName.trim())
    // ".5" and "03.5" pass the field check; send them the way the server reads numbers.
    body.set('gpax', Number(gpax).toFixed(2))
    body.set('earned_credits', credits)
    body.set('transcript', file)
    try {
      onSent(await publicRegistrationApi.submit(body))
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined
      // The server refused the file itself: show it the same way as a refusal here.
      if (code === 'transcript_not_pdf' || code === 'transcript_too_large') {
        setRefused({ name: file.name, reason: code === 'transcript_not_pdf' ? 'notPdf' : 'tooLarge' })
        setFile(null)
      } else setFailure({ code, status: error instanceof ApiError ? error.statusCode : 0 })
      setSending(false)
    }
  }

  const fieldRefusal = failure?.code === 'email' || failure?.code === 'student_code' || failure?.code === 'credits_over_max'

  return (
    <div data-registration className="space-y-3">
      <p className="text-sm text-muted-foreground">{t.lead}</p>
      {info && !info.window.is_open && (
        <p role="status" className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm font-semibold text-warning">
          {t.closed}
        </p>
      )}
      {infoFailed && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t.loadError}{' '}
          <button type="button" onClick={() => void load()} className="min-h-11 font-semibold underline underline-offset-4">
            {t.retry}
          </button>
        </p>
      )}
      <form onSubmit={submit} noValidate>
        <Field
          id="reg-email"
          label={a.email}
          type="email"
          autoComplete="email"
          maxLength={254}
          disabled={!open}
          value={email}
          onChange={typed(setEmail)}
          mistake={emailText}
        />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-x-3">
          <Field id="reg-first" label={t.firstName} autoComplete="given-name" maxLength={100} disabled={!open} value={firstName} onChange={typed(setFirstName)} />
          <Field id="reg-last" label={t.lastName} autoComplete="family-name" maxLength={100} disabled={!open} value={lastName} onChange={typed(setLastName)} />
          <Field
            id="reg-code"
            label={t.studentId}
            inputMode="numeric"
            autoComplete="off"
            maxLength={13}
            disabled={!open}
            value={studentId}
            onChange={typed((value) => setStudentId(value.trim()))}
            onBlur={() => setLeft((was) => ({ ...was, studentId: true }))}
            mistake={studentIdText}
          />
          <Field
            id="reg-gpax"
            label={t.gpax}
            inputMode="decimal"
            autoComplete="off"
            maxLength={4}
            disabled={!open}
            value={gpax}
            onChange={typed((value) => setGpax(value.trim()))}
            onBlur={() => setLeft((was) => ({ ...was, gpax: true }))}
            mistake={gpaxWrong ? words[gpaxWrong] : null}
          />
          <Field
            id="reg-credits"
            label={t.credits}
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            disabled={!open}
            value={credits}
            onChange={typed((value) => setCredits(value.trim()))}
            mistake={creditsText}
          />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{t.note}</p>
        <TranscriptUpload file={file} refused={refused} maxMb={maxMb} disabled={!open || sending} sending={sending} onPick={pick} onRemove={remove} t={t} />
        {failure !== null && !fieldRefusal && (
          <p role="alert" className="mt-3 text-sm font-medium text-destructive">
            {failureText(failure.code, failure.status, t)}
          </p>
        )}
        <button type="submit" disabled={!canSend} className={cn(primary, 'mt-4')}>
          {sending ? t.sending : t.submit}
        </button>
      </form>
    </div>
  )
}
