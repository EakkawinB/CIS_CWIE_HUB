'use client'

// The R3 form on the register side of the sign-in card (docs/ui-guide.html #register).
// The server checks everything again; the checks here only save a round trip.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Clock, TriangleAlert, X } from 'lucide-react'
import { useCodeRequest } from '@/components/auth/email-code-form'
import type { RequestsLeft } from '@/components/auth/otp-dialog'
import { refusalOf, TranscriptUpload, type RefusedFile } from '@/components/auth/transcript-upload'
import { ApiError, myRegistrationApi, type MyRegistration } from '@/lib/api'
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

/** R3 limit, used until the server's own number is read after sign-in. */
const DEFAULT_UPLOAD_MB = 10

function Required() {
  return (
    <span className="text-destructive" aria-hidden>
      {' '}
      *
    </span>
  )
}

function Mistake({ id, children }: { id: string; children: string | null }) {
  return (
    <p id={id} aria-live="polite" className={cn(children && 'mt-1 flex items-start gap-1.5 text-[13px] font-semibold text-destructive')}>
      {children && <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
      {children}
    </p>
  )
}

function Fixed({ id, label, value }: { id: string; label: string; value: string }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
        <Required />
      </label>
      <input id={id} value={value} readOnly required className={input} />
    </div>
  )
}

/** The first row of the form: ask for a code here, and show the address once it is verified. */
function EmailRow({
  verifiedEmail,
  onCode,
  otpOn,
  sso,
}: {
  verifiedEmail: string | null
  onCode: (email: string, requests: RequestsLeft | null) => void
  otpOn: boolean
  sso: ReactNode
}) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  const a = authCopy[language]
  const { email, setEmail, sending, error, send } = useCodeRequest(onCode)

  if (!verifiedEmail && !otpOn) return <div className="mt-3 space-y-3">{sso}</div>
  return (
    <div>
      <label htmlFor="reg-email" className={labelClass}>
        {a.email}
        <Required />
      </label>
      <div className="flex gap-2">
        <input
          id="reg-email"
          type="email"
          autoComplete="email"
          required
          readOnly={verifiedEmail !== null}
          value={verifiedEmail ?? email}
          onChange={(event) => setEmail(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void send(event)
          }}
          className={cn(input, 'min-w-0 flex-1')}
        />
        {verifiedEmail ? (
          <span className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-success-bg px-3 text-[13px] font-semibold text-success">
            <Check className="size-3.5" strokeWidth={2.4} aria-hidden />
            {t.emailVerified}
          </span>
        ) : (
          <button type="button" onClick={() => void send()} disabled={sending} className={cn(primary, 'w-auto shrink-0')}>
            {sending ? a.sending : a.sendCode}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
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

function Waiting({ data, t }: { data: MyRegistration; t: RegistrationCopy }) {
  return (
    <div role="status" className="rounded-[12px] border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>{t.sentTitle}</strong>
        <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 text-[13px] font-semibold leading-[1.7] text-warning">
          <Clock className="size-3.5" aria-hidden />
          {t.sentBadge}
        </span>
      </div>
      <p className="mb-2.5 mt-1.5 text-[13px] text-muted-foreground">{t.sentBody}</p>
      <ul className="grid gap-1.5 text-sm">
        <CheckRow passed>{t.checkName}</CheckRow>
        <CheckRow passed>{t.checkFile(data.max_upload_mb)}</CheckRow>
        {data.latest?.checks.map((check) => (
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

function failureText(failure: unknown, t: RegistrationCopy, overMax: string): string {
  const code = failure instanceof ApiError ? failure.code : undefined
  if (code === 'already_submitted') return t.alreadySubmitted
  if (code === 'window_closed') return t.closed
  if (code === 'credits_over_max') return overMax
  if (code === 'storage_unavailable') return t.storage
  return t.failed
}

type Entry = {
  /** Null until the e-mail is verified and the roster row is read. */
  data: MyRegistration | null
  verifiedEmail: string | null
  onCode: (email: string, requests: RequestsLeft | null) => void
  otpOn: boolean
  sso: ReactNode
  onSent: (next: MyRegistration) => void
}

function Form({ data, verifiedEmail, onCode, otpOn, sso, onSent }: Entry) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  // The same sentences the eligibility checker on the landing page uses.
  const words = landingCopy[language].eligibility
  const [gpax, setGpax] = useState('')
  const [credits, setCredits] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [refused, setRefused] = useState<RefusedFile | null>(null)
  const [leftGpax, setLeftGpax] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const picked = useRef(0)
  // Before sign-in the window is not known: the server decides when the form is sent.
  const open = data ? data.window.is_open : true
  const maxMb = data?.max_upload_mb ?? DEFAULT_UPLOAD_MB
  const max = data?.rules.max_earned_credits ?? null
  const overMax = max === null ? t.failed : words.errOverCredits(max)

  const gpaxWrong = gpaxMistake(gpax, leftGpax)
  const gpaxText = gpaxWrong ? words[gpaxWrong] : null
  const creditsWrong = creditsMistake(credits, max)
  const creditsText = creditsWrong === 'errOverCredits' ? overMax : creditsWrong ? words[creditsWrong] : null
  // R3: only a verified student with everything filled in can send.
  const canSend = data !== null && open && !sending && file !== null && gpax !== '' && credits !== '' && !gpaxMistake(gpax, true) && !creditsMistake(credits, max)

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
    // ".5" and "03.5" pass the field check; send them the way the server reads numbers.
    body.set('gpax', Number(gpax).toFixed(2))
    body.set('earned_credits', credits)
    body.set('transcript', file)
    try {
      onSent(await myRegistrationApi.submit(body))
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined
      // The server refused the file itself: show it the same way as a refusal here.
      if (code === 'transcript_not_pdf' || code === 'transcript_too_large') {
        setRefused({ name: file.name, reason: code === 'transcript_not_pdf' ? 'notPdf' : 'tooLarge' })
        setFile(null)
      } else setFailure(error)
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <EmailRow verifiedEmail={verifiedEmail} onCode={onCode} otpOn={otpOn} sso={sso} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-x-3">
        <Fixed id="reg-first" label={t.firstName} value={data ? (language === 'en' && data.first_name_en) || data.first_name : ''} />
        <Fixed id="reg-last" label={t.lastName} value={data ? (language === 'en' && data.last_name_en) || data.last_name : ''} />
        <Fixed id="reg-code" label={t.studentId} value={data?.student_code ?? ''} />
        <div>
          <label htmlFor="reg-gpax" className={labelClass}>
            {t.gpax}
            <Required />
          </label>
          <input
            id="reg-gpax"
            inputMode="decimal"
            autoComplete="off"
            maxLength={4}
            required
            disabled={!open}
            value={gpax}
            onChange={(event) => setGpax(event.target.value.trim())}
            onBlur={() => setLeftGpax(true)}
            aria-invalid={gpaxText !== null || undefined}
            aria-describedby="reg-gpax-mistake"
            className={input}
          />
          <Mistake id="reg-gpax-mistake">{gpaxText}</Mistake>
        </div>
        <div>
          <label htmlFor="reg-credits" className={labelClass}>
            {t.credits}
            <Required />
          </label>
          <input
            id="reg-credits"
            inputMode="numeric"
            autoComplete="off"
            maxLength={3}
            required
            disabled={!open}
            value={credits}
            onChange={(event) => setCredits(event.target.value.trim())}
            aria-invalid={creditsText !== null || undefined}
            aria-describedby="reg-credits-mistake"
            className={input}
          />
          <Mistake id="reg-credits-mistake">{creditsText}</Mistake>
        </div>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t.note}</p>
      <TranscriptUpload file={file} refused={refused} maxMb={maxMb} disabled={!open || sending} sending={sending} onPick={pick} onRemove={remove} t={t} />
      {failure !== null && (
        <p role="alert" className="mt-3 text-sm font-medium text-destructive">
          {failureText(failure, t, overMax)}
        </p>
      )}
      <button type="submit" disabled={!canSend} className={cn(primary, 'mt-4')}>
        {sending ? t.sending : t.submit}
      </button>
      {data === null && <p className="mt-2 text-center text-xs text-muted-foreground">{t.needOtp}</p>}
    </form>
  )
}

/** The result of the request just sent. The server has signed the student out by now, so nothing is read again. */
export function RegistrationSent({ data }: { data: MyRegistration }) {
  const { language } = useLanguage()
  return (
    <div data-registration>
      <Waiting data={data} t={registrationCopy[language]} />
    </div>
  )
}

export function RegistrationPanel({
  onSent,
  email,
  onCode,
  otpOn,
  sso,
}: {
  onSent: (result: MyRegistration) => void
  /** The address of the signed-in student, or null before the code is verified. */
  email: string | null
  onCode: (email: string, requests: RequestsLeft | null) => void
  otpOn: boolean
  sso: ReactNode
}) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  const [loaded, setData] = useState<MyRegistration | null>(null)
  const [problem, setProblem] = useState<'notOnRoster' | 'loadError' | null>(null)
  const signedIn = email !== null
  const data = signedIn ? loaded : null

  const load = useCallback(
    () =>
      myRegistrationApi.get().then(
        (next) => {
          setData(next)
          setProblem(null)
        },
        (error) => setProblem(error instanceof ApiError && error.code === 'not_on_roster' ? 'notOnRoster' : 'loadError'),
      ),
    [],
  )
  useEffect(() => {
    if (signedIn) void load()
  }, [signedIn, load])

  if (signedIn && problem) {
    return (
      <div data-registration className="space-y-3">
        <p role="alert" className="text-sm font-medium">
          {t[problem]}
        </p>
        {problem === 'loadError' && (
          <button type="button" onClick={() => void load()} className={primary}>
            {t.retry}
          </button>
        )}
      </div>
    )
  }

  const status = data?.eligibility_status
  if (status === 'pending') {
    // R23 item 23: someone still signed in while waiting is told that and nothing more.
    return (
      <div data-registration className="space-y-3">
        <p role="status" className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm font-semibold text-warning">
          {t.waiting}
        </p>
      </div>
    )
  }
  if (status === 'approved') {
    return (
      <div data-registration className="space-y-3">
        <p role="status" className="rounded-[12px] bg-success-bg px-3.5 py-3 text-sm font-semibold text-success">
          {t.approved}
        </p>
        <Link href="/student" className={primary}>
          {t.goToStudent}
        </Link>
      </div>
    )
  }
  return (
    <div data-registration className="space-y-3">
      <p className="text-sm text-muted-foreground">{t.lead}</p>
      {status === 'rejected' && data && (
        <div className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm text-warning">
          <p className="font-semibold">{t.rejected}</p>
          {data.latest?.review_note && <p className="[overflow-wrap:anywhere]">{t.reason(data.latest.review_note)}</p>}
        </div>
      )}
      {data && !data.window.is_open && (
        <p role="status" className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm font-semibold text-warning">
          {t.closed}
        </p>
      )}
      <Form data={data} verifiedEmail={email} onCode={onCode} otpOn={otpOn} sso={sso} onSent={onSent} />
    </div>
  )
}
