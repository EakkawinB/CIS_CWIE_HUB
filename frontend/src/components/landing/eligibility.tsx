'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Check, ChevronLeft, Lock, Minus, Ticket, X } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import type { LandingData } from '@/lib/public-api'
import { homeRouteForRole } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { LoadError, Skeletons, type Landing } from './data'
import { outlineButton, primaryButton, Section, useLandingCopy } from './shared'

type Rules = LandingData['eligibility']

/** What a finished entry looks like, and what one still being typed may look like. */
const GPAX = { done: /^(4(\.0{1,2})?|[0-3](\.\d{1,2})?)$/, typing: /^(4(\.0{0,2})?|[0-3](\.\d{0,2})?)$/ }
const CREDITS = { done: /^\d{1,3}$/, typing: /^\d{1,3}$/ }

const field =
  'mt-1 min-h-12 w-full rounded-lg border border-input bg-card px-3 text-lg font-semibold tabular-nums outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-invalid:border-destructive'

// GPAX has two decimals: compare whole hundredths, not floating point.
const hundredths = (value: number | string) => Math.round(Number(value) * 100)

interface Row {
  state: 'met' | 'short' | 'unset'
  text: string
  shortBy?: string
}

function Field({ id, label, value, onChange, pattern, inputMode, placeholder, hint, invalid, unset, inputRef }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  pattern: typeof GPAX
  inputMode: 'decimal' | 'numeric'
  placeholder?: string
  hint: string
  invalid: string
  unset: string | null
  inputRef: Ref<HTMLInputElement>
}) {
  const wrong = value !== '' && !pattern.typing.test(value)
  const note = unset ?? (wrong ? invalid : hint)

  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        placeholder={unset ? undefined : placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        disabled={unset !== null}
        aria-invalid={wrong || undefined}
        aria-describedby={`${id}-note`}
        className={field}
      />
      <p id={`${id}-note`} className={cn('mt-1 text-xs', wrong ? 'font-semibold text-destructive' : 'text-muted-foreground')}>
        {note}
      </p>
    </div>
  )
}

const MARK = {
  met: { Icon: Check, box: 'bg-success text-card' },
  short: { Icon: X, box: 'bg-warning text-card' },
  unset: { Icon: Minus, box: 'border border-border text-muted-foreground' },
} as const

/** The result as a ticket: a tear line above the rules that were checked. */
function ResultTicket({ rows, headingRef, onEdit }: { rows: Row[]; headingRef: Ref<HTMLHeadingElement>; onEdit: () => void }) {
  const { t } = useLandingCopy()
  const e = t.eligibility
  const { user, isAuthenticated } = useAuth()
  const signedIn = isAuthenticated && user !== null
  const passed = rows.every((row) => row.state !== 'short')
  // Registration cannot open until every rule is announced (R3): no invitation before that.
  const invite = !signedIn && rows.every((row) => row.state !== 'unset')
  const Head = passed ? Check : X

  return (
    <motion.div
      className="flex h-full flex-col gap-4 rounded-xl border border-dashed border-border bg-card p-5 shadow-lg"
      initial={{ opacity: 0, y: -28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.3, 1.35, 0.5, 1] }}
    >
      <div className="flex items-center gap-3">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-full text-card', passed ? 'bg-success' : 'bg-warning')}>
          <Head className="size-6" aria-hidden />
        </span>
        <div>
          <h3 ref={headingRef} tabIndex={-1} className={cn('text-lg font-bold outline-none', passed ? 'text-success' : 'text-warning')}>
            {passed ? e.passTitle : e.failTitle}
          </h3>
          <p className="text-sm text-muted-foreground">{passed ? (invite ? e.passBody : e.passRecheck) : e.failBody}</p>
        </div>
      </div>

      <ul className="space-y-2 border-t-2 border-dashed border-border pt-4 text-sm">
        {rows.map((row) => {
          const { Icon, box } = MARK[row.state]
          return (
            <li key={row.text} className="flex items-start gap-2">
              <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', box)}>
                <Icon className="size-3" aria-hidden />
              </span>
              <span>
                {row.state !== 'unset' && <span className="sr-only">{row.state === 'met' ? e.met : e.notMet}: </span>}
                {row.text}
                {row.shortBy && <span className="block font-semibold text-warning">{row.shortBy}</span>}
              </span>
            </li>
          )
        })}
      </ul>

      <div className="mt-auto flex flex-wrap gap-3 pt-2">
        {passed && (
          <Link href={signedIn ? homeRouteForRole(user.role) : '/login?mode=register'} className={cn(primaryButton, 'gap-2')}>
            {signedIn ? t.nav.dashboard : t.nav.register}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
        <button type="button" onClick={onEdit} className={cn(outlineButton, 'gap-2')}>
          <ChevronLeft className="size-4" aria-hidden />
          {passed ? e.edit : e.retry}
        </button>
      </div>
    </motion.div>
  )
}

/** Compares on the device; nothing typed here leaves the browser. */
function Checker({ rules }: { rules: Rules }) {
  const { t } = useLandingCopy()
  const e = t.eligibility
  const [gpax, setGpax] = useState('')
  const [credits, setCredits] = useState('')
  const [checked, setChecked] = useState(false)
  const gpaxInput = useRef<HTMLInputElement>(null)
  const creditsInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const editing = useRef(false)
  const { min_gpax: minGpax, min_earned_credits: minCredits } = rules

  // The pressed button disappears with the form on a phone, so focus follows the view.
  useEffect(() => {
    if (checked) {
      heading.current?.focus({ preventScroll: true })
    } else if (editing.current) {
      editing.current = false
      const first = minGpax === null ? creditsInput : gpaxInput
      first.current?.focus()
    }
  }, [checked, minGpax])

  if (minGpax === null && minCredits === null) {
    return <p className="glass rounded-lg border p-5 text-center text-muted-foreground">{e.unsetBoth}</p>
  }

  const ready = (minGpax === null || GPAX.done.test(gpax)) && (minCredits === null || CREDITS.done.test(credits))
  const empty = (minGpax !== null && gpax === '') || (minCredits !== null && credits === '')
  const need = minGpax === null ? e.fillCredits : minCredits === null ? e.fillGpax : e.fillBoth

  const gpaxRow = (): Row => {
    if (minGpax === null) return { state: 'unset', text: e.unsetGpax }
    const gap = hundredths(minGpax) - hundredths(gpax)
    const text = e.gpaxRule(minGpax.toFixed(2))
    return gap > 0 ? { state: 'short', text, shortBy: e.shortGpax((gap / 100).toFixed(2)) } : { state: 'met', text }
  }
  const creditsRow = (): Row => {
    if (minCredits === null) return { state: 'unset', text: e.unsetCredits }
    const gap = minCredits - Number(credits)
    const text = e.creditsRule(minCredits)
    return gap > 0 ? { state: 'short', text, shortBy: e.shortCredits(gap) } : { state: 'met', text }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (ready) setChecked(true)
  }
  const change = (set: (value: string) => void) => (value: string) => {
    set(value)
    setChecked(false)
  }
  const edit = () => {
    editing.current = true
    setChecked(false)
  }

  return (
    <div className="mx-auto grid max-w-xl lg:max-w-none lg:grid-cols-2 lg:items-stretch lg:gap-6">
      <form onSubmit={submit} noValidate className={cn('glass rounded-lg border p-5', checked && 'hidden lg:block')}>
        <div className="grid gap-4">
          <Field id="check-gpax" label={e.gpax} value={gpax} onChange={change(setGpax)} pattern={GPAX} inputMode="decimal" placeholder="0.00–4.00" hint={e.gpaxHint} invalid={e.invalidGpax} unset={minGpax === null ? e.unsetGpax : null} inputRef={gpaxInput} />
          <Field id="check-credits" label={e.credits} value={credits} onChange={change(setCredits)} pattern={CREDITS} inputMode="numeric" hint={e.creditsHint} invalid={e.invalidCredits} unset={minCredits === null ? e.unsetCredits : null} inputRef={creditsInput} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!ready} className={cn(primaryButton, 'disabled:pointer-events-none disabled:opacity-50')}>
            {e.check}
          </button>
          {empty && <p className="text-sm text-muted-foreground">{need}</p>}
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {e.privacy}
        </p>
      </form>

      {/* Always in the page, so screen readers hear the result arrive. */}
      <div role="status">
        {checked ? (
          <ResultTicket rows={[gpaxRow(), creditsRow()]} headingRef={heading} onEdit={edit} />
        ) : (
          <div className="hidden h-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border p-5 text-center text-muted-foreground lg:flex">
            <Ticket className="size-8" aria-hidden />
            <p className="text-sm">{e.waiting}</p>
          </div>
        )}
      </div>
    </div>
  )
}

export function Eligibility({ landing, retry }: { landing: Landing; retry: () => void }) {
  const { t } = useLandingCopy()

  return (
    <Section id="eligibility" title={t.eligibility.title} lead={t.eligibility.lead}>
      {landing.status === 'loading' && <Skeletons count={1} className="mx-auto max-w-xl" />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && <Checker rules={landing.data.eligibility} />}
    </Section>
  )
}
