'use client'

// The page behind the emailed invitation (R5). docs/ui-guide.html p-accept; no sign-in needed.
import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Moon, Sun } from 'lucide-react'
import { MotionConfig } from 'motion/react'

import { OtpDialog, requestsLeft, type RequestsLeft } from '@/components/auth/otp-dialog'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeProvider, useTheme } from '@/components/theme-provider'
import { toast } from '@/components/ui/toast'
import { authApi } from '@/lib/api'
import { translateError } from '@/lib/auth-errors'
import { useAuth } from '@/lib/auth-context'
import { authCopy } from '@/lib/copy/auth'
import { useLanguage } from '@/lib/language-context'
import { getApiRefusal, invitationLinkApi, type InvitationViewDto } from '@/src/services/api'

const TEXT = {
  th: {
    title: 'ตอบรับเป็นพี่เลี้ยง',
    hello: (name: string) => `สวัสดี คุณ${name}`,
    student: 'นักศึกษา',
    company: 'บริษัท',
    period: 'ช่วงฝึก',
    advisor: 'อาจารย์ที่ปรึกษา',
    accept: 'ตอบรับ',
    accepting: 'กำลังบันทึก…',
    scanners: 'เปิดลิงก์อย่างเดียวยังไม่ถือว่าตอบรับ ต้องกดปุ่มนี้ เพราะระบบสแกนอีเมลของบางบริษัทเปิดลิงก์เอง',
    hasAccount: 'มีบัญชีพี่เลี้ยงอยู่แล้ว',
    hasAccountBody: 'ยืนยัน OTP ก่อน แล้วระบบผูกนักศึกษาคนนี้กับบัญชีเดิม',
    sendCode: 'ส่งรหัส OTP',
    expired: 'ลิงก์หมดอายุ',
    expiredBody: 'ลิงก์เกิน 7 วันแล้ว',
    ask: 'ขอลิงก์ใหม่',
    asked: 'ส่งคำขอแล้ว เจ้าหน้าที่ส่งใหม่ ลิงก์เดิมใช้ไม่ได้ทันที',
    askNote: 'เจ้าหน้าที่ส่งใหม่ ลิงก์เดิมใช้ไม่ได้ทันที',
    used: 'ลิงก์ใช้แล้ว',
    usedBody: 'ตอบรับไปแล้ว ลิงก์นี้ใช้ซ้ำไม่ได้',
    signedOut: 'ยังไม่ได้เข้าสู่ระบบ',
    invalid: 'ลิงก์ใช้ไม่ได้',
    invalidBody: 'เปิดลิงก์จากอีเมลคำเชิญฉบับล่าสุดอีกครั้ง หรือติดต่อเจ้าหน้าที่ภาควิชา',
    signIn: 'เข้าสู่ระบบ',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    retry: 'ลองใหม่',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: 'Accept the mentor invitation',
    hello: (name: string) => `Hello, ${name}`,
    student: 'Student',
    company: 'Company',
    period: 'Internship',
    advisor: 'Advisor',
    accept: 'Accept',
    accepting: 'Saving…',
    scanners: 'Opening the link does not accept it. Press the button: some company mail scanners open links on their own.',
    hasAccount: 'You already have a mentor account',
    hasAccountBody: 'Confirm a one-time code, then this student is linked to your account',
    sendCode: 'Send the code',
    expired: 'Link expired',
    expiredBody: 'The link is more than 7 days old',
    ask: 'Ask for a new link',
    asked: 'Request sent. Staff send a new link and this one stops working',
    askNote: 'Staff send a new link and this one stops working',
    used: 'Link already used',
    usedBody: 'Already accepted. This link cannot be used again',
    signedOut: 'Not signed in',
    invalid: 'This link does not work',
    invalidBody: 'Open the link in the newest invitation email, or contact the department staff',
    signIn: 'Sign in',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
    retry: 'Try again',
    failed: 'That did not work. Please try again',
  },
}

const primary =
  'inline-flex min-h-11 items-center justify-center rounded-[10px] bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50'
const outlined =
  'inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border bg-card px-5 text-sm font-semibold hover:bg-muted'

const day = (value: string | null, language: 'th' | 'en', year = true) =>
  value
    ? new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        year: year ? 'numeric' : undefined,
        timeZone: 'Asia/Bangkok',
      }).format(new Date(value))
    : '-'

/** "5 ม.ค. – 30 เม.ย. 2570": the year once when both days share it. */
const period = (from: string | null, to: string | null, language: 'th' | 'en') =>
  `${day(from, language, from?.slice(0, 4) !== to?.slice(0, 4))} – ${day(to, language)}`

type Step = 'loading' | 'failed' | InvitationViewDto['state'] | 'code'

function Invitation() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const router = useRouter()
  const { refresh } = useAuth()
  // Read once from the fragment, then taken out of the address bar; kept in memory only.
  const token = useRef<string | null>(null)
  const [view, setView] = useState<InvitationViewDto | null>(null)
  const [step, setStep] = useState<Step>('loading')
  const [busy, setBusy] = useState(false)
  const [asked, setAsked] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [codeRequests, setCodeRequests] = useState<{ requests: RequestsLeft | null } | null>(null)

  const load = useCallback(
    () =>
      // No token is an answer like any other: the link does not work.
      (token.current
        ? invitationLinkApi.view(token.current)
        : Promise.resolve({ state: 'invalid' } as InvitationViewDto)
      )
        .then((loaded) => {
          setView(loaded)
          setStep(loaded.state ?? 'invalid')
        })
        .catch(() => setStep('failed')),
    []
  )

  useEffect(() => {
    if (token.current === null) {
      token.current = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? ''
      window.history.replaceState(null, '', window.location.pathname)
    }
    void load()
  }, [load])

  const accept = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await invitationLinkApi.accept(token.current as string)
      // Read the new session before going where only a mentor may go.
      await refresh()
      router.replace('/mentor')
      return
    } catch (failure) {
      const code = getApiRefusal(failure)?.code
      if (code === 'otp_required') setStep('code')
      else if (code === 'used' || code === 'expired') setStep(code)
      else if (code === 'invalid') setStep('invalid')
      else setProblem(language === 'th' ? (getApiRefusal(failure)?.message ?? t.failed) : t.failed)
    }
    setBusy(false)
  }

  const sendCode = async () => {
    setBusy(true)
    setProblem(null)
    try {
      const sent = await authApi.requestOtp(view?.email as string)
      setCodeRequests({ requests: requestsLeft(sent) })
    } catch (failure) {
      setProblem(translateError(failure, language))
    }
    setBusy(false)
  }

  const askForNewLink = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await invitationLinkApi.askForNewLink(token.current as string)
      setAsked(true)
      toast.info(t.asked)
    } catch {
      setProblem(t.failed)
    }
    setBusy(false)
  }

  const dead = (title: string, body: string) => (
    <>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{body}</p>
    </>
  )

  return (
    <div className="w-full max-w-[520px] rounded-[14px] border border-border bg-card p-5">
      {problem ? (
        <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      {step === 'loading' ? (
        <p className="text-sm text-muted-foreground">{t.loading}</p>
      ) : step === 'failed' ? (
        <>
          <p role="alert" className="mb-3 text-sm text-destructive">
            {t.loadFailed}
          </p>
          <button
            type="button"
            className={outlined}
            onClick={() => {
              setStep('loading')
              void load()
            }}
          >
            {t.retry}
          </button>
        </>
      ) : step === 'open' && view ? (
        <>
          <h1 className="text-xl font-bold">{t.title}</h1>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">{t.hello(view.mentor_name ?? '')}</p>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,150px),1fr))] gap-x-4 gap-y-2.5">
            {[
              [t.student, `${view.student_name} · ${view.student_code ?? '-'}`],
              [t.company, view.company_name],
              [t.period, period(view.start_date, view.end_date, language)],
              [t.advisor, view.advisor_name ?? '-'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <button type="button" disabled={busy} className={`mt-4 ${primary}`} onClick={() => void accept()}>
            {busy ? t.accepting : t.accept}
          </button>
          <p className="mt-3 text-xs text-muted-foreground">{t.scanners}</p>
        </>
      ) : step === 'code' ? (
        <>
          {dead(t.hasAccount, t.hasAccountBody)}
          <button type="button" disabled={busy} className={primary} onClick={() => void sendCode()}>
            {t.sendCode}
          </button>
        </>
      ) : step === 'expired' ? (
        <>
          {dead(t.expired, t.expiredBody)}
          <button type="button" disabled={busy || asked} className={primary} onClick={() => void askForNewLink()}>
            {t.ask}
          </button>
          <p className="mt-3 text-xs text-muted-foreground">{asked ? t.asked : t.askNote}</p>
        </>
      ) : (
        <>
          {step === 'used' ? dead(t.used, t.usedBody) : dead(t.invalid, t.invalidBody)}
          <Link href="/login" className={outlined}>
            {t.signIn}
          </Link>
        </>
      )}
      {codeRequests ? (
        <OtpDialog
          email={view?.email as string}
          initialRequests={codeRequests.requests}
          onClose={() => setCodeRequests(null)}
          onVerified={() => {
            setCodeRequests(null)
            void accept()
          }}
        />
      ) : null}
    </div>
  )
}

function TopBar() {
  const { language } = useLanguage()
  const { theme, toggleTheme } = useTheme()
  const t = authCopy[language]
  const { user, isLoading } = useAuth()

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6">
      <Link href="/" className="flex min-h-11 items-center gap-2 text-sm font-semibold">
        <Image src="/cis-kmutnb-logo.png" alt="" width={44} height={32} className="h-8 w-auto object-contain" />
        CWIE Hub
      </Link>
      <div className="flex items-center gap-1">
        {!isLoading && !user ? <span className="text-xs text-muted-foreground">{TEXT[language].signedOut}</span> : null}
        <LanguageSwitcher />
        <button type="button" onClick={toggleTheme} className="grid size-11 place-items-center rounded-lg hover:bg-muted" aria-label={theme === 'dark' ? t.light : t.dark}>
          {theme === 'dark' ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
        </button>
      </div>
    </header>
  )
}

export default function MentorInvitationPage() {
  return (
    <ThemeProvider>
      <MotionConfig reducedMotion="user">
        <div className="flex min-h-dvh flex-col">
          <TopBar />
          <main className="flex flex-1 flex-col items-center px-4 py-6">
            <Invitation />
          </main>
        </div>
      </MotionConfig>
    </ThemeProvider>
  )
}
