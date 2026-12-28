'use client'

// A student proposes a company that is not listed (R12). The UI guide draws no screen for it, so this
// follows its card, field and dialog patterns (R29).
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react'
import { Paperclip } from 'lucide-react'

import { DashboardDialog, dashboardToast, type DashboardTone } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { myProposalsApi, type CompanyProposalDto, type JobFieldDto } from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { refusalText } from '../application-status'
import { field, filled, outline } from '../staff/guide-styles'

/** A date, or the Bangkok day of a timestamp (R8). A bare date reads as UTC midnight, the same day. */
export const readableDay = (day: string, language: 'th' | 'en') =>
  day
    ? new Intl.DateTimeFormat(language === 'th' ? 'th-TH-u-ca-buddhist' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Bangkok',
      }).format(new Date(day))
    : ''

export const PROPOSAL_STATUS: Record<CompanyProposalDto['status'], { th: string; en: string; tone: DashboardTone }> = {
  pending: { th: 'รอตรวจ', en: 'Waiting', tone: 'warning' },
  approved: { th: 'อนุมัติแล้ว', en: 'Approved', tone: 'success' },
  rejected: { th: 'ไม่อนุมัติ', en: 'Not approved', tone: 'destructive' },
  cancelled: { th: 'ยกเลิกแล้ว', en: 'Cancelled', tone: 'neutral' },
}

/** Opens a short-lived file address in its own tab; false when it could not be fetched. */
export async function openSignedFile(address: () => Promise<{ url: string }>) {
  // Opened before the request so the browser still sees it as the click's own tab.
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  try {
    const { url } = await address()
    if (tab) tab.location.replace(url)
    else window.location.assign(url)
    return true
  } catch {
    tab?.close()
    return false
  }
}

const TEXT = {
  th: {
    ask: 'ไม่พบบริษัทที่ต้องการฝึก?',
    askNote: 'เสนอบริษัทให้เจ้าหน้าที่ภาควิชาตรวจ ถ้าอนุมัติ ตำแหน่งจะแสดงให้คุณคนเดียว แล้วคุณกดสมัครเองตามปกติ',
    open: 'เสนอบริษัท',
    waiting: 'มีข้อเสนอรอตรวจอยู่ เสนอใหม่ได้หลังเจ้าหน้าที่ตรวจแล้ว หรือเมื่อคุณยกเลิกข้อเสนอ',
    mine: 'ข้อเสนอของฉัน',
    sent: (day: string) => `ส่งเมื่อ ${day}`,
    approved: 'ตำแหน่งอยู่ในรายการด้านล่างแล้ว กดสมัครได้',
    reason: 'เหตุผล',
    company: 'บริษัท',
    companyName: 'ชื่อบริษัท',
    address: 'ที่อยู่',
    province: 'จังหวัด',
    website: 'เว็บไซต์ (ไม่บังคับ)',
    position: 'ตำแหน่งที่จะฝึก',
    positionName: 'ชื่อตำแหน่ง',
    jobField: 'สายงาน (ไม่บังคับ)',
    none: 'ไม่ระบุ',
    jobDescription: 'ลักษณะงาน',
    start: 'วันเริ่มฝึก',
    end: 'วันสิ้นสุด',
    contact: 'ผู้ติดต่อของบริษัท',
    contactName: 'ชื่อ',
    contactEmail: 'อีเมล',
    contactPhone: 'โทรศัพท์',
    attachment: 'ไฟล์แนบ (ไม่บังคับ) เช่น อีเมลตอบรับ',
    attachmentNote: 'PDF, JPG หรือ PNG ไม่เกิน 10 MB',
    send: 'ส่งข้อเสนอ',
    sending: 'กำลังส่ง…',
    cancel: 'ยกเลิก',
    missing: 'กรอกช่องที่จำเป็นให้ครบ',
    order: 'วันสิ้นสุดต้องไม่ก่อนวันเริ่มฝึก',
    openFile: 'เปิดไฟล์แนบ',
    badEmail: 'อีเมลผู้ติดต่อไม่ถูกต้อง',
    badWebsite: 'เว็บไซต์ต้องขึ้นต้นด้วย http:// หรือ https://',
    withdraw: 'ยกเลิกข้อเสนอ',
    withdrawTitle: 'ยกเลิกข้อเสนอ?',
    withdrawBody: (name: string) => `${name} จะไม่ถูกตรวจ คุณเสนอใหม่ได้`,
    back: 'กลับ',
    close: 'ปิด',
    done: 'ส่งข้อเสนอแล้ว',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    retry: 'ลองใหม่',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    fileFailed: 'เปิดไฟล์ไม่สำเร็จ',
  },
  en: {
    ask: 'Cannot find the company you want?',
    askNote: 'Propose it to department staff. If approved, the position is shown to you only and you apply as usual.',
    open: 'Propose a company',
    waiting: 'A proposal is waiting. You can send another once staff have checked it, or after you cancel it.',
    mine: 'My proposals',
    sent: (day: string) => `Sent ${day}`,
    approved: 'The position is in the list below; you can apply now.',
    reason: 'Reason',
    company: 'Company',
    companyName: 'Company name',
    address: 'Address',
    province: 'Province',
    website: 'Website (optional)',
    position: 'Position',
    positionName: 'Position title',
    jobField: 'Job field (optional)',
    none: 'Not set',
    jobDescription: 'What the work is',
    start: 'Start date',
    end: 'End date',
    contact: 'Contact at the company',
    contactName: 'Name',
    contactEmail: 'Email',
    contactPhone: 'Phone',
    attachment: 'Attachment (optional), e.g. their reply email',
    attachmentNote: 'PDF, JPG or PNG, up to 10 MB',
    send: 'Send proposal',
    sending: 'Sending…',
    cancel: 'Cancel',
    missing: 'Fill in every required field',
    order: 'The end date cannot be before the start date',
    openFile: 'Open attachment',
    badEmail: 'The contact email is not valid',
    badWebsite: 'The website must start with http:// or https://',
    withdraw: 'Cancel proposal',
    withdrawTitle: 'Cancel this proposal?',
    withdrawBody: (name: string) => `${name} will not be checked. You can send another.`,
    back: 'Back',
    close: 'Close',
    done: 'Proposal sent',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
    retry: 'Try again',
    failed: 'That did not work. Please try again',
    fileFailed: 'The file could not be opened',
  },
}

const card = 'rounded-[14px] border border-border bg-card p-4'
const REQUIRED = [
  'company_name', 'address', 'province', 'position_name', 'job_description',
  'contact_name', 'contact_email', 'contact_phone', 'start_date', 'end_date',
]

/** The section on the positions page: loads the student's proposals and sends their actions. */
export function StudentCompanyProposals() {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [data, setData] = useState<{ proposals: CompanyProposalDto[]; jobFields: JobFieldDto[] } | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(
    () =>
      Promise.all([myProposalsApi.list(), myProposalsApi.jobFields()])
        .then(([proposals, jobFields]) => {
          setData({ proposals, jobFields })
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    []
  )
  useEffect(() => {
    void load()
  }, [load])

  if (loadFailed) {
    return (
      <div className={`${card} text-sm`}>
        <p role="alert" className="text-destructive">
          {t.loadFailed}
        </p>
        <button type="button" onClick={() => void load()} className={`mt-2 ${outline}`}>
          {t.retry}
        </button>
      </div>
    )
  }
  if (!data) return <p className="text-sm text-muted-foreground">{t.loading}</p>

  return (
    <CompanyProposalSection
      {...data}
      problem={problem}
      onSubmit={async (form) => {
        try {
          await myProposalsApi.send(form)
        } catch (failure) {
          return refusalText(failure, language, t.failed)
        }
        dashboardToast(t.done)
        await load()
        return null
      }}
      onCancel={async (id) => {
        setProblem(null)
        try {
          await myProposalsApi.cancel(id)
        } catch (failure) {
          setProblem(refusalText(failure, language, t.failed))
        }
        await load()
      }}
      onOpenAttachment={async (id) => {
        setProblem(null)
        if (!(await openSignedFile(() => myProposalsApi.attachment(id)))) setProblem(t.fileFailed)
      }}
    />
  )
}

function CompanyProposalSection({
  proposals,
  jobFields,
  problem: actionProblem,
  onSubmit,
  onCancel,
  onOpenAttachment,
}: {
  proposals: CompanyProposalDto[]
  jobFields: JobFieldDto[]
  problem: string | null
  /** Resolves with what to show when the server refuses; the form then stays as typed. */
  onSubmit: (form: FormData) => Promise<string | null>
  onCancel: (proposalId: string) => Promise<void>
  onOpenAttachment: (proposalId: string) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const id = useId()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The proposal waiting for the second click: cancelling cannot be undone.
  const [leaving, setLeaving] = useState<CompanyProposalDto | null>(null)
  const [days, setDays] = useState({ start_date: '', end_date: '' })
  const waiting = proposals.some((item) => item.status === 'pending')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const typed = (name: string) => String(form.get(name) ?? '').trim()
    if (REQUIRED.some((name) => !typed(name))) return setProblem(t.missing)
    if (days.end_date < days.start_date) return setProblem(t.order)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed('contact_email'))) return setProblem(t.badEmail)
    if (typed('website') && !/^https?:\/\/\S+$/i.test(typed('website'))) return setProblem(t.badWebsite)
    setProblem(null)
    setBusy(true)
    const refused = await onSubmit(form)
    setBusy(false)
    if (refused) setProblem(refused)
    else setOpen(false)
  }

  const input = (name: string, label: string, type = 'text', maxLength?: number) => (
    <div>
      <label htmlFor={`${id}-${name}`} className="mt-3 block text-sm font-medium">
        {label}
      </label>
      {type === 'area' ? (
        <textarea id={`${id}-${name}`} name={name} rows={3} maxLength={maxLength} className={field} />
      ) : (
        <input
          id={`${id}-${name}`}
          name={name}
          type={type}
          maxLength={maxLength}
          onChange={
            type === 'date' ? (event) => setDays((all) => ({ ...all, [name]: event.target.value })) : undefined
          }
          className={field}
        />
      )}
      {type === 'date' ? (
        <p className="mt-1 text-[13px] text-muted-foreground">
          {readableDay(days[name as keyof typeof days], language)}
        </p>
      ) : null}
    </div>
  )
  const group = (title: string) => <h3 className="mt-4 text-sm font-semibold text-foreground">{title}</h3>

  return (
    <section id="company-proposals" aria-labelledby={`${id}-title`} className="space-y-3">
      {actionProblem ? (
        <p role="alert" className="rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {actionProblem}
        </p>
      ) : null}
      <div className={`${card} flex flex-wrap items-center justify-between gap-3`}>
        <div className="min-w-0 flex-1 basis-[260px]">
          <h2 id={`${id}-title`} className="font-semibold text-foreground">
            {t.ask}
          </h2>
          <p className="text-[13px] text-muted-foreground">{waiting ? t.waiting : t.askNote}</p>
        </div>
        <button
          type="button"
          disabled={waiting}
          aria-expanded={open && !waiting}
          onClick={() => {
            setProblem(null)
            setDays({ start_date: '', end_date: '' })
            setOpen((value) => !value)
          }}
          className={outline}
        >
          {t.open}
        </button>
      </div>

      {open && !waiting ? (
        <form onSubmit={submit} noValidate className={card}>
          {group(t.company)}
          {input('company_name', t.companyName, 'text', 200)}
          {input('address', t.address, 'area', 1000)}
          <div className="grid gap-x-2 sm:grid-cols-2">
            {input('province', t.province, 'text', 100)}
            {input('website', t.website, 'url', 300)}
          </div>

          {group(t.position)}
          <div className="grid gap-x-2 sm:grid-cols-2">
            {input('position_name', t.positionName, 'text', 100)}
            <div>
              <label htmlFor={`${id}-field`} className="mt-3 block text-sm font-medium">
                {t.jobField}
              </label>
              <select id={`${id}-field`} name="job_field_id" className={field}>
                <option value="">{t.none}</option>
                {jobFields.map((item) => (
                  <option key={item.job_field_id} value={item.job_field_id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {input('job_description', t.jobDescription, 'area', 4000)}
          <div className="grid gap-x-2 sm:grid-cols-2">
            {input('start_date', t.start, 'date')}
            {input('end_date', t.end, 'date')}
          </div>

          {group(t.contact)}
          {input('contact_name', t.contactName, 'text', 200)}
          <div className="grid gap-x-2 sm:grid-cols-2">
            {input('contact_email', t.contactEmail, 'email', 255)}
            {input('contact_phone', t.contactPhone, 'tel', 50)}
          </div>

          <label htmlFor={`${id}-file`} className="mt-4 block text-sm font-medium">
            {t.attachment}
          </label>
          <input
            id={`${id}-file`}
            name="attachment"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            className="mt-1 block w-full text-sm text-foreground file:mr-3 file:min-h-9 file:rounded-[10px] file:border file:border-border file:bg-card file:px-3 file:text-[13px] file:font-semibold file:text-foreground pointer-coarse:file:min-h-11"
          />
          <p className="mt-1 text-[13px] text-muted-foreground">{t.attachmentNote}</p>

          {problem ? (
            <p role="alert" className="mt-3 text-[13px] text-destructive">
              {problem}
            </p>
          ) : null}
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className={outline}>
              {t.cancel}
            </button>
            <button type="submit" disabled={busy} className={filled}>
              {busy ? t.sending : t.send}
            </button>
          </div>
        </form>
      ) : null}

      {proposals.length ? (
        <div className={card}>
          <h2 className="text-sm font-semibold text-foreground">{t.mine}</h2>
          <ul className="divide-y divide-border">
            {proposals.map((item) => {
              const status = PROPOSAL_STATUS[item.status]
              return (
                <li key={item.proposal_id} className="py-3 first:pt-2 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 font-medium text-foreground">
                      {item.position_name} · {item.company_name}
                    </p>
                    <ApplicationBadge tone={status.tone} label={status[language]} icon />
                  </div>
                  <p className="text-[13px] text-muted-foreground">
                    {t.sent(readableDay(item.created_at, language))} · {readableDay(item.start_date, language)} –{' '}
                    {readableDay(item.end_date, language)}
                  </p>
                  {item.status === 'rejected' && item.review_note ? (
                    <p className="mt-1 text-sm text-destructive">
                      {t.reason}: {item.review_note}
                    </p>
                  ) : null}
                  {item.status === 'approved' ? (
                    <p className="mt-1 text-sm text-foreground">{t.approved}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-2 empty:hidden">
                    {item.has_attachment ? (
                      <button type="button" onClick={() => onOpenAttachment(item.proposal_id)} className={outline}>
                        <Paperclip aria-hidden="true" className="size-4" />
                        {t.openFile}
                      </button>
                    ) : null}
                    {item.status === 'pending' ? (
                      <button type="button" onClick={() => setLeaving(item)} className={outline}>
                        {t.withdraw}
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      <DashboardDialog
        open={leaving !== null}
        onOpenChange={(value) => {
          if (!value) setLeaving(null)
        }}
        title={t.withdrawTitle}
        description={leaving ? t.withdrawBody(leaving.company_name) : ''}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" onClick={() => setLeaving(null)} className={outline}>
              {t.back}
            </button>
            <button
              type="button"
              onClick={() => {
                const target = leaving!
                setLeaving(null)
                void onCancel(target.proposal_id)
              }}
              className={filled}
            >
              {t.withdraw}
            </button>
          </>
        }
      >
        {null}
      </DashboardDialog>
    </section>
  )
}
