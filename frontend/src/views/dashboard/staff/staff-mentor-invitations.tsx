'use client'

// Staff check what a student typed and send the invitation (R5). docs/ui-guide.html p-invites.
// Not drawn in the guide, approved by Night (R37): ending a mentor, cancelling a sent
// invitation behind a confirm box (a mistyped address must not keep a working link) and
// the new-link mark.
import { useCallback, useEffect, useState } from 'react'
import { Mail } from 'lucide-react'

import { DashboardDialog, dashboardToast, type DashboardTone } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import { mentorInvitationsApi, type InvitationRowDto } from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { refusalText } from '../application-status'
import { field, filled, outline, table } from './guide-styles'

const TEXT = {
  th: {
    title: 'คำเชิญพี่เลี้ยง',
    mentor: 'พี่เลี้ยง',
    student: 'นักศึกษา',
    status: 'สถานะ',
    actions: 'การดำเนินการ',
    pending: 'รอตรวจ',
    sent: (day: string) => `ส่งแล้ว · หมด ${day}`,
    accepted: 'ตอบรับแล้ว',
    expired: 'หมดอายุ',
    cancelled: 'ยกเลิกแล้ว',
    asked: 'ขอลิงก์ใหม่',
    cancel: 'ยกเลิก',
    send: 'ส่งคำเชิญ',
    again: 'ส่งใหม่',
    note: 'กดส่งคำเชิญแล้วระบบส่งอีเมลทันที ลิงก์ใช้ได้ 7 วัน ส่งใหม่แล้วลิงก์เดิมใช้ไม่ได้ ที่ฝึกหนึ่งแห่งมีคำเชิญที่ยังไม่จบได้ครั้งละหนึ่งรายการ',
    empty: 'ยังไม่มีคำเชิญพี่เลี้ยง',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    retry: 'ลองใหม่',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    mailSent: 'ส่งคำเชิญแล้ว',
    mailFailed: 'ส่งอีเมลไม่สำเร็จ คำเชิญกลับไปเป็น "รอตรวจ"',
    cancelledDone: 'ยกเลิกคำเชิญแล้ว',
    withdrawTitle: (mentor: string) => `ยกเลิกคำเชิญที่ส่งถึง ${mentor}?`,
    withdrawBody: 'ลิงก์ในอีเมลที่ส่งไปแล้วจะใช้ไม่ได้ทันที',
    withdraw: 'ยกเลิกคำเชิญ',
    back: 'กลับ',
    end: 'จบการดูแล',
    endTitle: (mentor: string, student: string) => `จบการดูแลของ ${mentor} กับ ${student}?`,
    endBody: 'ชั่วโมงที่พี่เลี้ยงอนุมัติแล้วยังอยู่ นักศึกษากรอกพี่เลี้ยงคนใหม่ได้',
    reason: 'เหตุผล',
    close: 'ปิด',
    ended: 'จบการดูแลแล้ว',
  },
  en: {
    title: 'Mentor invitations',
    mentor: 'Mentor',
    student: 'Student',
    status: 'Status',
    actions: 'Actions',
    pending: 'Pending review',
    sent: (day: string) => `Sent · expires ${day}`,
    accepted: 'Accepted',
    expired: 'Expired',
    cancelled: 'Cancelled',
    asked: 'Asked for a new link',
    cancel: 'Cancel',
    send: 'Send invite',
    again: 'Send again',
    note: 'Sending emails the mentor at once. The link works for 7 days; sending again voids the old one. A placement has one unfinished invitation at a time.',
    empty: 'No mentor invitations yet',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
    retry: 'Try again',
    failed: 'That did not work. Please try again',
    mailSent: 'Invitation sent',
    mailFailed: 'The email did not go out. The invitation is waiting for review again',
    cancelledDone: 'Invitation cancelled',
    withdrawTitle: (mentor: string) => `Cancel the invitation sent to ${mentor}?`,
    withdrawBody: 'The link in the email that was sent stops working at once',
    withdraw: 'Cancel invitation',
    back: 'Go back',
    end: 'End mentoring',
    endTitle: (mentor: string, student: string) => `End ${mentor}'s mentoring of ${student}?`,
    endBody: 'Approved hours stay. The student can enter a new mentor',
    reason: 'Reason',
    close: 'Close',
    ended: 'Mentoring ended',
  },
}

const TONE: Record<InvitationRowDto['status'], DashboardTone> = {
  pending_review: 'warning',
  sent: 'info',
  accepted: 'success',
  expired: 'destructive',
  cancelled: 'neutral',
}

const shortDay = (value: string, language: 'th' | 'en') =>
  new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Bangkok',
  }).format(new Date(value))

export function StaffMentorInvitations({
  onEndAssignment,
}: {
  onEndAssignment: (assignmentId: string, reason: string) => Promise<void>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [rows, setRows] = useState<InvitationRowDto[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [ending, setEnding] = useState<InvitationRowDto | null>(null)
  const [withdrawing, setWithdrawing] = useState<InvitationRowDto | null>(null)
  const [reason, setReason] = useState('')

  const load = useCallback(
    () =>
      mentorInvitationsApi
        .list()
        .then((loaded) => {
          if (!Array.isArray(loaded)) throw new Error('unexpected shape')
          setRows(loaded)
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    []
  )
  useEffect(() => {
    void load()
  }, [load])

  const act = async (step: () => Promise<void>) => {
    setBusy(true)
    setProblem(null)
    try {
      await step()
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    await load()
    setBusy(false)
  }

  const send = (row: InvitationRowDto) =>
    act(async () => {
      const sent = await mentorInvitationsApi.send(row.invitation_id)
      if (sent.email_sent === false) setProblem(t.mailFailed)
      else dashboardToast(t.mailSent)
    })

  const cancel = (row: InvitationRowDto) =>
    act(async () => {
      await mentorInvitationsApi.cancel(row.invitation_id)
      dashboardToast(t.cancelledDone)
    })

  const label = (row: InvitationRowDto) =>
    row.status === 'sent' && row.expires_at
      ? t.sent(shortDay(row.expires_at, language))
      : row.status === 'pending_review'
        ? t.pending
        : row.status === 'accepted'
          ? t.accepted
          : row.status === 'expired'
            ? t.expired
            : t.cancelled

  return (
    <div id="staff-mentors-module">
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{t.title}</h2>
      {problem ? (
        <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      <div className="rounded-[14px] border border-border bg-card p-4">
        {loadFailed ? (
          <div className="text-sm">
            <p role="alert" className="text-destructive">
              {t.loadFailed}
            </p>
            <button type="button" onClick={() => void load()} className={`mt-2 ${outline}`}>
              {t.retry}
            </button>
          </div>
        ) : rows === null ? (
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <div className="relative overflow-x-auto">
            <table className={cn(table, '[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap')}>
              <thead>
                <tr>
                  <th>{t.mentor}</th>
                  <th>{t.student}</th>
                  <th>{t.status}</th>
                  <th>
                    <span className="sr-only">{t.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.invitation_id}>
                    <td>
                      {row.mentor_name}
                      <div className="text-xs text-muted-foreground">{row.email}</div>
                    </td>
                    <td>{row.student_name}</td>
                    <td>
                      <span className="flex flex-wrap items-center gap-1">
                        <ApplicationBadge label={label(row)} tone={TONE[row.status]} icon={row.status === 'sent' ? Mail : true} />
                        {row.status === 'expired' && row.resend_requested_at ? (
                          <ApplicationBadge label={t.asked} tone="warning" />
                        ) : null}
                      </span>
                    </td>
                    <td>
                      <div className="flex justify-end gap-2">
                        {row.status === 'pending_review' ? (
                          <>
                            <button type="button" disabled={busy} className={outline} onClick={() => void cancel(row)}>
                              {t.cancel}
                            </button>
                            <button type="button" disabled={busy} className={filled} onClick={() => void send(row)}>
                              {t.send}
                            </button>
                          </>
                        ) : row.status === 'sent' ? (
                          <button type="button" disabled={busy} className={outline} onClick={() => setWithdrawing(row)}>
                            {t.cancel}
                          </button>
                        ) : row.status === 'expired' ? (
                          <button type="button" disabled={busy} className={outline} onClick={() => void send(row)}>
                            {t.again}
                          </button>
                        ) : row.status === 'accepted' && row.assignment_id ? (
                          <button
                            type="button"
                            disabled={busy}
                            className={outline}
                            onClick={() => {
                              setReason('')
                              setEnding(row)
                            }}
                          >
                            {t.end}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{t.note}</p>
      </div>

      <DashboardDialog
        open={withdrawing !== null}
        onOpenChange={(open) => !open && setWithdrawing(null)}
        title={withdrawing ? t.withdrawTitle(withdrawing.mentor_name) : ''}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" className={outline} onClick={() => setWithdrawing(null)}>
              {t.back}
            </button>
            <button
              type="button"
              className={filled}
              disabled={busy}
              onClick={() => {
                const row = withdrawing
                setWithdrawing(null)
                if (row) void cancel(row)
              }}
            >
              {t.withdraw}
            </button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">{t.withdrawBody}</p>
      </DashboardDialog>

      <DashboardDialog
        open={ending !== null}
        onOpenChange={(open) => !open && setEnding(null)}
        title={ending ? t.endTitle(ending.mentor_name, ending.student_name) : ''}
        description={t.endBody}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" className={outline} onClick={() => setEnding(null)}>
              {t.cancel}
            </button>
            <button
              type="button"
              className={filled}
              disabled={busy || !reason.trim()}
              onClick={() => {
                const row = ending
                setEnding(null)
                if (row?.assignment_id)
                  void act(async () => {
                    await onEndAssignment(row.assignment_id as string, reason.trim())
                    dashboardToast(t.ended)
                  })
              }}
            >
              {t.end}
            </button>
          </>
        }
      >
        <label className="block text-sm font-semibold">
          {t.reason}
          <textarea value={reason} maxLength={500} rows={3} onChange={(event) => setReason(event.target.value)} className={field} />
        </label>
      </DashboardDialog>
    </div>
  )
}
