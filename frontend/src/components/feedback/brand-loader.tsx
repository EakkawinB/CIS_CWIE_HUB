'use client'

// docs/ui-guide.html "Loader แบรนด์ CWIE": a first program types, runs and prints CWIE_HUB.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useLanguage } from '@/lib/language-context'
import type { AppRole } from '@/lib/rbac'
import { cn } from '@/lib/utils'

const SLOW_AFTER_MS = 5000
/** After sign-in each of the three steps gets a third of 1.4 s before "done" (2 s in all, Night, 2026-12-20). */
const STEP_MS = 467
const DONE_MS = 333
const FADE_MS = 267

const TEXT = {
  th: {
    loading: 'กำลังโหลด…',
    slow: 'ใช้เวลานานกว่าปกติ',
    retry: 'ลองใหม่',
    checking: 'กำลังตรวจสอบการเข้าสู่ระบบ…',
    studentData: 'กำลังโหลดข้อมูลนักศึกษา…',
    data: 'กำลังโหลดข้อมูล…',
    preparing: 'กำลังเตรียม Dashboard…',
    done: 'เสร็จแล้ว กำลังเข้าหน้าหลัก…',
  },
  en: {
    loading: 'Loading…',
    slow: 'This is taking longer than usual',
    retry: 'Try again',
    checking: 'Checking your sign-in…',
    studentData: 'Loading student data…',
    data: 'Loading your data…',
    preparing: 'Preparing your dashboard…',
    done: 'Done, opening your page…',
  },
}

interface BrandLoaderProps {
  /** What the system is really doing right now. */
  step?: string
  done?: boolean
  /** After sign-in: shown at once. Other loads appear only after 200 ms. */
  intro?: boolean
  leaving?: boolean
  /** Share of the top bar that is filled. */
  progress?: number
}

export function BrandLoader({ step, done = false, intro = false, leaving = false, progress = 0.66 }: BrandLoaderProps) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (done) return
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [done])

  const late = slow && !done
  // The guide's waiting picture (other loads, and over 5 s): running, nothing printed yet.
  const waiting = !done && (!intro || late)
  const caption = done ? '✓ exit code 0' : waiting ? 'running…' : progress < 0.5 ? 'writing first program…' : progress < 0.9 ? 'running…' : 'stdout:'

  return (
    <div
      data-loader
      data-done={done || undefined}
      className={cn(
        'grid min-h-dvh place-items-center bg-background px-4 text-foreground transition-opacity duration-[267ms]',
        intro ? 'fixed inset-0 z-[100]' : 'brand-loader',
        leaving && 'opacity-0'
      )}
    >
      <div
        aria-hidden
        className={cn('fixed inset-x-0 top-0 h-[3px] origin-left bg-primary-text transition-[transform,opacity] duration-300', done && 'opacity-0 delay-200')}
        style={{ transform: `scaleX(${done ? 1 : progress})` }}
      />
      <div className="flex w-[min(270px,calc(100vw-2rem))] flex-col items-center gap-2 text-center">
        {/* The program is a picture of the wait; the step line below is what is read out. */}
        <div aria-hidden className="flex flex-col items-center gap-2 font-mono">
          <div className="whitespace-nowrap rounded-lg border border-border bg-card px-2.5 py-1 text-[12.5px] font-semibold">
            <div className="flex w-[calc(17ch+4px)] items-center">
              <span className="cwl-code block w-[17ch] flex-none overflow-hidden text-left">
                <span className="text-primary-text">print</span>(<span className="text-success">&quot;CWIE_HUB&quot;</span>)
              </span>
              <span className="cwl-cursor-code ml-px h-[1.15em] w-0.5 flex-none rounded-[1px] bg-primary-text" />
            </div>
          </div>
          <span
            className={cn(
              'rounded-full border border-border px-2.5 py-0.5 text-[11px] font-bold',
              done ? 'bg-success-bg text-success' : waiting ? 'bg-primary text-primary-foreground' : 'cwl-run bg-muted text-foreground'
            )}
          >
            ▶ Run
          </span>
          <div className={cn('flex w-[calc(8ch+6px)] items-center whitespace-nowrap text-[clamp(24px,9vw,34px)] font-extrabold leading-[1.1]', done && 'text-success')}>
            <span data-output className={cn('block flex-none overflow-hidden text-left', waiting ? 'w-0' : 'cwl-output w-[8ch]')}>
              CWIE_HUB
            </span>
            <span
              className={cn(
                'ml-0.5 h-[1.15em] w-[3px] flex-none rounded-[1px]',
                done ? 'bg-success' : cn('bg-primary-text', waiting ? 'cwl-cursor-waiting' : 'cwl-cursor-output')
              )}
            />
          </div>
          {!late && <p className={cn('text-xs font-semibold text-muted-foreground', done && 'text-success')}>{caption}</p>}
        </div>
        <p role="status" aria-live="polite" className={cn('text-sm text-muted-foreground', done && 'font-semibold text-success', late && 'font-medium text-foreground')}>
          {done ? `✓ ${t.done}` : late ? t.slow : (step ?? t.loading)}
        </p>
        {late && (
          <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">
            {t.retry}
          </button>
        )}
      </div>
    </div>
  )
}

const noChange = () => () => {}
const useReducedMotion = () =>
  useSyncExternalStore(noChange, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches, () => false)

/**
 * The 2-second sequence after sign-in. It holds at step 3 until the home page has
 * its data, however long that takes; with reduced motion it leaves as soon as it can.
 */
export function SignInLoader({ authed, ready, role, onDone }: { authed: boolean; ready: boolean; role: AppRole | null; onDone: () => void }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const still = useReducedMotion()
  // 1-3 are the steps on screen; 4 means step 3 has had its time.
  const [at, setAt] = useState(1)
  const [minimum, setMinimum] = useState(false)
  const [stage, setStage] = useState<'playing' | 'done' | 'leaving'>('playing')

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimum(true), STEP_MS)
    return () => window.clearTimeout(timer)
  }, [])

  // Step 1 ends only when the sign-in check has answered; no step is ever skipped.
  useEffect(() => {
    if (at === 4 || (at === 1 && !(authed && minimum))) return
    const timer = window.setTimeout(() => setAt(at + 1), at === 1 ? 0 : STEP_MS)
    return () => window.clearTimeout(timer)
  }, [at, authed, minimum])

  useEffect(() => {
    if (stage === 'leaving') {
      const timer = window.setTimeout(onDone, FADE_MS)
      return () => window.clearTimeout(timer)
    }
    if (stage === 'done') {
      const timer = window.setTimeout(still ? onDone : () => setStage('leaving'), still ? 0 : DONE_MS)
      return () => window.clearTimeout(timer)
    }
    if (!ready || (!still && at < 4)) return
    // Deferred so that a page that has just mounted can still report its own load.
    const timer = window.setTimeout(() => setStage('done'), 0)
    return () => window.clearTimeout(timer)
  }, [stage, ready, at, still, onDone])

  const number = Math.min(at, 3)
  const step = number === 1 ? t.checking : number === 2 ? (role === 'student' ? t.studentData : t.data) : t.preparing

  return (
    <BrandLoader
      intro
      step={step}
      done={stage !== 'playing'}
      leaving={stage === 'leaving'}
      progress={[0.33, 0.66, 0.92][number - 1]}
    />
  )
}
