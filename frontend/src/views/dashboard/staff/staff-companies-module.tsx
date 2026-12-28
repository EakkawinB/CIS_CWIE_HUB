'use client'

// Companies, positions and job fields (R7, R12). The guide draws no screen for
// them, so its table, card, badge and dialog patterns are followed (R29).
import { useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import Image from 'next/image'
import { Building2, Check, Clock, Minus, Plus, X } from 'lucide-react'

import { DashboardDialog, dashboardToast } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import type { CompanyResponseDto, JobFieldDto, PositionResponseDto } from '@/src/services/api'

import { CompanyLogoUpload } from './company-logo-upload'
import { field, filled, outline, table } from './guide-styles'
import { StaffEndpointError, StaffModuleHeader } from './staff-module-primitives'

const TEXT = {
  th: {
    title: 'บริษัทและตำแหน่งฝึกงาน',
    lead: 'จัดการบริษัท ตำแหน่งที่เปิดรับ และรายการสายงาน',
    tabs: { companies: 'บริษัท', positions: 'ตำแหน่ง', fields: 'สายงาน' },
    add: { companies: 'เพิ่มบริษัท', positions: 'เพิ่มตำแหน่ง', fields: 'เพิ่มสายงาน' },
    editTitle: { companies: 'แก้ไขบริษัท', positions: 'แก้ไขตำแหน่ง', fields: 'แก้ไขสายงาน' },
    empty: { companies: 'ยังไม่มีบริษัท', positions: 'ยังไม่มีตำแหน่ง', fields: 'ยังไม่มีสายงาน' },
    search: 'ค้นหา',
    noMatch: 'ไม่พบรายการที่ค้นหา',
    edit: 'แก้ไข',
    restore: 'กู้คืน',
    restored: 'กู้คืนบริษัทแล้ว ตำแหน่งของบริษัทยังปิดรับ',
    restoreFailed: 'กู้คืนไม่สำเร็จ กรุณาลองใหม่',
    save: 'บันทึก',
    cancel: 'ยกเลิก',
    close: 'ปิดหน้าต่าง',
    saveFailed: 'บันทึกไม่สำเร็จ กรุณาลองใหม่',
    duplicate: 'มีสายงานชื่อนี้แล้ว',
    actions: 'การดำเนินการ',
    company: 'บริษัท',
    companyName: 'ชื่อบริษัท',
    logoFailed: 'บันทึกบริษัทแล้ว แต่อัปโหลดโลโก้ไม่สำเร็จ กรุณาแก้ไขบริษัทแล้วเลือกไฟล์อีกครั้ง',
    industry: 'ประเภทธุรกิจ',
    description: 'รายละเอียด',
    province: 'จังหวัด',
    address: 'ที่อยู่',
    website: 'เว็บไซต์',
    email: 'อีเมล',
    phone: 'โทรศัพท์',
    status: 'สถานะ',
    reason: 'เหตุผล',
    landing: 'แสดงบนหน้าแรก',
    shown: 'แสดง',
    hidden: 'ไม่แสดง',
    positionCount: 'จำนวนตำแหน่ง',
    companyStatus: { active: 'ใช้งาน', paused: 'พักรับชั่วคราว', blocked: 'ระงับ', removed: 'ปิดใช้' },
    position: 'ตำแหน่ง',
    positionName: 'ชื่อตำแหน่ง',
    jobField: 'สายงาน',
    noJobField: 'ยังไม่มีสายงาน เพิ่มได้ที่แท็บสายงาน',
    notChosen: 'ไม่ระบุ',
    requirements: 'คุณสมบัติ (ข้อละบรรทัด)',
    skills: 'ทักษะที่ต้องการ',
    projectTopic: 'หัวข้อโครงงาน',
    capacity: 'จำนวนรับ',
    taken: 'รับแล้ว',
    allowance: 'เบี้ยเลี้ยง (บาท)',
    startDate: 'วันเริ่มฝึก',
    endDate: 'วันสิ้นสุดการฝึก',
    deadline: 'วันปิดรับสมัคร',
    noDeadline: 'ไม่กำหนดวันปิดรับ',
    positionStatus: { open: 'เปิดรับ', closed: 'ปิดรับ' },
    fieldName: 'ชื่อสายงาน',
    inUse: 'ใช้งาน',
    notInUse: 'ปิดใช้',
    active: 'ใช้งาน',
  },
  en: {
    title: 'Companies and positions',
    lead: 'Manage companies, open positions and the job field list',
    tabs: { companies: 'Companies', positions: 'Positions', fields: 'Job fields' },
    add: { companies: 'Add company', positions: 'Add position', fields: 'Add job field' },
    editTitle: { companies: 'Edit company', positions: 'Edit position', fields: 'Edit job field' },
    empty: { companies: 'No companies yet', positions: 'No positions yet', fields: 'No job fields yet' },
    search: 'Search',
    noMatch: 'Nothing matches your search',
    edit: 'Edit',
    restore: 'Restore',
    restored: 'Company restored. Its positions are still closed',
    restoreFailed: 'Could not restore. Please try again',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close dialog',
    saveFailed: 'Could not save. Please try again',
    duplicate: 'A job field with this name already exists',
    actions: 'Actions',
    company: 'Company',
    companyName: 'Company name',
    logoFailed: 'Company saved, but the logo was not uploaded. Edit the company and choose the file again',
    industry: 'Industry',
    description: 'Description',
    province: 'Province',
    address: 'Address',
    website: 'Website',
    email: 'Email',
    phone: 'Phone',
    status: 'Status',
    reason: 'Reason',
    landing: 'Show on the home page',
    shown: 'Shown',
    hidden: 'Hidden',
    positionCount: 'Positions',
    companyStatus: { active: 'Active', paused: 'Paused', blocked: 'Blocked', removed: 'Removed' },
    position: 'Position',
    positionName: 'Position name',
    jobField: 'Job field',
    noJobField: 'No job fields yet. Add one in the Job fields tab',
    notChosen: 'Not set',
    requirements: 'Requirements (one per line)',
    skills: 'Required skills',
    projectTopic: 'Project topic',
    capacity: 'Places',
    taken: 'Taken',
    allowance: 'Allowance (THB)',
    startDate: 'Start date',
    endDate: 'End date',
    deadline: 'Application deadline',
    noDeadline: 'No closing date',
    positionStatus: { open: 'Open', closed: 'Closed' },
    fieldName: 'Job field name',
    inUse: 'In use',
    notInUse: 'Off',
    active: 'In use',
  },
}

type Text = (typeof TEXT)['th']
type Tab = 'companies' | 'positions' | 'fields'
const TABS: Tab[] = ['companies', 'positions', 'fields']

/** What a dialog's form holds, by input name. Checkboxes that are off are absent. */
export type FormValues = Record<string, FormDataEntryValue>
/** 'logoFailed': the record is saved and only its picture is not. */
export type SaveRecord = (id: string | null, values: FormValues) => Promise<void | 'logoFailed'>

const TONES = {
  ok: ['bg-success-bg text-success', Check],
  waiting: ['bg-warning-bg text-warning', Clock],
  stopped: ['bg-destructive-bg text-destructive', X],
  off: ['bg-muted text-muted-foreground', Minus],
} as const

function Badge({ tone, label }: { tone: keyof typeof TONES; label: string }) {
  const [colour, Icon] = TONES[tone]
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', colour)}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  )
}

// A day with no time: formatted as UTC so that no time zone moves it.
const day = (iso: string, language: 'th' | 'en') =>
  new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`)
  )

interface Column<Row> {
  header: string
  cell: (row: Row) => ReactNode
}

/** A table on a wide screen, one card per row on a phone. The first column names the row. */
function Records<Row>({
  caption,
  columns,
  rows,
  rowKey,
  actionsHeader,
  action,
}: {
  caption: string
  columns: Column<Row>[]
  rows: Row[]
  rowKey: (row: Row) => string
  actionsHeader: string
  action: (row: Row) => ReactNode
}) {
  const [first, ...rest] = columns
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className={table}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.header}>{column.header}</th>
              ))}
              <th>
                <span className="sr-only">{actionsHeader}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="align-middle hover:bg-primary-soft">
                {columns.map((column) => (
                  <td key={column.header}>{column.cell(row)}</td>
                ))}
                <td className="text-right">{action(row)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 px-4 pb-4 md:hidden">
        {rows.map((row) => (
          <article key={rowKey(row)} className="rounded-xl border border-border p-3 text-sm [overflow-wrap:anywhere]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 font-semibold">{first.cell(row)}</div>
              {action(row)}
            </div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1">
              {rest.map((column) => (
                <div key={column.header} className="contents">
                  <dt className="text-muted-foreground">{column.header}</dt>
                  <dd className="min-w-0">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </>
  )
}

function EditDialog({
  title,
  t,
  onClose,
  onSave,
  children,
}: {
  title: string
  t: Text
  onClose: () => void
  onSave: (values: FormValues) => ReturnType<SaveRecord>
  children: ReactNode
}) {
  const formId = useId()
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setFailure(null)
    try {
      if (await onSave(Object.fromEntries(new FormData(event.currentTarget)))) dashboardToast(t.logoFailed, 'error')
      onClose()
    } catch (error) {
      // Only a name already taken answers 409 on these routes.
      setFailure((error as { response?: { status?: number } }).response?.status === 409 ? t.duplicate : t.saveFailed)
    } finally {
      setBusy(false)
    }
  }

  return (
    <DashboardDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title={title}
      closeLabel={t.close}
      footer={
        <>
          <button type="button" className={cn(outline, 'min-h-10 px-4 text-sm')} onClick={onClose}>
            {t.cancel}
          </button>
          <button type="submit" form={formId} className={cn(filled, 'min-h-10 px-4 text-sm')} disabled={busy}>
            {t.save}
          </button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)} className="grid gap-3 sm:grid-cols-2">
        {children}
        {failure ? (
          <p role="alert" className="text-[13px] text-destructive sm:col-span-2">
            {failure}
          </p>
        ) : null}
      </form>
    </DashboardDialog>
  )
}

function Labelled({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={cn('block text-sm font-semibold', wide && 'sm:col-span-2')}>
      {label}
      {children}
    </label>
  )
}

function CompanyFields({ company, t, language }: { company: CompanyResponseDto | null; t: Text; language: 'th' | 'en' }) {
  const [status, setStatus] = useState(company?.status ?? 'active')
  return (
    <>
      <Labelled label={t.companyName} wide>
        <input className={field} name="company_name" required defaultValue={company?.company_name} />
      </Labelled>
      <CompanyLogoUpload language={language} />
      <Labelled label={t.industry}>
        <input className={field} name="industry" defaultValue={company?.industry ?? ''} />
      </Labelled>
      <Labelled label={t.province}>
        <input className={field} name="province" defaultValue={company?.province ?? ''} />
      </Labelled>
      <Labelled label={t.address} wide>
        <input className={field} name="address" defaultValue={company?.address ?? ''} />
      </Labelled>
      <Labelled label={t.email}>
        <input className={field} name="email" type="email" defaultValue={company?.email ?? ''} />
      </Labelled>
      <Labelled label={t.phone}>
        <input className={field} name="phone" type="tel" defaultValue={company?.phone ?? ''} />
      </Labelled>
      <Labelled label={t.website} wide>
        <input className={field} name="website" type="url" defaultValue={company?.website ?? ''} />
      </Labelled>
      <Labelled label={t.description} wide>
        <textarea className={field} name="description" rows={2} defaultValue={company?.description ?? ''} />
      </Labelled>
      <Labelled label={t.status}>
        <select className={field} name="status" value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
          <option value="active">{t.companyStatus.active}</option>
          <option value="paused">{t.companyStatus.paused}</option>
          <option value="blocked">{t.companyStatus.blocked}</option>
        </select>
      </Labelled>
      <label className="flex min-h-11 items-center gap-2 self-end text-sm font-semibold">
        <input type="checkbox" name="show_on_landing" className="size-4 accent-primary" defaultChecked={company?.show_on_landing} />
        {t.landing}
      </label>
      {status !== 'active' ? (
        <Labelled label={t.reason} wide>
          <textarea className={field} name="status_reason" required rows={2} maxLength={500} defaultValue={company?.status_reason ?? ''} />
        </Labelled>
      ) : null}
    </>
  )
}

function PositionFields({
  position,
  companies,
  jobFields,
  t,
}: {
  position: PositionResponseDto | null
  companies: CompanyResponseDto[]
  jobFields: JobFieldDto[]
  t: Text
}) {
  // A field switched off stays selectable on the position that already has it.
  const choices = jobFields.filter((item) => item.is_active || item.job_field_id === position?.job_field_id)
  const [startDate, setStartDate] = useState(position?.start_date ?? '')
  return (
    <>
      <Labelled label={t.company} wide>
        <select className={field} name="company_id" required defaultValue={position?.company_id ?? ''}>
          <option value="" disabled>
            {t.notChosen}
          </option>
          {companies.filter((company) => company.is_active || company.company_id === position?.company_id).map((company) => (
            <option key={company.company_id} value={company.company_id}>
              {company.company_name}
            </option>
          ))}
        </select>
      </Labelled>
      <Labelled label={t.positionName} wide>
        <input className={field} name="position_name" required maxLength={100} defaultValue={position?.position_name} />
      </Labelled>
      <div className="sm:col-span-2">
        <Labelled label={t.jobField}>
          <select className={field} name="job_field_id" disabled={choices.length === 0} defaultValue={position?.job_field_id ?? ''}>
            <option value="">{t.notChosen}</option>
            {choices.map((item) => (
              <option key={item.job_field_id} value={item.job_field_id}>
                {item.name}
              </option>
            ))}
          </select>
        </Labelled>
        {choices.length === 0 ? <p className="mt-1 text-[13px] text-muted-foreground">{t.noJobField}</p> : null}
      </div>
      <Labelled label={t.description} wide>
        <textarea className={field} name="description" rows={2} defaultValue={position?.description ?? ''} />
      </Labelled>
      <Labelled label={t.requirements} wide>
        <textarea className={field} name="requirements" rows={2} defaultValue={position?.requirements?.join('\n') ?? ''} />
      </Labelled>
      <Labelled label={t.skills} wide>
        <textarea className={field} name="required_skills" rows={2} defaultValue={position?.required_skills ?? ''} />
      </Labelled>
      <Labelled label={t.projectTopic} wide>
        <input className={field} name="project_topic" defaultValue={position?.project_topic ?? ''} />
      </Labelled>
      <Labelled label={t.capacity}>
        <input className={field} name="capacity" type="number" min={1} step={1} required defaultValue={position?.capacity ?? ''} />
      </Labelled>
      <Labelled label={t.allowance}>
        <input className={field} name="salary" type="number" min={0} step="0.01" defaultValue={position?.salary ?? ''} />
      </Labelled>
      <Labelled label={t.startDate}>
        <input className={field} name="start_date" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      </Labelled>
      <Labelled label={t.endDate}>
        <input className={field} name="end_date" type="date" min={startDate || undefined} defaultValue={position?.end_date ?? ''} />
      </Labelled>
      <Labelled label={t.deadline}>
        <input className={field} name="application_deadline" type="date" defaultValue={position?.application_deadline ?? ''} />
      </Labelled>
      <Labelled label={t.status}>
        <select className={field} name="status" defaultValue={position?.status ?? 'open'}>
          <option value="open">{t.positionStatus.open}</option>
          <option value="closed">{t.positionStatus.closed}</option>
        </select>
      </Labelled>
    </>
  )
}

function CompanyName({ company }: { company: CompanyResponseDto }) {
  // Only an https address is shown as a picture, as on the landing page.
  const logo = company.logo_url?.startsWith('https://') ? company.logo_url : null
  return (
    <span className="flex items-center gap-2">
      <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
        {logo ? <Image src={logo} alt="" width={32} height={32} unoptimized className="size-full object-contain" /> : <Building2 className="size-4" aria-hidden />}
      </span>
      <span className="font-semibold text-foreground">{company.company_name}</span>
    </span>
  )
}

export function StaffCompaniesModule({
  companies,
  positions,
  jobFields,
  errors,
  onRetry,
  onSaveCompany,
  onSavePosition,
  onSaveJobField,
  onRestoreCompany,
}: {
  companies: CompanyResponseDto[] | null
  positions: PositionResponseDto[] | null
  jobFields: JobFieldDto[] | null
  errors: { companies?: string; positions?: string; jobFields?: string }
  onRetry: () => void
  onSaveCompany: SaveRecord
  onSavePosition: SaveRecord
  onSaveJobField: SaveRecord
  onRestoreCompany: (id: string) => Promise<void>
}) {
  const { language } = useLanguage()
  const t: Text = TEXT[language]
  const [tab, setTab] = useState<Tab>('companies')
  const [search, setSearch] = useState('')
  // null: closed. { row: null }: a new record.
  const [editing, setEditing] = useState<{ row: unknown } | null>(null)

  const [restoring, setRestoring] = useState<string | null>(null)

  const restore = async (id: string) => {
    setRestoring(id)
    try {
      await onRestoreCompany(id)
      dashboardToast(t.restored)
    } catch {
      dashboardToast(t.restoreFailed, 'error')
    } finally {
      setRestoring(null)
    }
  }

  const companyName = (id: string) => companies?.find((company) => company.company_id === id)?.company_name ?? '—'
  const jobFieldName = (id: string | null | undefined) => jobFields?.find((item) => item.job_field_id === id)?.name ?? '—'
  const query = search.trim().toLowerCase()
  const matches = (...values: (string | null | undefined)[]) => !query || values.some((value) => value?.toLowerCase().includes(query))

  const select = (next: Tab) => {
    setTab(next)
    setSearch('')
    setEditing(null)
  }
  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]
    select(next)
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus()
  }

  // A removed company is restored before it can be edited.
  const rowButton = (row: unknown) => {
    const removed = tab === 'companies' && !(row as CompanyResponseDto).is_active
    const id = removed ? (row as CompanyResponseDto).company_id : null
    return (
      <button
        type="button"
        className={outline}
        disabled={id !== null && restoring === id}
        onClick={() => (id === null ? setEditing({ row }) : void restore(id))}
      >
        {removed ? t.restore : t.edit}
      </button>
    )
  }

  const list = <Row,>(all: Row[] | null, error: string | undefined, found: Row[], columns: Column<Row>[], rowKey: (row: Row) => string) => {
    if (error) return <StaffEndpointError message={error} onRetry={onRetry} />
    if (!all?.length || !found.length) {
      return <p className="px-4 pb-4 text-sm text-muted-foreground">{all?.length ? t.noMatch : t.empty[tab]}</p>
    }
    return <Records caption={t.tabs[tab]} columns={columns} rows={found} rowKey={rowKey} actionsHeader={t.actions} action={rowButton} />
  }

  const save = tab === 'companies' ? onSaveCompany : tab === 'positions' ? onSavePosition : onSaveJobField
  const editingRow = editing?.row ?? null
  const editingId = editingRow
    ? (editingRow as Record<string, string>)[tab === 'companies' ? 'company_id' : tab === 'positions' ? 'position_id' : 'job_field_id']
    : null

  return (
    <div id="staff-companies-module" className="space-y-4">
      <StaffModuleHeader title={t.title} description={t.lead} />

      <div role="tablist" aria-label={t.title} onKeyDown={moveTab} className="flex w-full gap-1 rounded-xl bg-muted p-1 sm:w-fit">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            id={`tab-${item}`}
            data-tab={item}
            aria-selected={tab === item}
            aria-controls="staff-companies-panel"
            tabIndex={tab === item ? 0 : -1}
            onClick={() => select(item)}
            className={cn(
              'min-h-9 flex-1 rounded-[9px] px-4 text-sm font-semibold transition-colors pointer-coarse:min-h-11 sm:flex-none',
              tab === item ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.tabs[item]}
          </button>
        ))}
      </div>

      <section
        id="staff-companies-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
        className="overflow-hidden rounded-[14px] border border-border bg-card"
      >
        <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="search"
            aria-label={t.search}
            placeholder={t.search}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={cn(field, 'mt-0 sm:max-w-xs')}
          />
          <button type="button" className={cn(filled, 'min-h-10 px-4 text-sm')} onClick={() => setEditing({ row: null })}>
            <Plus className="size-4" aria-hidden />
            {t.add[tab]}
          </button>
        </div>

        {tab === 'companies'
          ? list(
              companies,
              errors.companies,
              (companies ?? []).filter((company) => matches(company.company_name, company.province, company.industry)),
              [
                { header: t.company, cell: (company) => <CompanyName company={company} /> },
                { header: t.province, cell: (company) => company.province || '—' },
                {
                  header: t.status,
                  cell: (company) => {
                    const status = company.is_active ? (company.status ?? 'active') : 'removed'
                    const tone = ({ active: 'ok', paused: 'waiting', blocked: 'stopped', removed: 'off' } as const)[status]
                    return <Badge tone={tone} label={t.companyStatus[status]} />
                  },
                },
                { header: t.landing, cell: (company) => (company.show_on_landing ? t.shown : t.hidden) },
                {
                  header: t.positionCount,
                  cell: (company) => positions?.filter((position) => position.company_id === company.company_id).length ?? '—',
                },
              ],
              (company) => company.company_id
            )
          : tab === 'positions'
            ? list(
                positions,
                errors.positions,
                (positions ?? []).filter((position) =>
                  matches(position.position_name, companyName(position.company_id), jobFieldName(position.job_field_id))
                ),
                [
                  { header: t.position, cell: (position) => <span className="font-semibold text-foreground">{position.position_name}</span> },
                  { header: t.company, cell: (position) => companyName(position.company_id) },
                  { header: t.jobField, cell: (position) => jobFieldName(position.job_field_id) },
                  { header: t.taken, cell: (position) => `${position.taken ?? '—'}/${position.capacity ?? '—'}` },
                  {
                    header: t.deadline,
                    cell: (position) => (position.application_deadline ? day(position.application_deadline, language) : t.noDeadline),
                  },
                  {
                    header: t.status,
                    cell: (position) => (
                      <Badge
                        tone={position.status === 'open' ? 'ok' : 'off'}
                        label={position.status === 'open' ? t.positionStatus.open : t.positionStatus.closed}
                      />
                    ),
                  },
                ],
                (position) => position.position_id
              )
            : list(
                jobFields,
                errors.jobFields,
                (jobFields ?? []).filter((item) => matches(item.name)),
                [
                  { header: t.jobField, cell: (item) => <span className="font-semibold text-foreground">{item.name}</span> },
                  { header: t.status, cell: (item) => <Badge tone={item.is_active ? 'ok' : 'off'} label={item.is_active ? t.inUse : t.notInUse} /> },
                ],
                (item) => item.job_field_id
              )}
      </section>

      {editing ? (
        <EditDialog
          title={editingRow ? t.editTitle[tab] : t.add[tab]}
          t={t}
          onClose={() => setEditing(null)}
          onSave={(values) => save(editingId, values)}
        >
          {tab === 'companies' ? (
            <CompanyFields company={editingRow as CompanyResponseDto | null} t={t} language={language} />
          ) : tab === 'positions' ? (
            <PositionFields
              position={editingRow as PositionResponseDto | null}
              companies={companies ?? []}
              jobFields={jobFields ?? []}
              t={t}
            />
          ) : (
            <>
              <Labelled label={t.fieldName} wide>
                <input className={field} name="name" required maxLength={100} defaultValue={(editingRow as JobFieldDto | null)?.name} />
              </Labelled>
              <label className="flex min-h-11 items-center gap-2 text-sm font-semibold sm:col-span-2">
                <input
                  type="checkbox"
                  name="is_active"
                  className="size-4 accent-primary"
                  defaultChecked={(editingRow as JobFieldDto | null)?.is_active ?? true}
                />
                {t.active}
              </label>
            </>
          )}
        </EditDialog>
      ) : null}
    </div>
  )
}
