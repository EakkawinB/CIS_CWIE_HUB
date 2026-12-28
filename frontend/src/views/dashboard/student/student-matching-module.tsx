'use client'

// docs/ui-guide.html page p-apps.
import { useCallback, useEffect, useId, useState } from 'react'
import { CalendarDays } from 'lucide-react'

import { DashboardDialog } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import {
  confirmPlacement,
  declineApplication,
  getMyMatching,
  withdrawApplication,
  type ApplicationResponseDto,
} from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { applicationBadge, interviewTime, isWebLink, OPEN_STATUSES, refusalText } from '../application-status'
import { filled, outline } from '../staff/guide-styles'
import { StudentMentor } from './student-mentor'

const TEXT = {
  th: {
    crumb: 'ใบสมัคร /',
    title: 'ยืนยันที่ฝึกและใบสมัคร',
    positionFull: 'ตำแหน่งรับครบแล้ว',
    interview: 'นัดสัมภาษณ์',
    online: 'ออนไลน์',
    link: 'ลิงก์ประชุม',
    bookedBy: 'เจ้าหน้าที่ภาควิชาลงนัดให้ และส่งอีเมลแจ้งแล้ว',
    confirmTitle: (company: string) => `ยืนยันฝึกที่ ${company}?`,
    confirmBody: (others: number) =>
      others > 0 ? `ใบสมัครอื่นอีก ${others} ใบจะถูกถอนอัตโนมัติ ย้อนกลับไม่ได้` : 'ยืนยันแล้วย้อนกลับไม่ได้',
    decline: 'ปฏิเสธ',
    confirm: 'ยืนยันที่ฝึก',
    confirmLater: 'ภาควิชายังไม่เปิดให้ยืนยันที่ฝึกในระบบ',
    documentsNotSet: 'ภาควิชายังไม่ได้กำหนดเอกสารก่อนฝึก จึงยังยืนยันไม่ได้',
    documentsMissing: (names: string) => `ยังยืนยันไม่ได้ เอกสารที่ยังไม่อนุมัติ: ${names}`,
    toDocuments: 'ไปหน้าเอกสาร',
    empty: 'ยังไม่มีใบสมัคร',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    retry: 'ลองใหม่',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    withdraw: 'ถอนใบสมัคร',
    withdrawTitle: (position: string) => `ถอนใบสมัคร ${position}?`,
    withdrawBody: 'ถ้าตำแหน่งยังเปิดรับ สมัครใหม่ได้',
    declinePlace: 'ปฏิเสธที่ฝึก',
    declineTitle: (company: string) => `ปฏิเสธที่ฝึกที่ ${company}?`,
    declineBody: 'ปฏิเสธแล้วสมัครตำแหน่งนี้อีกไม่ได้',
    cancel: 'ยกเลิก',
    close: 'ปิด',
  },
  en: {
    crumb: 'Applications /',
    title: 'Applications and placement',
    positionFull: 'Position full',
    interview: 'Interview',
    online: 'Online',
    link: 'Meeting link',
    bookedBy: 'Set by department staff; emailed to you',
    confirmTitle: (company: string) => `Confirm ${company}?`,
    confirmBody: (others: number) =>
      others > 0
        ? `Your other ${others} applications will be withdrawn. This cannot be undone`
        : 'This cannot be undone',
    decline: 'Decline',
    confirm: 'Confirm',
    confirmLater: 'The department has not opened confirming in the system yet',
    documentsNotSet: 'The department has not listed the documents yet, so nothing can be confirmed',
    documentsMissing: (names: string) => `You cannot confirm yet. Not approved: ${names}`,
    toDocuments: 'Go to documents',
    empty: 'No applications yet',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
    retry: 'Try again',
    failed: 'That did not work. Please try again',
    withdraw: 'Withdraw',
    withdrawTitle: (position: string) => `Withdraw from ${position}?`,
    withdrawBody: 'You can apply again while the position is open',
    declinePlace: 'Decline placement',
    declineTitle: (company: string) => `Decline ${company}?`,
    declineBody: 'You cannot apply to this position again',
    cancel: 'Cancel',
    close: 'Close',
  },
}

type Text = (typeof TEXT)['th']

export function StudentMatchingModule({ onOpenDocuments }: { onOpenDocuments: () => void }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [items, setItems] = useState<ApplicationResponseDto[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The application waiting for the second click: neither step can be undone here.
  const [leaving, setLeaving] = useState<ApplicationResponseDto | null>(null)
  const [confirming, setConfirming] = useState<ApplicationResponseDto | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  // R38: what still stands between the student and the button.
  const [documents, setDocuments] = useState<{ setUp: boolean; missing: string[] }>({ setUp: true, missing: [] })

  const load = useCallback(
    () =>
      getMyMatching()
        .then((matching) => {
          setItems(matching.application_history)
          setConfirmOpen(matching.confirm_enabled === true)
          setDocuments({ setUp: matching.documents_set_up !== false, missing: matching.missing_documents ?? [] })
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    []
  )

  useEffect(() => {
    void load()
  }, [load])

  // Still waiting for an interview means withdraw; after that it is a decline (R12).
  const withdrawing = leaving?.status === 'pending_review'
  const leave = async (application: ApplicationResponseDto) => {
    setLeaving(null)
    setBusy(true)
    setProblem(null)
    try {
      const act = application.status === 'pending_review' ? withdrawApplication : declineApplication
      await act(application.application_id)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    await load()
    setBusy(false)
  }

  const confirm = async (application: ApplicationResponseDto) => {
    setConfirming(null)
    setBusy(true)
    setProblem(null)
    try {
      await confirmPlacement(application.application_id)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    await load()
    setBusy(false)
  }

  const offers = items?.filter((item) => item.status === 'placement_offered') ?? []
  const open = items?.filter((item) => OPEN_STATUSES.includes(item.status)).length ?? 0

  return (
    <div id="student-matching-module">
      <p className="text-xs text-muted-foreground">{t.crumb}</p>
      <h2 className="mb-3 text-[22px] font-bold text-foreground">{t.title}</h2>
      <div className="max-w-[860px] rounded-[14px] border border-border bg-card p-4">
        {problem ? (
          <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        {loadFailed ? (
          <div className="text-sm">
            <p role="alert" className="text-destructive">
              {t.loadFailed}
            </p>
            <button type="button" onClick={() => void load()} className={`mt-2 ${outline}`}>
              {t.retry}
            </button>
          </div>
        ) : items === null ? (
          <p className="text-sm text-muted-foreground">{t.loading}</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.application_id} className="py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>
                      <span className={item.status === 'placement_offered' ? 'font-semibold' : undefined}>
                        {item.position_name}
                      </span>{' '}
                      · {item.company_name}
                    </span>
                    <ApplicationBadge {...applicationBadge(item, language, 'student')} icon />
                  </div>
                  {item.closed_reason === 'position_full' ? (
                    <p className="mt-1 text-[13px] text-muted-foreground">{t.positionFull}</p>
                  ) : null}
                  {item.status === 'pending_review' && item.interview_at ? (
                    <Appointment t={t} language={language} application={item} />
                  ) : null}
                  {item.status === 'pending_review' || item.status === 'interview_passed' ? (
                    <div className="mt-1.5 flex justify-end">
                      <button type="button" disabled={busy} onClick={() => setLeaving(item)} className={outline}>
                        {item.status === 'pending_review' ? t.withdraw : t.declinePlace}
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            {offers.map((offer) => (
              <Offer
                key={offer.application_id}
                t={t}
                application={offer}
                others={open - 1}
                busy={busy}
                onDecline={() => setLeaving(offer)}
                onConfirm={confirmOpen ? () => setConfirming(offer) : undefined}
                documents={documents}
                onOpenDocuments={onOpenDocuments}
              />
            ))}
          </>
        )}
      </div>
      <DashboardDialog
        open={leaving !== null}
        onOpenChange={(next) => {
          if (!next) setLeaving(null)
        }}
        title={
          withdrawing
            ? t.withdrawTitle(leaving?.position_name ?? '')
            : t.declineTitle(leaving?.company_name ?? '')
        }
        description={withdrawing ? t.withdrawBody : t.declineBody}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setLeaving(null)} className={outline}>
              {t.cancel}
            </button>
            <button type="button" onClick={() => leaving && void leave(leaving)} className={filled}>
              {withdrawing ? t.withdraw : t.declinePlace}
            </button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {leaving?.position_name} · {leaving?.company_name}
        </p>
      </DashboardDialog>
      <DashboardDialog
        open={confirming !== null}
        onOpenChange={(next) => {
          if (!next) setConfirming(null)
        }}
        title={t.confirmTitle(confirming?.company_name ?? '')}
        description={t.confirmBody(open - 1)}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setConfirming(null)} className={outline}>
              {t.cancel}
            </button>
            <button type="button" onClick={() => confirming && void confirm(confirming)} className={filled}>
              {t.confirm}
            </button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          {confirming?.position_name} · {confirming?.company_name}
        </p>
      </DashboardDialog>
      {/* Read again once a placement is confirmed. */}
      <StudentMentor key={items?.some((item) => item.status === 'confirmed') ? 'placed' : 'open'} />
    </div>
  )
}

function Appointment({
  t,
  language,
  application,
}: {
  t: Text
  language: 'th' | 'en'
  application: ApplicationResponseDto
}) {
  const place = application.interview_location ?? ''
  return (
    <div className="mt-1.5 rounded-[10px] bg-primary-soft px-3 py-2.5 text-[13px] break-words text-primary-text">
      <CalendarDays aria-hidden="true" className="mr-1 inline size-[1em] align-[-0.14em]" />
      <strong>{t.interview}</strong> · {interviewTime(application.interview_at as string, language)}
      {isWebLink(place) ? (
        <>
          {' '}
          · {t.online} ·{' '}
          <a href={place} target="_blank" rel="noopener noreferrer" className="underline">
            {t.link}
          </a>
        </>
      ) : (
        <> · {place}</>
      )}
      <p className="mt-0.5 text-muted-foreground">{t.bookedBy}</p>
    </div>
  )
}

function Offer({
  t,
  application,
  others,
  busy,
  onDecline,
  onConfirm,
  documents,
  onOpenDocuments,
}: {
  t: Text
  application: ApplicationResponseDto
  others: number
  busy: boolean
  onDecline: () => void
  /** Absent while confirming is not open (R32). */
  onConfirm?: () => void
  documents: { setUp: boolean; missing: string[] }
  onOpenDocuments: () => void
}) {
  const headingId = useId()
  const blocked = !documents.setUp || documents.missing.length > 0
  return (
    <section aria-labelledby={headingId} className="mt-2.5 rounded-[14px] border border-border bg-muted p-3">
      <h3 id={headingId} className="text-sm font-semibold">
        {t.confirmTitle(application.company_name ?? '')}
      </h3>
      <p className="mt-1 text-[13px] text-muted-foreground">{t.confirmBody(others)}</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" disabled={busy} onClick={onDecline} className={outline}>
          {t.decline}
        </button>
        <button type="button" disabled={!onConfirm || blocked || busy} onClick={onConfirm} className={filled}>
          {t.confirm}
        </button>
      </div>
      {blocked ? (
        <p className="mt-2 rounded-lg bg-warning-bg px-3 py-2 text-[13px] text-warning">
          {documents.setUp ? (
            <>
              {t.documentsMissing(documents.missing.join(', '))} ·{' '}
              <button type="button" onClick={onOpenDocuments} className="font-semibold underline">
                {t.toDocuments}
              </button>
            </>
          ) : (
            t.documentsNotSet
          )}
        </p>
      ) : onConfirm ? null : (
        <p className="mt-2 text-right text-xs text-muted-foreground">{t.confirmLater}</p>
      )}
    </section>
  )
}
