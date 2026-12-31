'use client'

// The student's two co-op visits (R12, R40): when, where, acknowledge, one request for another date.
import { useState, type FormEvent } from 'react'

import { DashboardDialog, DashboardPanel, DashboardPanelTitle, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { visitsApi, type StudentVisit } from '@/src/services/visits-api'

import { refusalText } from '../application-status'
import { LoadNotice, useLoaded } from '../document-tools'
import { field, filled, outline } from '../staff/guide-styles'
import { Place, VisitBadge, momentDay, visitState, visitText, visitTime } from '../visit-shared'

const TEXT = {
  th: {
    title: 'การนิเทศ',
    complete: 'การนิเทศ · ครบ 2 รอบ',
    advisor: 'อาจารย์ที่ปรึกษา',
    acknowledge: 'รับทราบ',
    seen: 'รับทราบแล้ว',
    ask: 'ขอเลื่อน',
    askTitle: (round: number) => `ขอเลื่อนนิเทศรอบที่ ${round}`,
    askNote: 'ขอได้ครั้งเดียวต่อรอบ อาจารย์เป็นผู้เลือกวันใหม่',
    reason: 'เหตุผล',
    needReason: 'กรุณาระบุเหตุผล',
    send: 'ส่งคำขอ',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    waiting: 'ส่งคำขอเลื่อนแล้ว รออาจารย์ตอบ',
    moved: 'วันนัดอยู่นอกช่วงฝึก รออาจารย์นัดใหม่',
    answered: 'อาจารย์ตอบคำขอเลื่อนแล้ว กรุณาตรวจวันนัด',
    acknowledged: 'บันทึกการรับทราบแล้ว',
    requested: 'ส่งคำขอเลื่อนแล้ว',
    failed: 'ทำรายการไม่สำเร็จ กรุณาลองใหม่',
  },
  en: {
    title: 'Co-op visits',
    complete: 'Co-op visits · both rounds done',
    advisor: 'Advisor',
    acknowledge: 'Acknowledge',
    seen: 'Acknowledged',
    ask: 'Ask to move',
    askTitle: (round: number) => `Ask to move the round ${round} visit`,
    askNote: 'One request per round. The advisor chooses the new date',
    reason: 'Reason',
    needReason: 'Please give a reason',
    send: 'Send request',
    cancel: 'Cancel',
    close: 'Close',
    waiting: 'Request sent, waiting for the advisor',
    moved: 'The date is outside your internship. The advisor will choose another',
    answered: 'The advisor answered your request. Please check the date',
    acknowledged: 'Acknowledgement saved',
    requested: 'Request sent',
    failed: 'That did not work. Please try again',
  },
}

export function StudentVisitCard() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const label = visitText(language)
  const { data, failed, reload } = useLoaded(visitsApi.mine)
  const [now] = useState(() => Date.now())
  const [asking, setAsking] = useState<StudentVisit | null>(null)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // Nothing to show before a placement, and no flash of an empty card while loading.
  if (!failed && !data?.rounds.length) return null

  const acknowledge = async (visit: StudentVisit) => {
    setBusy(true)
    setProblem(null)
    try {
      await visitsApi.acknowledge(visit)
      dashboardToast(t.acknowledged)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    reload()
    setBusy(false)
  }

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!reason.trim()) return setProblem(t.needReason)
    setBusy(true)
    try {
      await visitsApi.requestReschedule(asking!, reason.trim())
      dashboardToast(t.requested)
      setAsking(null)
    } catch (failure) {
      setProblem(refusalText(failure, language, t.failed))
    }
    reload()
    setBusy(false)
  }

  const note = (text: string) => <p className="mt-1 text-[13px] text-muted-foreground">{text}</p>

  const row = (roundNo: number, visit: StudentVisit | null) => {
    const state = visitState(visit, now)
    const requested = visit?.reschedule_requested_at != null && visit.reschedule_answered_at == null
    const answered = visit?.reschedule_answered_at != null
    const booked = state === 'booked' && visit ? visit : null
    const canAsk = Boolean(booked?.can_request)
    const canAcknowledge = booked !== null && !booked.acknowledged_at && !booked.locked
    return (
      <li key={roundNo} className="border-t border-border py-2">
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0">
            <strong>{label.round(roundNo)}</strong>
            {visit
              ? ` · ${state === 'done' ? momentDay(visit.visit_at, language) : visitTime(visit.visit_at, language)}`
              : ''}
            {visit && state !== 'done' ? (
              <span className="block">
                <Place value={visit.location} />
              </span>
            ) : null}
          </p>
          <VisitBadge visit={visit} now={now} language={language} />
        </div>
        {state === 'waiting' ? note(requested ? t.waiting : t.moved) : null}
        {booked && answered ? note(t.answered) : null}
        {booked?.acknowledged_at ? note(t.seen) : null}
        {canAsk || canAcknowledge ? (
          <div className="mt-2 flex flex-wrap justify-end gap-2">
            {canAsk ? (
              <button
                type="button"
                onClick={() => {
                  setAsking(booked)
                  setReason('')
                  setProblem(null)
                }}
                className={outline}
              >
                {t.ask}
              </button>
            ) : null}
            {canAcknowledge ? (
              <button type="button" disabled={busy} onClick={() => void acknowledge(booked)} className={filled}>
                {t.acknowledge}
              </button>
            ) : null}
          </div>
        ) : null}
      </li>
    )
  }

  return (
    <div id="student-visit-card">
      <DashboardPanel>
        <DashboardPanelTitle
          title={data?.complete ? t.complete : t.title}
          description={
            data && !data.complete && data.advisor_name
              ? `${t.advisor}: ${[data.advisor_name, data.advisor_email].filter(Boolean).join(' · ')}`
              : undefined
          }
        />
        {!data ? (
          <LoadNotice failed={failed} onRetry={reload} />
        ) : (
          <ul className="text-sm">{data.rounds.map((item) => row(item.round_no, item.visit))}</ul>
        )}
        {problem && !asking ? (
          <p role="alert" className="mt-2 text-[13px] text-destructive">
            {problem}
          </p>
        ) : null}
      </DashboardPanel>
      <DashboardDialog
        open={asking !== null}
        onOpenChange={(open) => (open ? null : setAsking(null))}
        title={asking ? t.askTitle(asking.round_no) : ''}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setAsking(null)} className={outline}>
              {t.cancel}
            </button>
            <button type="submit" form="ask-reschedule" disabled={busy} className={filled}>
              {t.send}
            </button>
          </>
        }
      >
        <form id="ask-reschedule" onSubmit={send} noValidate>
          <label className="block text-sm font-medium">
            {t.reason}
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value)
                setProblem(null)
              }}
              className={field}
            />
          </label>
          <p className="mt-1 text-[13px] text-muted-foreground">{t.askNote}</p>
          {problem ? (
            <p role="alert" className="mt-2 text-[13px] text-destructive">
              {problem}
            </p>
          ) : null}
        </form>
      </DashboardDialog>
    </div>
  )
}
