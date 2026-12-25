'use client'

// Staff decide on company proposals (R12). Laid out like the guide's p-appstaff queue (R29).
import { useCallback, useEffect, useId, useState } from 'react'
import { Paperclip } from 'lucide-react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { staffProposalsApi, type StaffProposalDto } from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { isWebLink, refusalText } from '../application-status'
import { openSignedFile, PROPOSAL_STATUS, readableDay } from '../student/company-proposal'
import { field, filled, outline, table } from './guide-styles'
import { StaffEndpointError } from './staff-module-primitives'

const TEXT = {
  th: {
    crumb: 'ที่ฝึกและพี่เลี้ยง /',
    title: 'ข้อเสนอบริษัท',
    note: 'บริษัทที่นักศึกษาเสนอเอง ติดต่อบริษัทก่อน แล้วอนุมัติหรือไม่อนุมัติ',
    student: 'นักศึกษา',
    what: 'ตำแหน่ง · บริษัท',
    sent: 'ส่งเมื่อ',
    status: 'สถานะ',
    empty: 'ยังไม่มีข้อเสนอบริษัท',
    chosen: 'ข้อเสนอที่เลือก',
    company: 'บริษัท',
    address: 'ที่อยู่',
    website: 'เว็บไซต์',
    work: 'ลักษณะงาน',
    jobField: 'สายงาน',
    period: 'ช่วงฝึก',
    contact: 'ผู้ติดต่อ',
    file: 'เปิดไฟล์แนบ',
    reason: 'เหตุผลที่ไม่อนุมัติ',
    approve: 'อนุมัติ',
    reject: 'ไม่อนุมัติ',
    approveTitle: 'อนุมัติข้อเสนอ',
    approveBody: (name: string) =>
      `ระบบจะสร้างตำแหน่ง 1 ที่ ซึ่งมีแค่ ${name} ที่เห็นและสมัครได้ ระบบไม่สร้างใบสมัครให้ และไม่ส่งอีเมล`,
    which: 'บริษัทของตำแหน่งนี้',
    create: 'สร้างบริษัทใหม่จากข้อเสนอ',
    existing: 'ใช้บริษัทที่มีอยู่แล้ว',
    pick: 'เลือกบริษัท',
    keep: 'ข้อมูลบริษัทเดิมไม่ถูกแก้',
    optional: 'สายงาน (ไม่บังคับ)',
    none: 'ไม่ระบุ',
    needCompany: 'เลือกบริษัทก่อน',
    rejectTitle: 'ไม่อนุมัติข้อเสนอ',
    rejectBody: (name: string) => `${name} จะเห็นเหตุผลในหน้าตำแหน่งงาน ระบบไม่ส่งอีเมล`,
    why: 'เหตุผล',
    needReason: 'กรอกเหตุผล',
    cancel: 'ยกเลิก',
    close: 'ปิด',
    saved: 'บันทึกแล้ว',
    loading: 'กำลังโหลด…',
    loadFailed: 'โหลดข้อมูลไม่สำเร็จ',
    failed: 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่',
    fileFailed: 'เปิดไฟล์ไม่สำเร็จ',
  },
  en: {
    crumb: 'Placements /',
    title: 'Company proposals',
    note: 'Companies students propose. Contact the company, then approve or turn down.',
    student: 'Student',
    what: 'Position · company',
    sent: 'Sent',
    status: 'Status',
    empty: 'No company proposals yet',
    chosen: 'Chosen proposal',
    company: 'Company',
    address: 'Address',
    website: 'Website',
    work: 'What the work is',
    jobField: 'Job field',
    period: 'Period',
    contact: 'Contact',
    file: 'Open attachment',
    reason: 'Reason for turning down',
    approve: 'Approve',
    reject: 'Turn down',
    approveTitle: 'Approve the proposal',
    approveBody: (name: string) =>
      `One place is created that only ${name} can see and apply for. No application is made and no email is sent.`,
    which: 'Company of this position',
    create: 'Create a company from the proposal',
    existing: 'Use a company already listed',
    pick: 'Choose a company',
    keep: 'The listed company is not changed.',
    optional: 'Job field (optional)',
    none: 'Not set',
    needCompany: 'Choose a company first',
    rejectTitle: 'Turn down the proposal',
    rejectBody: (name: string) => `${name} sees the reason on the positions page. No email is sent.`,
    why: 'Reason',
    needReason: 'Enter a reason',
    cancel: 'Cancel',
    close: 'Close',
    saved: 'Saved',
    loading: 'Loading…',
    loadFailed: 'Could not load your data',
    failed: 'That did not work. Please try again',
    fileFailed: 'The file could not be opened',
  },
}

type Choices = {
  /** Companies in business only; the server refuses the others. */
  companies: { company_id: string; company_name: string }[]
  jobFields: { job_field_id: string; name: string }[]
}

/** The "ข้อเสนอบริษัท" tab: loads the queue and sends the decisions. */
export function StaffCompanyProposals({
  companies,
  jobFields,
  onCatalogChanged,
}: Choices & { onCatalogChanged: () => Promise<void> }) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [proposals, setProposals] = useState<StaffProposalDto[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [fileProblem, setFileProblem] = useState<string | null>(null)

  const load = useCallback(
    () =>
      staffProposalsApi
        .list()
        .then((rows) => {
          setProposals(rows)
          setLoadFailed(false)
        })
        .catch(() => setLoadFailed(true)),
    []
  )
  useEffect(() => {
    void load()
  }, [load])

  // A refusal usually means the row changed meanwhile, so the list is read again either way.
  const decide = async (action: () => Promise<unknown>) => {
    try {
      await action()
    } catch (failure) {
      await load()
      return refusalText(failure, language, t.failed)
    }
    dashboardToast(t.saved)
    await load()
    void onCatalogChanged()
    return null
  }

  return (
    <div id="staff-company-proposals">
      {loadFailed ? (
        <StaffEndpointError message={t.loadFailed} onRetry={() => void load()} />
      ) : proposals === null ? (
        <p className="text-sm text-muted-foreground">{t.loading}</p>
      ) : (
        <ProposalQueue
          proposals={proposals}
          companies={companies}
          jobFields={jobFields}
          problem={fileProblem}
          onApprove={(id, body) => decide(() => staffProposalsApi.approve(id, body))}
          onReject={(id, reason) => decide(() => staffProposalsApi.reject(id, reason))}
          onOpenAttachment={async (id) => {
            setFileProblem(null)
            if (!(await openSignedFile(() => staffProposalsApi.attachment(id)))) setFileProblem(t.fileFailed)
          }}
        />
      )}
    </div>
  )
}

function ProposalQueue({
  proposals,
  companies,
  jobFields,
  problem,
  onApprove,
  onReject,
  onOpenAttachment,
}: Choices & {
  proposals: StaffProposalDto[]
  problem: string | null
  /** Both resolve with what to show when the server refuses. */
  onApprove: (id: string, body: { company_id: string | null; job_field_id: string | null }) => Promise<string | null>
  onReject: (id: string, reason: string) => Promise<string | null>
  onOpenAttachment: (id: string) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const id = useId()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [dialog, setDialog] = useState<'approve' | 'reject' | null>(null)
  const [mode, setMode] = useState<'create' | 'existing'>('create')
  const [companyId, setCompanyId] = useState('')
  const [jobFieldId, setJobFieldId] = useState('')
  const [reason, setReason] = useState('')
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)

  const selected = proposals.find((item) => item.proposal_id === selectedId) ?? proposals[0]

  const openDialog = (which: 'approve' | 'reject') => {
    setMode('create')
    setCompanyId('')
    setJobFieldId(selected.job_field_id ?? '')
    setReason('')
    setMissing(false)
    setRefusal(null)
    // Keep acting on the row that was open, even if the list is re-ordered meanwhile.
    setSelectedId(selected.proposal_id)
    setDialog(which)
  }

  const send = async () => {
    const why = reason.trim()
    if (dialog === 'reject' ? !why : mode === 'existing' && !companyId) return setMissing(true)
    setBusy(true)
    setRefusal(null)
    const refused =
      dialog === 'reject'
        ? await onReject(selected.proposal_id, why)
        : await onApprove(selected.proposal_id, {
            company_id: mode === 'existing' ? companyId : null,
            job_field_id: jobFieldId || null,
          })
    setBusy(false)
    if (refused) setRefusal(refused)
    else setDialog(null)
  }

  const fact = (label: string, value: React.ReactNode) => (
    <div className="grid gap-x-3 py-1 text-sm sm:grid-cols-[140px_minmax(0,1fr)]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words whitespace-pre-line text-foreground">{value}</dd>
    </div>
  )

  return (
    <div className="max-w-[860px]">
      <p className="text-[13px] text-muted-foreground">{t.crumb}</p>
      <h2 className="mb-1 text-[22px] font-bold text-foreground">{t.title}</h2>
      <p className="mb-3 text-[13px] text-muted-foreground">{t.note}</p>
      {problem ? (
        <p role="alert" className="mb-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}

      {!selected ? (
        <p className="rounded-[14px] border border-border bg-card p-4 text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <>
          <div className="mb-3.5 overflow-x-auto rounded-[14px] border border-border bg-card">
            <table className={table}>
              <thead>
                <tr>
                  <th scope="col">{t.student}</th>
                  <th scope="col">{t.what}</th>
                  <th scope="col" className="hidden sm:table-cell">
                    {t.sent}
                  </th>
                  <th scope="col">{t.status}</th>
                </tr>
              </thead>
              <tbody>
                {proposals.map((item) => (
                  <tr key={item.proposal_id}>
                    <td>
                      <button
                        type="button"
                        aria-pressed={item.proposal_id === selected.proposal_id}
                        onClick={() => setSelectedId(item.proposal_id)}
                        className="min-h-6 rounded text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring aria-pressed:font-semibold aria-pressed:text-primary-text pointer-coarse:min-h-11"
                      >
                        {item.student_name}
                      </button>
                    </td>
                    <td>
                      {item.position_name} · {item.company_name}
                    </td>
                    <td className="hidden whitespace-nowrap sm:table-cell">{readableDay(item.created_at, language)}</td>
                    <td className="whitespace-nowrap">
                      <ApplicationBadge
                        tone={PROPOSAL_STATUS[item.status].tone}
                        label={PROPOSAL_STATUS[item.status][language]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section
            aria-label={`${t.chosen} ${selected.student_name}`}
            className="rounded-[14px] border border-border bg-card p-4"
          >
            <p className="font-semibold text-foreground">
              {selected.student_name} · {selected.student_code}
            </p>
            <p className="mb-2 text-[13px] text-muted-foreground">
              {selected.position_name} · {selected.company_name}
            </p>
            <dl>
              {fact(t.company, selected.company_name)}
              {fact(t.address, `${selected.address}\n${selected.province}`)}
              {selected.website
                ? fact(
                    t.website,
                    isWebLink(selected.website) ? (
                      <a href={selected.website} target="_blank" rel="noopener noreferrer" className="text-primary-text underline underline-offset-4">
                        {selected.website}
                      </a>
                    ) : (
                      selected.website
                    )
                  )
                : null}
              {selected.job_field_name ? fact(t.jobField, selected.job_field_name) : null}
              {fact(t.work, selected.job_description)}
              {fact(t.period, `${readableDay(selected.start_date, language)} – ${readableDay(selected.end_date, language)}`)}
              {fact(t.sent, readableDay(selected.created_at, language))}
              {fact(t.contact, `${selected.contact_name}\n${selected.contact_email}\n${selected.contact_phone}`)}
              {selected.status === 'rejected' && selected.review_note ? fact(t.reason, selected.review_note) : null}
            </dl>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {selected.has_attachment ? (
                <button type="button" onClick={() => onOpenAttachment(selected.proposal_id)} className={outline}>
                  <Paperclip aria-hidden="true" className="size-4" />
                  {t.file}
                </button>
              ) : (
                <span />
              )}
              {selected.status === 'pending' ? (
                <div className="flex gap-2">
                  <button type="button" onClick={() => openDialog('reject')} className={outline}>
                    {t.reject}
                  </button>
                  <button type="button" onClick={() => openDialog('approve')} className={filled}>
                    {t.approve}
                  </button>
                </div>
              ) : null}
            </div>
          </section>

          <DashboardDialog
            open={dialog !== null}
            onOpenChange={(open) => {
              if (!open) setDialog(null)
            }}
            title={dialog === 'reject' ? t.rejectTitle : t.approveTitle}
            description={(dialog === 'reject' ? t.rejectBody : t.approveBody)(selected.student_name)}
            closeLabel={t.close}
            footer={
              <>
                <button type="button" onClick={() => setDialog(null)} className={outline}>
                  {t.cancel}
                </button>
                <button type="button" disabled={busy} onClick={() => void send()} className={filled}>
                  {dialog === 'reject' ? t.reject : t.approve}
                </button>
              </>
            }
          >
            {dialog === 'reject' ? (
              <>
                <label htmlFor={`${id}-reason`} className="block text-sm font-medium">
                  {t.why}
                </label>
                <textarea
                  id={`${id}-reason`}
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value)
                    setMissing(false)
                  }}
                  className={field}
                />
              </>
            ) : (
              <>
                <fieldset>
                  <legend className="text-sm font-medium">{t.which}</legend>
                  {(['create', 'existing'] as const).map((value) => (
                    <label key={value} className="flex min-h-8 items-center gap-2 text-sm pointer-coarse:min-h-11">
                      <input
                        type="radio"
                        name={`${id}-mode`}
                        checked={mode === value}
                        onChange={() => {
                          setMode(value)
                          setMissing(false)
                        }}
                        className="size-4 accent-primary"
                      />
                      {value === 'create' ? t.create : t.existing}
                    </label>
                  ))}
                </fieldset>
                {mode === 'existing' ? (
                  <>
                    <label htmlFor={`${id}-company`} className="mt-3 block text-sm font-medium">
                      {t.pick}
                    </label>
                    <select
                      id={`${id}-company`}
                      value={companyId}
                      onChange={(event) => {
                        setCompanyId(event.target.value)
                        setMissing(false)
                      }}
                      className={field}
                    >
                      <option value="">{t.pick}</option>
                      {companies.map((item) => (
                        <option key={item.company_id} value={item.company_id}>
                          {item.company_name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[13px] text-muted-foreground">{t.keep}</p>
                  </>
                ) : null}
                <label htmlFor={`${id}-field`} className="mt-3 block text-sm font-medium">
                  {t.optional}
                </label>
                <select id={`${id}-field`} value={jobFieldId} onChange={(event) => setJobFieldId(event.target.value)} className={field}>
                  <option value="">{t.none}</option>
                  {jobFields.map((item) => (
                    <option key={item.job_field_id} value={item.job_field_id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </>
            )}
            {missing || refusal ? (
              <p role="alert" className="mt-2 text-[13px] text-destructive">
                {missing ? (dialog === 'reject' ? t.needReason : t.needCompany) : refusal}
              </p>
            ) : null}
          </DashboardDialog>
        </>
      )}
    </div>
  )
}
