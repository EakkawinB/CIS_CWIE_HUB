'use client'

import { useState } from 'react'
import {
  CheckCircle2,
  ClipboardCheck,
  RefreshCw,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardDialog,
  DashboardTextarea,
  DataTable,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import {
  approveRegistrationRequest,
  rejectRegistrationRequest,
  type RegistrationRequestDto,
} from '@/src/services/api'

import {
  StaffEndpointError,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import { StaffApplications } from './staff-applications'
import { SHOW_LEGACY_REGISTRATION_QUEUE, type StaffWorkspaceData } from './staff-types'

const formatInternshipStatus = createEnumFormatter('internshipStatus')

type UserManagementSubTab = 'applications' | 'registrations' | 'assignments'

const ACTION_DONE: Record<string, [string, string]> = {
  approve: ['อนุมัติคำขอสมัครใช้งานแล้ว', 'Registration approved.'],
  'registration-approve': ['อนุมัติคำขอสมัครใช้งานแล้ว', 'Registration approved.'],
  'registration-reject': ['ปฏิเสธคำขอสมัครใช้งานแล้ว', 'Registration rejected.'],
}

function actionDoneMessage(action: string, isThai: boolean) {
  const [th, en] = ACTION_DONE[action] ?? ['ดำเนินการเรียบร้อยแล้ว', 'Done.']
  return isThai ? th : en
}

export function StaffUserManagementModule({
  data,
  onRefresh,
  onReloadApplications,
}: {
  data: StaffWorkspaceData
  onRefresh: () => Promise<void>
  onReloadApplications: () => Promise<void>
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [subTab, setSubTab] = useState<UserManagementSubTab>('applications')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [registrationRejectTarget, setRegistrationRejectTarget] = useState<RegistrationRequestDto | null>(null)
  const [registrationNote, setRegistrationNote] = useState('')

  const runAction = async (key: string, action: () => Promise<unknown>) => {
    setBusyKey(key)
    setActionError(null)
    try {
      await action()
      dashboardToast(actionDoneMessage(key.split(':')[0], isThai))
      await onRefresh()
      return true
    } catch (error) {
      console.error('Staff action could not be completed', error)
      setActionError(isThai ? 'การดำเนินการไม่สำเร็จ กรุณาลองใหม่' : 'The action could not be completed. Please try again.')
      return false
    } finally {
      setBusyKey(null)
    }
  }

  const submitRegistrationRejection = async () => {
    if (!registrationRejectTarget) return
    const ok = await runAction(`registration-reject:${registrationRejectTarget.request_id}`, () =>
      rejectRegistrationRequest(registrationRejectTarget.request_id, registrationNote.trim())
    )
    if (ok) {
      setRegistrationRejectTarget(null)
      setRegistrationNote('')
    }
  }

  const registrations = data.registrations ?? []
  const assignments = data.assignments ?? []

  return (
    <div id="staff-user-management-module" className="space-y-6">
      {subTab !== 'applications' ? (
        <StaffModuleHeader
          title={isThai ? 'ใบสมัครและนัดสัมภาษณ์' : 'Applications & interviews'}
          description={isThai ? 'ดูคิวใบสมัคร นัดสัมภาษณ์ และบันทึกผล' : 'The application queue: schedule interviews and record results.'}
          action={<DashboardButton type="button" variant="outline" size="md" onClick={() => void onRefresh()}><RefreshCw className="size-4" />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>}
        />
      ) : null}

      {/* Advisor assignments are listed under the advisors tab; this row only served the old queue. */}
      {SHOW_LEGACY_REGISTRATION_QUEUE ? (
        <div className="flex flex-wrap gap-2 rounded-lg border border-border bg-card p-4" role="tablist" aria-label={isThai ? 'มุมมองคำขอ' : 'Request views'}>
          {[
            { id: 'applications' as const, label: isThai ? 'ใบสมัคร' : 'Applications', icon: ClipboardCheck, count: data.applications?.total },
            { id: 'registrations' as const, label: isThai ? 'คำขอสมัครใช้งาน' : 'Registration requests', icon: UserPlus, count: registrations.length },
            { id: 'assignments' as const, label: isThai ? 'การมอบหมายที่ปรึกษา' : 'Advisor assignments', icon: UserCheck, count: assignments.length },
          ].map((tab) => {
            const Icon = tab.icon
            return (
              <DashboardButton key={tab.id} type="button" role="tab" aria-selected={subTab === tab.id} variant={subTab === tab.id ? 'primary' : 'outline'} size="md" onClick={() => setSubTab(tab.id)}>
                <Icon className="size-4" />{tab.label}
                {typeof tab.count === 'number' ? <DashboardBadge label={String(tab.count)} className={subTab === tab.id ? 'bg-primary-foreground/20 text-primary-foreground ring-primary-foreground/30' : undefined} /> : null}
              </DashboardButton>
            )
          })}
        </div>
      ) : null}

      {actionError ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{actionError}</div> : null}

      {subTab === 'applications' ? (
        <StaffApplications
          applications={data.applications?.items ?? []}
          positions={data.positions ?? []}
          error={data.errors.applications}
          onReload={onReloadApplications}
        />
      ) : subTab === 'registrations' ? (
        data.errors.registrations ? (
          <StaffEndpointError message={data.errors.registrations} onRetry={() => void onRefresh()} />
        ) : (
          <StaffPanel>
            <StaffPanelTitle title={isThai ? 'คำขอสมัครใช้งาน' : 'Registration requests'} description={isThai ? 'อนุมัติหรือปฏิเสธคำขอตามสถานะปัจจุบัน' : 'Approve or reject requests according to their current status.'} action={<DashboardBadge tone="neutral" label={String(registrations.length)} />} />
            <div className="hidden md:block">
              <DataTable caption={isThai ? 'คำขอสมัครใช้งาน' : 'Registration requests'}>
                <thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">GPAX</th><th className="px-4 py-3">{isThai ? 'วันที่ส่ง' : 'Submitted'}</th><th className="px-4 py-3 text-right">{isThai ? 'การดำเนินการ' : 'Actions'}</th></tr></thead>
                <tbody className="divide-y divide-border">{registrations.map((registration) => <tr key={registration.request_id} className="hover:bg-muted/25"><td className="px-4 py-3"><p className="font-semibold text-foreground">{registration.full_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{registration.student_code} · {registration.email}</p></td><td className="px-4 py-3 font-mono text-foreground">{registration.declared_gpax ?? '—'}</td><td className="px-4 py-3 text-muted-foreground">{registration.created_at ? new Date(registration.created_at).toLocaleDateString(isThai ? 'th-TH' : 'en-GB') : '—'}</td><td className="px-4 py-3 text-right"><div className="flex justify-end gap-2"><DashboardButton type="button" variant="secondary" size="sm" disabled={busyKey !== null} onClick={() => void runAction(`registration-approve:${registration.request_id}`, () => approveRegistrationRequest(registration.request_id))}><CheckCircle2 className="size-4" />{isThai ? 'อนุมัติ' : 'Approve'}</DashboardButton><DashboardButton type="button" variant="ghost" size="sm" onClick={() => setRegistrationRejectTarget(registration)} className="text-destructive"><XCircle className="size-4" />{isThai ? 'ปฏิเสธ' : 'Reject'}</DashboardButton></div></td></tr>)}</tbody>
              </DataTable>
            </div>
            <div className="grid gap-3 md:hidden">{registrations.map((registration) => <article key={registration.request_id} className="rounded-lg border border-border bg-card p-4"><p className="font-semibold text-foreground">{registration.full_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{registration.student_code} · {registration.email}</p><div className="mt-4 flex flex-wrap justify-end gap-2"><DashboardButton type="button" variant="secondary" size="sm" disabled={busyKey !== null} onClick={() => void runAction(`registration-approve:${registration.request_id}`, () => approveRegistrationRequest(registration.request_id))}><CheckCircle2 className="size-4" />{isThai ? 'อนุมัติ' : 'Approve'}</DashboardButton><DashboardButton type="button" variant="ghost" size="sm" onClick={() => setRegistrationRejectTarget(registration)} className="text-destructive"><XCircle className="size-4" />{isThai ? 'ปฏิเสธ' : 'Reject'}</DashboardButton></div></article>)}</div>
          </StaffPanel>
        )
      ) : data.errors.assignments ? (
        <StaffEndpointError message={data.errors.assignments} onRetry={() => void onRefresh()} />
      ) : (
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'การมอบหมายอาจารย์ที่ปรึกษา' : 'Advisor assignments'} description={isThai ? 'ดูอย่างเดียวตามขอบเขต Wave E' : 'Read-only in this wave as requested.'} />
          <div className="hidden md:block"><DataTable caption={isThai ? 'การมอบหมายอาจารย์' : 'Advisor assignments'}><thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">{isThai ? 'อาจารย์' : 'Advisor'}</th><th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead><tbody className="divide-y divide-border">{assignments.map((assignment) => <tr key={assignment.assignment_id}><td className="px-4 py-3 font-semibold text-foreground">{assignment.student_name}</td><td className="px-4 py-3 text-foreground">{assignment.advisor_name}</td><td className="px-4 py-3"><p className="font-medium text-foreground">{assignment.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.position_name}</p></td><td className="px-4 py-3 text-right"><DashboardBadge tone="neutral" label={(assignment.internship_status ? formatInternshipStatus(assignment.internship_status, language) : '-')} /></td></tr>)}</tbody></DataTable></div>
          <div className="grid gap-3 md:hidden">{assignments.map((assignment) => <article key={assignment.assignment_id} className="rounded-lg border border-border bg-card p-4"><div className="flex justify-between gap-3"><p className="font-semibold text-foreground">{assignment.student_name}</p><DashboardBadge tone="neutral" label={(assignment.internship_status ? formatInternshipStatus(assignment.internship_status, language) : '-')} /></div><p className="mt-2 text-sm text-foreground">{assignment.advisor_name}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.company_name} · {assignment.position_name}</p></article>)}</div>
        </StaffPanel>
      )}

      <DashboardDialog
        open={Boolean(registrationRejectTarget)}
        onOpenChange={(open) => { if (!open) setRegistrationRejectTarget(null) }}
        title={isThai ? 'ยืนยันการปฏิเสธคำขอ' : 'Confirm registration rejection'}
        description={registrationRejectTarget ? (isThai ? `คำขอของ ${registrationRejectTarget.full_name} จะถูกปฏิเสธและสถานะจะเปลี่ยนทันที` : `${registrationRejectTarget.full_name}'s request will be rejected and their status will change immediately.`) : ''}
        closeLabel={isThai ? 'ปิด' : 'Close'}
        footer={<><DashboardButton type="button" variant="outline" size="md" onClick={() => setRegistrationRejectTarget(null)}>{isThai ? 'ยกเลิก' : 'Cancel'}</DashboardButton><DashboardButton type="button" variant="destructive" size="md" disabled={busyKey !== null} onClick={() => void submitRegistrationRejection()}>{isThai ? 'ปฏิเสธ' : 'Reject'}</DashboardButton></>}
      >
        <DashboardTextarea label={isThai ? 'หมายเหตุ' : 'Review note'} value={registrationNote} onChange={(event) => setRegistrationNote(event.target.value)} rows={4} />
      </DashboardDialog>
    </div>
  )
}
