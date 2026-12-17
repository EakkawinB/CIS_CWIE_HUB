'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, ChevronLeft, Lock, Minus, TriangleAlert, X } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'
import type { LandingData } from '@/lib/public-api'
import { homeRouteForRole } from '@/lib/rbac'
import { cn } from '@/lib/utils'
import { LoadError, Skeletons, type Landing } from './data'
import { EASE, outlineButton, primaryButton, Section, useLandingCopy } from './shared'

type Rules = LandingData['eligibility']

type Mistake = 'errChars' | 'errDecimals' | 'errOverMax' | 'errIncomplete' | 'errWhole'

// docs/ui-guide.html #eq-js: one message per mistake. `final` (the field was left)
// also calls out a half-typed number. An empty field is not a mistake.
function gpaxMistake(value: string, final: boolean): Mistake | null {
  if (value === '') return null
  if (!/^\d*\.?\d*$/.test(value)) return 'errChars'
  if (/\.\d{3,}$/.test(value)) return 'errDecimals'
  if (Number(value) > 4) return 'errOverMax'
  if (final && (value === '.' || value.endsWith('.'))) return 'errIncomplete'
  return null
}
// Over the cap is a typing mistake, not a failed rule (R3).
function creditsMistake(value: string, max: number | null): 'errWhole' | 'errOverCredits' | null {
  if (value === '') return null
  if (!/^\d+$/.test(value)) return 'errWhole'
  return max !== null && Number(value) > max ? 'errOverCredits' : null
}

const field =
  'block min-h-12 w-full transition-[border-color,box-shadow,background-color] duration-150 rounded-[12px] border border-input bg-card px-3.5 py-3 text-xl font-semibold tabular-nums outline-none focus-visible:border-primary-text focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15'

// GPAX has two decimals: compare whole hundredths, not floating point.
const hundredths = (value: number | string) => Math.round(Number(value) * 100)

interface Row {
  state: 'met' | 'short' | 'unset'
  text: string
  shortBy?: string
}

function Field({ id, label, value, onChange, onLeave, inputMode, hint, mistake, unset, inputRef }: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onLeave: () => void
  inputMode: 'decimal' | 'numeric'
  hint: string
  mistake: string | null
  unset: string | null
  inputRef: Ref<HTMLInputElement>
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        // No credit total has four digits, cap set or not.
        maxLength={inputMode === 'numeric' ? 3 : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
        onBlur={onLeave}
        disabled={unset !== null}
        aria-invalid={mistake !== null || undefined}
        aria-describedby={`${id}-note`}
        className={field}
      />
      <p id={`${id}-note`} aria-live="polite" className={cn('mt-1 text-xs', mistake ? 'flex items-start gap-1.5 text-[13px] font-semibold text-destructive' : 'text-muted-foreground')}>
        {mistake && <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
        {unset ?? mistake ?? hint}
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
      className="m-3 flex flex-1 flex-col gap-3.5 rounded-[14px] border border-dashed border-border bg-card p-[18px] shadow-[0_18px_40px_-20px_rgba(0,0,0,0.4)]"
      initial={{ opacity: 0, y: '-110%' }}
      animate={{ opacity: 1, y: 0, transition: { y: { duration: 0.6, ease: EASE }, opacity: { duration: 0.22, ease: EASE } } }}
      exit={{ opacity: 0, y: '-110%', transition: { duration: 0.32, ease: EASE } }}
    >
      <div className="flex items-center gap-3.5">
        <span className={cn('grid size-[52px] shrink-0 place-items-center rounded-full text-card', passed ? 'bg-success' : 'bg-warning')}>
          <Head className="size-6" aria-hidden />
        </span>
        <div>
          <h3 ref={headingRef} tabIndex={-1} className={cn('text-[19px] font-bold outline-none', passed ? 'text-success' : 'text-warning')}>
            {passed ? e.passTitle : e.failTitle}
          </h3>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{passed ? (invite ? e.passBody : e.passRecheck) : e.failBody}</p>
        </div>
      </div>

      <ul className="grid gap-2 border-t-2 border-dashed border-border pt-3.5 text-[15px]">
        {rows.map((row) => {
          const { Icon, box } = MARK[row.state]
          return (
            <li key={row.text} className="flex items-center gap-2.5 py-1">
              <span className={cn('grid size-[22px] shrink-0 place-items-center rounded-full', box)}>
                <Icon className="size-3.5" aria-hidden />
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

      <div className="mt-auto flex flex-wrap gap-2">
        {passed && (
          <Link href={signedIn ? homeRouteForRole(user.role) : '/login?mode=register'} className={primaryButton}>
            {signedIn ? t.nav.dashboard : t.nav.register}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
        {/* On the white ticket the glass border would not show (guide .btn-o). */}
        <button type="button" onClick={onEdit} className={cn(outlineButton, 'border-border! bg-card!')}>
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
  const [left, setLeft] = useState({ gpax: false, credits: false })
  const gpaxInput = useRef<HTMLInputElement>(null)
  const creditsInput = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const editing = useRef(false)
  const { min_gpax: minGpax, min_earned_credits: minCredits } = rules
  const maxCredits = rules.max_earned_credits ?? null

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
    return <p className="landing-glass mx-auto max-w-[640px] rounded-[18px] border p-5 text-center text-muted-foreground">{e.unsetBoth}</p>
  }

  const ready =
    (minGpax === null || (gpax !== '' && gpaxMistake(gpax, true) === null)) &&
    (minCredits === null || (credits !== '' && creditsMistake(credits, maxCredits) === null))
  const empty = (minGpax !== null && gpax === '') || (minCredits !== null && credits === '')
  const need = minGpax === null ? e.fillCredits : minCredits === null ? e.fillGpax : e.fillBoth
  const gpaxKey = gpaxMistake(gpax, left.gpax)
  const creditsKey = creditsMistake(credits, maxCredits)
  const creditsError = creditsKey === 'errOverCredits' ? e.errOverCredits(maxCredits as number) : creditsKey && e[creditsKey]
  const wrong = gpaxKey !== null || creditsKey !== null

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
    // Enter on a half-typed number: say what is missing.
    else setLeft({ gpax: true, credits: true })
  }
  const change = (name: 'gpax' | 'credits', set: (value: string) => void) => (value: string) => {
    set(value)
    setLeft((current) => ({ ...current, [name]: false }))
    setChecked(false)
  }
  const leave = (name: 'gpax' | 'credits') => () => setLeft((current) => ({ ...current, [name]: true }))
  const edit = () => {
    editing.current = true
    setChecked(false)
  }

  // docs/ui-guide.html .eq-st: form and ticket share one cell, so the ticket drops over the form.
  return (
    <div data-checker className="landing-glass relative mx-auto grid min-h-[330px] max-w-[640px] overflow-hidden rounded-[18px] border sm:min-h-[300px]">
      <form
        onSubmit={submit}
        noValidate
        className={cn(
          'flex flex-col gap-3.5 p-5 [grid-area:1/1]',
          checked ? 'invisible opacity-0 [transition:opacity_320ms,visibility_0s_320ms]' : '[transition:opacity_320ms]'
        )}
      >
        <Field id="check-gpax" label={e.gpax} value={gpax} onChange={change('gpax', setGpax)} onLeave={leave('gpax')} inputMode="decimal" hint={e.gpaxHint} mistake={gpaxKey && e[gpaxKey]} unset={minGpax === null ? e.unsetGpax : null} inputRef={gpaxInput} />
        <Field id="check-credits" label={e.credits} value={credits} onChange={change('credits', setCredits)} onLeave={leave('credits')} inputMode="numeric" hint={maxCredits === null ? e.creditsHint : e.creditsHintMax(maxCredits)} mistake={creditsError} unset={minCredits === null ? e.unsetCredits : null} inputRef={creditsInput} />
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="submit" disabled={!ready} className={cn(primaryButton, 'light-sweep disabled:pointer-events-none disabled:opacity-45')}>
            {e.check}
          </button>
          {wrong ? <p className="text-xs font-semibold text-destructive">{e.fixFirst}</p> : empty && <p className="text-xs text-muted-foreground">{need}</p>}
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          {e.privacy}
        </p>
      </form>

      {/* Always in the page, so screen readers hear the result arrive. */}
      <div role="status" className={cn('flex flex-col [grid-area:1/1]', !checked && 'pointer-events-none')}>
        <AnimatePresence>{checked && <ResultTicket rows={[gpaxRow(), creditsRow()]} headingRef={heading} onEdit={edit} />}</AnimatePresence>
      </div>
    </div>
  )
}

export function Eligibility({ landing, retry }: { landing: Landing; retry: () => void }) {
  const { t } = useLandingCopy()

  return (
    <Section id="eligibility" title={t.eligibility.title} lead={t.eligibility.lead} center>
      {landing.status === 'loading' && <Skeletons count={1} className="mx-auto max-w-xl" />}
      {landing.status === 'error' && <LoadError retry={retry} />}
      {landing.status === 'ready' && <Checker rules={landing.data.eligibility} />}
    </Section>
  )
}
