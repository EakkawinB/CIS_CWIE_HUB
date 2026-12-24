'use client'

// docs/ui-guide.html "คำขอลงทะเบียน (เจ้าหน้าที่ภาควิชา)". One request at a time: no bulk approval (R12).
import { useCallback, useEffect, useState } from 'react'
import { Check, Clock, TriangleAlert, X } from 'lucide-react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { ApiError, registrationReviewApi, type ReviewItem } from '@/lib/api'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'

const TEXT = {
  th: {
    title: 'คำขอลงทะเบียน',
    waiting: (n: number) => `รออนุมัติ ${n}`,
    code: 'รหัส',
    name: 'ชื่อ',
    credits: 'หน่วยกิต',
    check: 'ผลตรวจระบบ',
    actions: 'การดำเนินการ',
    passed: 'ผ่าน',
    failed: 'ไม่ถึงเกณฑ์',
    below: { min_gpax: 'GPAX', min_earned_credits: 'หน่วยกิต' },
    lower: (label: string, value: number, limit: number) => `${label} ${value} ต่ำกว่า ${limit}`,
    approve: 'อนุมัติ',
    reject: 'ไม่อนุมัติ',
    note: 'ทุกคำขอมาที่นี่ ไม่ว่าระบบตรวจผ่านหรือไม่ เจ้าหน้าที่ภาควิชาเปิด transcript ดูแล้วตัดสินเอง',
    empty: 'ไม่มีคำขอที่รออนุมัติ',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    retry: 'ลองใหม่',
    rejectTitle: 'ไม่อนุมัติคำขอลงทะเบียน',
    reason: 'เหตุผล (ส่งให้นักศึกษาทางอีเมล)',
    reasonMissing: 'กรุณากรอกเหตุผล',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    approved: 'อนุมัติแล้ว',
    rejected: 'บันทึกว่าไม่อนุมัติแล้ว',
    mailFailed: (name: string) =>
      `บันทึกผลของ ${name} แล้ว แต่ส่งอีเมลแจ้งนักศึกษาไม่สำเร็จ กรุณาแจ้งนักศึกษาโดยตรง`,
    decided: 'คำขอนี้ถูกตัดสินไปแล้ว',
    actionFailed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    fileFailed: 'เปิดไฟล์ไม่สำเร็จ กรุณาลองใหม่',
    email: 'อีเมล',
    onRoster: 'ในรายชื่อ',
    warnings: {
      not_on_roster: 'ไม่อยู่ในรายชื่อ',
      name_differs: 'ชื่อไม่ตรงกับรายชื่อ',
      email_differs: 'อีเมลไม่ตรงกับรายชื่อ',
      email_not_id: 'รหัสในอีเมลไม่ตรงกับรหัสที่กรอก',
      duplicate: 'มีคำขออื่นที่ใช้รหัสหรืออีเมลเดียวกัน',
    },
    blocked: {
      already_approved: 'รหัสนี้อนุมัติแล้ว อนุมัติซ้ำไม่ได้',
      email_in_use: 'อีเมลนี้เป็นของบัญชีอื่น อนุมัติไม่ได้',
    },
    confirmTitle: 'ข้อมูลไม่ตรง ยืนยันการอนุมัติ',
    confirmBody: 'เมื่ออนุมัติ ระบบจะเขียนชื่อ รหัส และอีเมลตามที่กรอกลงข้อมูลนักศึกษา อีเมลนี้จะใช้เข้าสู่ระบบ',
    confirmBodyRoster: 'เมื่ออนุมัติ ระบบจะเขียนชื่อตามที่กรอกลงข้อมูลนักศึกษา อีเมลเข้าสู่ระบบยังเป็นอีเมลเดิมในรายชื่อ อีเมลที่กรอกจะไม่ถูกใช้',
    confirmApprove: 'ยืนยันอนุมัติ',
  },
  en: {
    title: 'Registration requests',
    waiting: (n: number) => `${n} waiting`,
    code: 'Student ID',
    name: 'Name',
    credits: 'Credits',
    check: 'System check',
    actions: 'Actions',
    passed: 'Passed',
    failed: 'Below the rule',
    below: { min_gpax: 'GPAX', min_earned_credits: 'Credits' },
    lower: (label: string, value: number, limit: number) => `${label} ${value} is below ${limit}`,
    approve: 'Approve',
    reject: 'Reject',
    note: 'Every request arrives here, whether the system check passed or not. Department staff open the transcript and decide',
    empty: 'No request is waiting',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
    retry: 'Try again',
    rejectTitle: 'Reject this registration',
    reason: 'Reason (sent to the student by e-mail)',
    reasonMissing: 'Please enter a reason',
    cancel: 'Cancel',
    close: 'Close',
    approved: 'Approved',
    rejected: 'Rejected',
    mailFailed: (name: string) =>
      `The decision for ${name} is saved, but the e-mail could not be sent. Please tell the student directly`,
    decided: 'This request has already been decided',
    actionFailed: 'That did not work. Please try again',
    fileFailed: 'Could not open the file. Please try again',
    email: 'Email',
    onRoster: 'On the roster',
    warnings: {
      not_on_roster: 'Not on the roster',
      name_differs: 'Name differs from the roster',
      email_differs: 'Email differs from the roster',
      email_not_id: 'The ID in the email differs from the typed ID',
      duplicate: 'Another request uses the same ID or email',
    },
    blocked: {
      already_approved: 'This ID is already approved and cannot be approved again',
      email_in_use: 'This email belongs to another account. It cannot be approved',
    },
    confirmTitle: 'The details differ. Confirm the approval',
    confirmBody: 'Approving writes the typed name, ID and email to the student record. This email will be used to sign in',
    confirmBodyRoster: 'Approving writes the typed name to the student record. Sign-in stays with the email already on the roster. The typed email is not used',
    confirmApprove: 'Confirm approval',
  },
}

type Text = (typeof TEXT)['th']

const small =
  'inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg px-2.5 text-[13px] font-semibold transition-[opacity,background-color] duration-150 disabled:pointer-events-none disabled:opacity-45 pointer-coarse:min-h-11'
const filled = cn(small, 'bg-primary text-primary-foreground hover:opacity-90')
const outline = cn(small, 'border border-border bg-card text-foreground hover:bg-muted')
const fullName = (item: ReviewItem) => `${item.first_name} ${item.last_name}`

function CheckResult({ item, t }: { item: ReviewItem; t: Text }) {
  const Icon = item.auto_check_passed ? Check : X
  return (
    <div>
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
          item.auto_check_passed ? 'bg-success-bg text-success' : 'bg-destructive-bg text-destructive'
        )}
      >
        <Icon className="size-3.5" aria-hidden />
        {item.auto_check_passed ? t.passed : t.failed}
      </span>
      {item.checks
        .filter((check) => !check.passed)
        .map((check) => (
          <p key={check.rule} className="mt-1 text-xs text-muted-foreground">
            {t.lower(t.below[check.rule], check.value, check.limit)}
          </p>
        ))}
    </div>
  )
}

/** Differences from the roster are shown in red (R25). "Not on the roster" is a label, not a mismatch. */
const needsConfirm = (item: ReviewItem) => item.warnings.some((warning) => warning !== 'not_on_roster')

function Identity({ item, t }: { item: ReviewItem; t: Text }) {
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <p className="text-muted-foreground">{item.email}</p>
      {item.roster && needsConfirm(item) && (
        <p className="text-xs text-muted-foreground">
          {t.onRoster}: {item.roster.first_name} {item.roster.last_name} · {item.roster.email}
        </p>
      )}
      {item.warnings.map((warning) => (
        <p
          key={warning}
          className={cn(
            'mt-1 flex items-start gap-1 text-xs font-semibold',
            warning === 'not_on_roster' ? 'text-warning' : 'text-destructive'
          )}
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t.warnings[warning]}
        </p>
      ))}
      {item.blocked && (
        <p className="mt-1 flex items-start gap-1 text-xs font-semibold text-destructive">
          <X className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t.blocked[item.blocked]}
        </p>
      )}
    </div>
  )
}

export function StaffRegistrationQueue() {
  const { language } = useLanguage()
  const t: Text = TEXT[language]
  const [items, setItems] = useState<ReviewItem[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [mailFailed, setMailFailed] = useState<string[]>([])
  const [target, setTarget] = useState<ReviewItem | null>(null)
  const [reason, setReason] = useState('')
  const [reasonMissing, setReasonMissing] = useState(false)
  const [rejectFailed, setRejectFailed] = useState(false)
  // The flagged request waiting for the second click.
  const [confirming, setConfirming] = useState<ReviewItem | null>(null)

  const load = useCallback(
    () =>
      registrationReviewApi
        .list()
        .then((queue) => {
          setItems(queue.items)
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    []
  )

  useEffect(() => {
    void load()
  }, [load])

  const decide = async (item: ReviewItem, rejection: string | null, confirmed = false) => {
    setBusy(item.registration_id)
    setProblem(null)
    setRejectFailed(false)
    try {
      const result =
        rejection === null
          ? await registrationReviewApi.approve(item.registration_id, confirmed)
          : await registrationReviewApi.reject(item.registration_id, rejection)
      dashboardToast(result.status === 'approved' ? t.approved : t.rejected)
      if (!result.email_sent) setMailFailed((names) => [...names, fullName(item)])
      setTarget(null)
      setConfirming(null)
      setReason('')
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined
      const decided = code === 'already_decided'
      // A refusal that did not get through stays open, with the reason still typed.
      if (rejection !== null && !decided) setRejectFailed(true)
      else {
        // The roster or another request changed since the list was read: the reload shows why.
        const changed = code === 'needs_confirm' || code === 'conflict'
        setProblem(
          decided
            ? t.decided
            : code === 'already_approved' || code === 'email_in_use'
              ? t.blocked[code]
              : changed
                ? t.warnings.duplicate
                : t.actionFailed
        )
        setTarget(null)
        setConfirming(null)
      }
    } finally {
      await load()
      setBusy(null)
    }
  }

  const openTranscript = async (item: ReviewItem) => {
    // Opened before the request so the browser still sees it as the click's own tab.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    setProblem(null)
    try {
      const { url } = await registrationReviewApi.transcript(item.registration_id)
      if (tab) tab.location.replace(url)
      else window.location.assign(url)
    } catch {
      tab?.close()
      setProblem(t.fileFailed)
    }
  }

  const confirmRejection = () => {
    if (!target) return
    if (!reason.trim()) {
      setReasonMissing(true)
      return
    }
    void decide(target, reason.trim())
  }

  const pdf = (item: ReviewItem) => (
    <button
      type="button"
      onClick={() => void openTranscript(item)}
      className="min-h-8 font-semibold text-primary-text underline underline-offset-2 pointer-coarse:min-h-11"
    >
      PDF
    </button>
  )

  const actions = (item: ReviewItem) => (
    <div className="flex gap-2">
      <button
        type="button"
        className={filled}
        disabled={busy !== null || item.blocked !== null}
        onClick={() => (needsConfirm(item) ? setConfirming(item) : void decide(item, null))}
      >
        {t.approve}
      </button>
      <button
        type="button"
        className={outline}
        disabled={busy !== null}
        onClick={() => {
          setTarget(item)
          setReason('')
          setReasonMissing(false)
          setRejectFailed(false)
        }}
      >
        {t.reject}
      </button>
    </div>
  )

  return (
    <section id="staff-registration-queue" className="overflow-hidden rounded-[14px] border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
        <h3 className="text-[17px] font-semibold text-foreground">{t.title}</h3>
        {items !== null ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning-bg px-2.5 py-0.5 text-xs font-semibold text-warning">
            <Clock className="size-3.5" aria-hidden />
            {t.waiting(items.length)}
          </span>
        ) : null}
      </div>

      {problem ? (
        <p role="alert" className="mx-4 mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      {mailFailed.map((name) => (
        <p key={name} role="alert" className="mx-4 mb-3 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">
          {t.mailFailed(name)}
        </p>
      ))}

      {loadFailed ? (
        <div className="px-4 pb-4 text-sm">
          <p role="alert" className="text-destructive">
            {t.loadFailed}
          </p>
          <button type="button" className={cn(outline, 'mt-2')} onClick={() => void load()}>
            {t.retry}
          </button>
        </div>
      ) : items === null ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t.loading}</p>
      ) : items.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-sm [&_td]:border-b [&_td]:border-border [&_td]:px-2.5 [&_td]:py-2 [&_th]:border-b [&_th]:border-border [&_th]:bg-muted [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground">
              <caption className="sr-only">{t.title}</caption>
              <thead>
                <tr>
                  <th>{t.code}</th>
                  <th>{t.name}</th>
                  <th>GPAX</th>
                  <th>{t.credits}</th>
                  <th>Transcript</th>
                  <th>{t.check}</th>
                  <th>
                    <span className="sr-only">{t.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.registration_id} className="align-middle hover:bg-primary-soft">
                    <td>{item.student_code}</td>
                    <td>
                      <p>{fullName(item)}</p>
                      <Identity item={item} t={t} />
                    </td>
                    <td>{item.gpax.toFixed(2)}</td>
                    <td>{item.earned_credits}</td>
                    <td>{pdf(item)}</td>
                    <td>
                      <CheckResult item={item} t={t} />
                    </td>
                    <td>{actions(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 px-4 pb-3 md:hidden">
            {items.map((item) => (
              <article key={item.registration_id} className="rounded-xl border border-border p-3 text-sm">
                <p className="font-semibold text-foreground">{fullName(item)}</p>
                <p className="text-muted-foreground">{item.student_code}</p>
                <Identity item={item} t={t} />
                <p className="mt-2">
                  GPAX {item.gpax.toFixed(2)} · {t.credits} {item.earned_credits}
                </p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <CheckResult item={item} t={t} />
                  <span className="text-muted-foreground">Transcript {pdf(item)}</span>
                </div>
                <div className="mt-3">{actions(item)}</div>
              </article>
            ))}
          </div>
        </>
      )}
      <p className="px-4 py-2.5 text-[13px] text-muted-foreground">{t.note}</p>

      <DashboardDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
        title={t.confirmTitle}
        description={confirming ? `${fullName(confirming)} · ${confirming.student_code}` : undefined}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" className={cn(outline, 'min-h-10 px-4 text-sm')} onClick={() => setConfirming(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              className={cn(filled, 'min-h-10 px-4 text-sm')}
              disabled={busy !== null}
              onClick={() => confirming && void decide(confirming, null, true)}
            >
              {t.confirmApprove}
            </button>
          </>
        }
      >
        {confirming ? (
          <div className="text-sm">
            <Identity item={confirming} t={t} />
            <p className="mt-3">{confirming.roster ? t.confirmBodyRoster : t.confirmBody}</p>
          </div>
        ) : null}
      </DashboardDialog>

      <DashboardDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null)
        }}
        title={t.rejectTitle}
        description={target ? `${fullName(target)} · ${target.student_code}` : undefined}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" className={cn(outline, 'min-h-10 px-4 text-sm')} onClick={() => setTarget(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              className={cn(filled, 'min-h-10 px-4 text-sm')}
              disabled={busy !== null}
              onClick={confirmRejection}
            >
              {t.reject}
            </button>
          </>
        }
      >
        <label htmlFor="reject-reason" className="block text-sm font-semibold">
          {t.reason}
        </label>
        <textarea
          id="reject-reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value)
            setReasonMissing(false)
          }}
          aria-invalid={reasonMissing || undefined}
          className="mt-1 w-full rounded-[10px] border border-input bg-card px-3 py-2 text-[15px] outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
        />
        {reasonMissing ? (
          <p role="alert" className="mt-1 text-[13px] text-destructive">
            {t.reasonMissing}
          </p>
        ) : null}
        {rejectFailed ? (
          <p role="alert" className="mt-1 text-[13px] text-destructive">
            {t.actionFailed}
          </p>
        ) : null}
      </DashboardDialog>
    </section>
  )
}
