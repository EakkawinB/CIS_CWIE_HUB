'use client'

import { useState } from 'react'
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  RefreshCw,
  UserCheck,
  UserPlus,
  XCircle,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardDialog,
  DashboardInput,
  DashboardSelect,
  DashboardTextarea,
  DataTable,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import {
  acceptApplication,
  approveRegistrationRequest,
  moveApplicationToWaitingResult,
  recordApplicationAttendance,
  rejectApplication,
  rejectRegistrationRequest,
  scheduleApplicationInterview,
  type StaffApplicationResponseDto,
  type RegistrationRequestDto,
} from '@/src/services/api'

import {
  StaffEndpointError,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import type { StaffWorkspaceData } from './staff-types'

const formatApplicationStatus = createEnumFormatter('applicationStatus')
const formatInternshipStatus = createEnumFormatter('internshipStatus')

type UserManagementSubTab = 'applications' | 'registrations' | 'assignments'

const ACTION_DONE: Record<string, [string, string]> = {
  schedule: ['นัดสัมภาษณ์แล้ว', 'Interview scheduled.'],
  attendance: ['บันทึกการเข้าสัมภาษณ์แล้ว', 'Attendance recorded.'],
  waiting: ['ย้ายไปสถานะรอผลแล้ว', 'Moved to waiting for result.'],
  accept: ['รับเข้าฝึกงานแล้ว', 'Application accepted.'],
  reject: ['ปฏิเสธใบสมัครแล้ว', 'Application rejected.'],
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
}: {
  data: StaffWorkspaceData
  onRefresh: () => Promise<void>
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [subTab, setSubTab] = useState<UserManagementSubTab>('applications')
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [scheduleTarget, setScheduleTarget] = useState<StaffApplicationResponseDto | null>(null)
  const [interviewAt, setInterviewAt] = useState('')
  const [interviewChannel, setInterviewChannel] = useState<'online' | 'onsite' | 'phone'>('online')
  const [rejectTarget, setRejectTarget] = useState<StaffApplicationResponseDto | null>(null)
  const [rejectionReason, setRejectionReason] = useState('')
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

  const submitSchedule = async () => {
    if (!scheduleTarget || !interviewAt) return
    const ok = await runAction(`schedule:${scheduleTarget.application_id}`, () =>
      scheduleApplicationInterview(scheduleTarget.application_id, {
        interview_at: new Date(interviewAt).toISOString(),
        interview_channel: interviewChannel,
      })
    )
    if (ok) {
      setScheduleTarget(null)
      setInterviewAt('')
    }
  }

  const submitRejection = async () => {
    if (!rejectTarget) return
    const ok = await runAction(`reject:${rejectTarget.application_id}`, () =>
      rejectApplication(rejectTarget.application_id, rejectionReason.trim() || null)
    )
    if (ok) {
      setRejectTarget(null)
      setRejectionReason('')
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

  const applications = data.applications?.items ?? []
  const registrations = data.registrations ?? []
  const assignments = data.assignments ?? []

  const applicationActions = (application: StaffApplicationResponseDto) => (
    <>
      {application.status === 'applied' ? (
        <DashboardButton type="button" size="sm" onClick={() => setScheduleTarget(application)}>
          <CalendarClock className="size-4" />{isThai ? 'นัดสัมภาษณ์' : 'Schedule'}
        </DashboardButton>
      ) : null}
      {application.status === 'interview_scheduled' ? (
        <>
          <DashboardButton type="button" variant="outline" size="sm" disabled={busyKey !== null} onClick={() => void runAction(`attendance:${application.application_id}`, () => recordApplicationAttendance(application.application_id, true))} className="text-success">
            <CheckCircle2 className="size-4" />{isThai ? 'เข้าร่วม' : 'Attended'}
          </DashboardButton>
          <DashboardButton type="button" variant="outline" size="sm" disabled={busyKey !== null} onClick={() => void runAction(`waiting:${application.application_id}`, () => moveApplicationToWaitingResult(application.application_id))}>
            {isThai ? 'รอผล' : 'Waiting result'}
          </DashboardButton>
        </>
      ) : null}
      {application.status === 'waiting_result' ? (
        <DashboardButton type="button" variant="secondary" size="sm" disabled={busyKey !== null} onClick={() => void runAction(`accept:${application.application_id}`, () => acceptApplication(application.application_id))}>
          <CheckCircle2 className="size-4" />{isThai ? 'รับเข้าฝึกงาน' : 'Accept'}
        </DashboardButton>
      ) : null}
      {['applied', 'interview_scheduled', 'waiting_result'].includes(application.status) ? (
        <DashboardButton type="button" variant="ghost" size="sm" onClick={() => setRejectTarget(application)} className="text-destructive">
          <XCircle className="size-4" />{isThai ? 'ปฏิเสธ' : 'Reject'}
        </DashboardButton>
      ) : null}
      {busyKey?.includes(application.application_id) ? <Loader2 className="size-4 animate-spin text-primary" /> : null}
    </>
  )

  return (
    <div id="staff-user-management-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'การจัดการผู้ใช้และคำขอ' : 'User & Request Management'}
        description={isThai ? 'เชื่อมคิวใบสมัครและคำขอสมัครใช้งาน โดยการแก้ไขใช้ขั้นตอนที่มีอยู่' : 'Application and registration request queues with the available action steps.'}
        action={<DashboardButton type="button" variant="outline" size="md" onClick={() => void onRefresh()}><RefreshCw className="size-4" />{isThai ? 'รีเฟรช' : 'Refresh'}</DashboardButton>}
      />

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

      {actionError ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{actionError}</div> : null}

      {subTab === 'applications' ? (
        data.errors.applications ? (
          <StaffEndpointError message={data.errors.applications} onRetry={() => void onRefresh()} />
        ) : (
          <StaffPanel>
            <StaffPanelTitle title={isThai ? 'คิวใบสมัครและการจับคู่' : 'Application & matching queue'} description={isThai ? 'ดำเนินการตามสถานะของแต่ละคำขอ' : 'Actions follow each request’s current status.'} action={<DashboardBadge tone="neutral" label={String(data.applications?.total ?? 0)} />} />
            <div className="hidden md:block">
              <DataTable caption={isThai ? 'คิวใบสมัคร' : 'Application queue'}>
                <thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th><th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th><th className="px-4 py-3 text-right">{isThai ? 'การดำเนินการ' : 'Actions'}</th></tr></thead>
                <tbody className="divide-y divide-border">{applications.map((application) => <tr key={application.application_id} className="hover:bg-muted/25"><td className="px-4 py-3"><p className="font-semibold text-foreground">{application.student_name || application.student_code || application.student_id}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{isThai ? 'รหัสคำขอ' : 'Request reference'}: {application.application_id.slice(0, 8)}</p></td><td className="px-4 py-3"><p className="font-medium text-foreground">{application.company_name || '—'}</p><p className="mt-1 text-xs text-muted-foreground">{application.position_name || '—'}</p></td><td className="px-4 py-3"><DashboardBadge tone={application.status === 'waiting_result' ? 'warning' : 'neutral'} label={formatApplicationStatus(application.status, language)} /></td><td className="px-4 py-3 text-right"><div className="flex flex-wrap justify-end gap-2">{applicationActions(application)}</div></td></tr>)}</tbody>
              </DataTable>
            </div>
            <div className="grid gap-3 md:hidden">{applications.map((application) => <article key={application.application_id} className="rounded-lg border border-border bg-card p-4"><div className="flex justify-between gap-3"><div><p className="font-semibold text-foreground">{application.student_name || application.student_code || application.student_id}</p><p className="mt-1 text-xs text-muted-foreground">{application.company_name} · {application.position_name}</p></div><DashboardBadge tone="neutral" label={formatApplicationStatus(application.status, language)} /></div><div className="mt-4 flex flex-wrap justify-end gap-2">{applicationActions(application)}</div></article>)}</div>
          </StaffPanel>
        )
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
          <div className="hidden md:block"><DataTable caption={isThai ? 'การมอบหมายอาจารย์' : 'Advisor assignments'}><thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">{isThai ? 'อาจารย์' : 'Advisor'}</th><th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead><tbody className="divide-y divide-border">{assignments.map((assignment) => <tr key={assignment.assignment_id}><td className="px-4 py-3 font-semibold text-foreground">{assignment.student_name}</td><td className="px-4 py-3 text-foreground">{assignment.advisor_name}</td><td className="px-4 py-3"><p className="font-medium text-foreground">{assignment.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.position_name}</p></td><td className="px-4 py-3 text-right"><DashboardBadge tone="neutral" label={formatInternshipStatus(assignment.internship_status, language)} /></td></tr>)}</tbody></DataTable></div>
          <div className="grid gap-3 md:hidden">{assignments.map((assignment) => <article key={assignment.assignment_id} className="rounded-lg border border-border bg-card p-4"><div className="flex justify-between gap-3"><p className="font-semibold text-foreground">{assignment.student_name}</p><DashboardBadge tone="neutral" label={formatInternshipStatus(assignment.internship_status, language)} /></div><p className="mt-2 text-sm text-foreground">{assignment.advisor_name}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.company_name} · {assignment.position_name}</p></article>)}</div>
        </StaffPanel>
      )}

      <DashboardDialog
        open={Boolean(scheduleTarget)}
        onOpenChange={(open) => { if (!open) setScheduleTarget(null) }}
        title={isThai ? 'กำหนดนัดสัมภาษณ์' : 'Schedule interview'}
        description={scheduleTarget ? `${scheduleTarget.student_name || scheduleTarget.student_code}` : ''}
        closeLabel={isThai ? 'ปิด' : 'Close'}
        footer={<><DashboardButton type="button" variant="outline" size="md" onClick={() => setScheduleTarget(null)}>{isThai ? 'ยกเลิก' : 'Cancel'}</DashboardButton><DashboardButton type="button" size="md" disabled={!interviewAt || busyKey !== null} onClick={() => void submitSchedule()}>{isThai ? 'บันทึกนัด' : 'Save schedule'}</DashboardButton></>}
      >
        <div className="space-y-4">
          <DashboardInput label={isThai ? 'วันและเวลา' : 'Date and time'} type="datetime-local" value={interviewAt} onChange={(event) => setInterviewAt(event.target.value)} size="lg" />
          <DashboardSelect label={isThai ? 'ช่องทาง' : 'Channel'} value={interviewChannel} onChange={(event) => setInterviewChannel(event.target.value as 'online' | 'onsite' | 'phone')} size="lg">
            <option value="online">{isThai ? 'ออนไลน์' : 'Online'}</option><option value="onsite">{isThai ? 'ที่สถานที่' : 'On-site'}</option><option value="phone">{isThai ? 'โทรศัพท์' : 'Phone'}</option>
          </DashboardSelect>
        </div>
      </DashboardDialog>

      <DashboardDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => { if (!open) setRejectTarget(null) }}
        title={isThai ? 'ยืนยันการปฏิเสธใบสมัคร' : 'Confirm application rejection'}
        description={rejectTarget ? (isThai ? `ใบสมัครของ ${rejectTarget.student_name || rejectTarget.student_code} จะถูกปฏิเสธและสถานะจะเปลี่ยนทันที` : `${rejectTarget.student_name || rejectTarget.student_code} will be rejected and their application status will change immediately.`) : ''}
        closeLabel={isThai ? 'ปิด' : 'Close'}
        footer={<><DashboardButton type="button" variant="outline" size="md" onClick={() => setRejectTarget(null)}>{isThai ? 'ยกเลิก' : 'Cancel'}</DashboardButton><DashboardButton type="button" variant="destructive" size="md" disabled={busyKey !== null} onClick={() => void submitRejection()}>{isThai ? 'ปฏิเสธ' : 'Reject'}</DashboardButton></>}
      >
        <DashboardTextarea label={isThai ? 'เหตุผล' : 'Rejection reason'} value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} rows={4} />
      </DashboardDialog>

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
