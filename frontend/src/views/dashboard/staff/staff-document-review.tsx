'use client'

// Files waiting for Department staff (R12, R38). The columns follow the queue table on the
// staff home of docs/ui-guide.html; the page itself is not drawn there.
import { useState } from 'react'

import { DashboardDialog } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import type { StaffDocumentDto, StudentDocumentDto } from '@/src/services/api'

import { DocumentBadge, documentDay } from '../document-status'
import { LoadNotice } from '../document-tools'
import { field, filled, outline, table } from './guide-styles'

const TEXT = {
  th: {
    title: 'เอกสารที่นักศึกษาส่ง',
    views: { submitted: 'รอตรวจ', approved: 'อนุมัติแล้ว', rejected: 'ขอแก้ไข' },
    student: 'นักศึกษา',
    item: 'รายการ',
    sentAt: 'ส่งเมื่อ',
    status: 'สถานะ',
    actions: 'การดำเนินการ',
    open: 'เปิดไฟล์',
    approve: 'อนุมัติ',
    sendBack: 'ส่งกลับแก้ไข',
    undo: 'ถอนการอนุมัติ',
    empty: { submitted: 'ไม่มีเอกสารรอตรวจ', approved: 'ยังไม่มีเอกสารที่อนุมัติ', rejected: 'ไม่มีเอกสารที่ขอแก้ไข' },
    backTitle: (item: string, name: string) => `ส่ง ${item} กลับให้ ${name} แก้ไข?`,
    undoTitle: (item: string, name: string) => `ถอนการอนุมัติ ${item} ของ ${name}?`,
    body: 'นักศึกษาจะเห็นเหตุผลและส่งไฟล์ใหม่ได้ ยืนยันที่ฝึกไม่ได้จนกว่าจะอนุมัติอีกครั้ง',
    reason: 'เหตุผล',
    cancel: 'กลับ',
    close: 'ปิด',
  },
  en: {
    title: 'Documents from students',
    views: { submitted: 'Waiting', approved: 'Approved', rejected: 'Changes needed' },
    student: 'Student',
    item: 'Document',
    sentAt: 'Sent',
    status: 'Status',
    actions: 'Actions',
    open: 'Open file',
    approve: 'Approve',
    sendBack: 'Send back',
    undo: 'Undo approval',
    empty: { submitted: 'Nothing is waiting', approved: 'Nothing approved yet', rejected: 'Nothing sent back' },
    backTitle: (item: string, name: string) => `Send ${item} back to ${name}?`,
    undoTitle: (item: string, name: string) => `Undo the approval of ${item} for ${name}?`,
    body: 'The student sees the reason and can send a new file. They cannot confirm a placement until it is approved again.',
    reason: 'Reason',
    cancel: 'Go back',
    close: 'Close',
  },
}

type View = StudentDocumentDto['status']

export function StaffDocumentReview({
  rows,
  view,
  busy,
  failed,
  problem,
  onRetry,
  onView,
  onOpen,
  onApprove,
  onSendBack,
}: {
  /** null while the list is loading */
  rows: StaffDocumentDto[] | null
  view: View
  busy: boolean
  failed: boolean
  problem: string | null
  onRetry: () => void
  onView: (view: View) => void
  onOpen: (row: StaffDocumentDto) => void
  onApprove: (row: StaffDocumentDto) => void
  /** The refusal to show, or null once it is sent back. */
  onSendBack: (row: StaffDocumentDto, reason: string) => Promise<string | null>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [returning, setReturning] = useState<StaffDocumentDto | null>(null)
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const close = () => {
    setReturning(null)
    setReason('')
    setRefused(null)
  }
  const sendBack = async () => {
    if (!returning) return
    setSending(true)
    setRefused(null)
    const why = await onSendBack(returning, reason.trim())
    setSending(false)
    if (why) setRefused(why)
    else close()
  }
  const undoing = returning?.status === 'approved'

  return (
    <section className="rounded-[14px] border border-border bg-card p-4" aria-labelledby="document-review-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="document-review-title" className="text-base font-bold text-foreground">
          {t.title}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          {(['submitted', 'approved', 'rejected'] as const).map((name) => (
            <button key={name} type="button" aria-pressed={view === name} onClick={() => onView(name)} className={view === name ? filled : outline}>
              {t.views[name]}
            </button>
          ))}
        </div>
      </div>
      {problem ? (
        <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      {rows === null ? (
        <LoadNotice failed={failed} onRetry={onRetry} />
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.empty[view]}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={cn(table, 'min-w-[640px]')}>
            <thead>
              <tr>
                <th>{t.student}</th>
                <th>{t.item}</th>
                <th>{t.sentAt}</th>
                <th>{t.status}</th>
                <th>{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.document_id}>
                  <td>
                    {row.student_name}
                    <span className="block text-xs text-muted-foreground">{row.student_code}</span>
                  </td>
                  <td>
                    {row.type_name}
                    {row.status === 'rejected' && row.review_comment ? (
                      <span className="block text-xs text-muted-foreground">{row.review_comment}</span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap">{documentDay(row.uploaded_at, language)}</td>
                  <td>
                    <DocumentBadge status={row.status} language={language} />
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => onOpen(row)} className={outline}>
                        {t.open}
                      </button>
                      {row.status === 'submitted' ? (
                        <>
                          <button type="button" disabled={busy} onClick={() => onApprove(row)} className={filled}>
                            {t.approve}
                          </button>
                          <button type="button" disabled={busy} onClick={() => setReturning(row)} className={outline}>
                            {t.sendBack}
                          </button>
                        </>
                      ) : null}
                      {row.can_undo ? (
                        <button type="button" disabled={busy} onClick={() => setReturning(row)} className={outline}>
                          {t.undo}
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
      <DashboardDialog
        open={returning !== null}
        onOpenChange={(open) => {
          if (!open && !sending) close()
        }}
        title={(undoing ? t.undoTitle : t.backTitle)(returning?.type_name ?? '', returning?.student_name ?? '')}
        description={t.body}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={close} className={outline}>
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={sending || !reason.trim()}
              onClick={() => void sendBack()}
              className={filled}
            >
              {undoing ? t.undo : t.sendBack}
            </button>
          </>
        }
      >
        <label className="block text-sm font-medium">
          {t.reason}
          <textarea rows={3} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} className={field} />
        </label>
        {refused ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {refused}
          </p>
        ) : null}
      </DashboardDialog>
    </section>
  )
}
