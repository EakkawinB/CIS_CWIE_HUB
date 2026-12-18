'use client'

// The R3 form on the register side of the sign-in card (docs/ui-guide.html #register).
// The server checks everything again; the checks here only save a round trip.
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Clock, TriangleAlert, X } from 'lucide-react'
import { refusalOf, TranscriptUpload, type RefusedFile } from '@/components/auth/transcript-upload'
import { ApiError, myRegistrationApi, type MyRegistration } from '@/lib/api'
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

function Form({ data, onSent }: { data: MyRegistration; onSent: (next: MyRegistration) => void }) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  // The same sentences the eligibility checker on the landing page uses.
  const words = landingCopy[language].eligibility
  const [gpax, setGpax] = useState('')
  const [credits, setCredits] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [refused, setRefused] = useState<RefusedFile | null>(null)
  const [leftGpax, setLeftGpax] = useState(false)
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const picked = useRef(0)
  const open = data.window.is_open
  const max = data.rules.max_earned_credits
  const overMax = max === null ? t.failed : words.errOverCredits(max)

  const gpaxWrong = gpaxMistake(gpax, leftGpax || tried)
  const gpaxText = gpaxWrong ? words[gpaxWrong] : tried && gpax === '' ? t.needGpax : null
  const creditsWrong = creditsMistake(credits, max)
  const creditsText =
    creditsWrong === 'errOverCredits' ? overMax : creditsWrong ? words[creditsWrong] : tried && credits === '' ? t.needCredits : null

  const pick = async (found: File) => {
    const turn = ++picked.current
    const reason = await refusalOf(found, data.max_upload_mb)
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
    if (sending) return
    setTried(true)
    setFailure(null)
    if (!gpax || !credits || !file || gpaxMistake(gpax, true) || creditsMistake(credits, max)) return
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
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-x-3">
        <Fixed id="reg-first" label={t.firstName} value={(language === 'en' && data.first_name_en) || data.first_name} />
        <Fixed id="reg-last" label={t.lastName} value={(language === 'en' && data.last_name_en) || data.last_name} />
        <Fixed id="reg-code" label={t.studentId} value={data.student_code} />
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
      <TranscriptUpload
        file={file}
        refused={refused}
        missing={tried && file === null && refused === null}
        maxMb={data.max_upload_mb}
        disabled={!open || sending}
        sending={sending}
        onPick={pick}
        onRemove={remove}
        t={t}
      />
      {failure !== null && (
        <p role="alert" className="mt-3 text-sm font-medium text-destructive">
          {failureText(failure, t, overMax)}
        </p>
      )}
      <button type="submit" disabled={!open || sending} className={cn(primary, 'mt-4')}>
        {sending ? t.sending : t.submit}
      </button>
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

export function RegistrationPanel({ onSent }: { onSent: (result: MyRegistration) => void }) {
  const { language } = useLanguage()
  const t = registrationCopy[language]
  const [data, setData] = useState<MyRegistration | null>(null)
  const [problem, setProblem] = useState<'notOnRoster' | 'loadError' | null>(null)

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
    void load()
  }, [load])

  if (problem) {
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
  if (!data) return <div data-registration aria-busy="true" className="h-64 animate-pulse rounded-[14px] bg-muted" />

  const status = data.eligibility_status
  return (
    <div data-registration className="space-y-3">
      {status === 'pending' ? (
        // R23 item 23: someone still signed in while waiting is told that and nothing more.
        <p role="status" className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm font-semibold text-warning">
          {t.waiting}
        </p>
      ) : status === 'approved' ? (
        <>
          <p role="status" className="rounded-[12px] bg-success-bg px-3.5 py-3 text-sm font-semibold text-success">
            {t.approved}
          </p>
          <Link href="/student" className={primary}>
            {t.goToStudent}
          </Link>
        </>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{t.lead}</p>
          {status === 'rejected' && (
            <div className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm text-warning">
              <p className="font-semibold">{t.rejected}</p>
              {data.latest?.review_note && <p className="[overflow-wrap:anywhere]">{t.reason(data.latest.review_note)}</p>}
            </div>
          )}
          {!data.window.is_open && (
            <p role="status" className="rounded-[12px] bg-warning-bg px-3.5 py-3 text-sm font-semibold text-warning">
              {t.closed}
            </p>
          )}
          <Form data={data} onSent={onSent} />
        </>
      )}
    </div>
  )
}
