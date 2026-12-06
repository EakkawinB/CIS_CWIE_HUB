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

import { useLanguage } from '@/lib/language-context'
import {
  acceptApplication,
  approveRegistrationRequest,
  getApiErrorDetail,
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

type UserManagementSubTab = 'applications' | 'registrations' | 'assignments'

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
      await onRefresh()
      return true
    } catch (error) {
      setActionError(
        getApiErrorDetail(error) ||
          (isThai
            ? 'การดำเนินการไม่สำเร็จ กรุณาตรวจสอบข้อมูลและลองใหม่'
            : 'The action could not be completed. Review the data and try again.')
      )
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
    const ok = await runAction(
      `registration-reject:${registrationRejectTarget.request_id}`,
      () =>
        rejectRegistrationRequest(
          registrationRejectTarget.request_id,
          registrationNote.trim()
        )
    )
    if (ok) {
      setRegistrationRejectTarget(null)
      setRegistrationNote('')
    }
  }

  const applications = data.applications?.items ?? []
  const registrations = data.registrations ?? []
  const assignments = data.assignments ?? []

  return (
    <div id="staff-user-management-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'การจัดการผู้ใช้และคำขอ' : 'User & Request Management'}
        description={
          isThai
            ? 'เชื่อมคิวใบสมัครและคำขอสมัครใช้งานจาก API จริง โดย write action ใช้ contract ที่มีอยู่และไม่ทดสอบ mutate ข้อมูลผู้ใช้'
            : 'Live application and registration request queues. Write actions use real contracts but were not exercised against user data.'
        }
        action={
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-bold text-foreground transition hover:bg-muted"
          >
            <RefreshCw className="size-4" />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      <div className="flex flex-wrap gap-2 rounded-2xl border border-border bg-card p-4">
        {[
          {
            id: 'applications' as UserManagementSubTab,
            label: isThai ? 'ใบสมัคร' : 'Applications',
            icon: ClipboardCheck,
            count: data.applications?.total,
          },
          {
            id: 'registrations' as UserManagementSubTab,
            label: isThai ? 'คำขอสมัครใช้งาน' : 'Registration requests',
            icon: UserPlus,
            count: registrations.length,
          },
          {
            id: 'assignments' as UserManagementSubTab,
            label: isThai ? 'การมอบหมายที่ปรึกษา' : 'Advisor assignments',
            icon: UserCheck,
            count: assignments.length,
          },
        ].map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                subTab === tab.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="size-4" />
              {tab.label}
              {typeof tab.count === 'number' ? (
                <span className="rounded-full bg-black/10 px-1.5 py-0.5 text-[10px]">
                  {tab.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {actionError ? (
        <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {actionError}
        </div>
      ) : null}

      {subTab === 'applications' ? (
        data.errors.applications ? (
          <StaffEndpointError
            endpoint="/staffs/applications"
            message={data.errors.applications}
            onRetry={() => void onRefresh()}
          />
        ) : (
          <StaffPanel>
            <StaffPanelTitle
              title={isThai ? 'คิวใบสมัครและการจับคู่' : 'Application & matching queue'}
              description={
                isThai
                  ? 'ใช้ GET /staffs/applications; action ตามสถานะและ endpoint ที่มีจริง'
                  : 'Uses GET /staffs/applications; actions follow the live status-specific contracts.'
              }
              action={
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  {data.applications?.total ?? 0}
                </span>
              }
            />
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[980px] text-left text-xs">
                <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                    <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th>
                    <th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th>
                    <th className="px-4 py-3 text-right">{isThai ? 'การดำเนินการ' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {applications.map((application) => (
                    <tr key={application.application_id} className="hover:bg-muted/25">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-foreground">
                          {application.student_name || application.student_code || application.student_id}
                        </p>
                        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                          {application.application_id}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-foreground">
                          {application.company_name || '—'}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {application.position_name || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                          {application.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap justify-end gap-2">
                          {application.status === 'applied' ? (
                            <button
                              type="button"
                              onClick={() => setScheduleTarget(application)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[11px] font-bold text-primary-foreground"
                            >
                              <CalendarClock className="size-3.5" />
                              {isThai ? 'นัดสัมภาษณ์' : 'Schedule'}
                            </button>
                          ) : null}
                          {application.status === 'interview_scheduled' ? (
                            <>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runAction(`attendance:${application.application_id}`, () =>
                                    recordApplicationAttendance(application.application_id, true)
                                  )
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-600/20 bg-emerald-500/10 px-3 text-[11px] font-bold text-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="size-3.5" />
                                {isThai ? 'เข้าร่วม' : 'Attended'}
                              </button>
                              <button
                                type="button"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void runAction(`waiting:${application.application_id}`, () =>
                                    moveApplicationToWaitingResult(application.application_id)
                                  )
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-3 text-[11px] font-bold text-foreground disabled:opacity-50"
                              >
                                <Clock3 />
                                {isThai ? 'รอผล' : 'Waiting result'}
                              </button>
                            </>
                          ) : null}
                          {application.status === 'waiting_result' ? (
                            <button
                              type="button"
                              disabled={busyKey !== null}
                              onClick={() =>
                                void runAction(`accept:${application.application_id}`, () =>
                                  acceptApplication(application.application_id)
                                )
                              }
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white disabled:opacity-50"
                            >
                              <CheckCircle2 className="size-3.5" />
                              {isThai ? 'รับเข้าฝึกงาน' : 'Accept'}
                            </button>
                          ) : null}
                          {['applied', 'interview_scheduled', 'waiting_result'].includes(
                            application.status
                          ) ? (
                            <button
                              type="button"
                              onClick={() => setRejectTarget(application)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/20 bg-destructive/5 px-3 text-[11px] font-bold text-destructive"
                            >
                              <XCircle className="size-3.5" />
                              {isThai ? 'ปฏิเสธ' : 'Reject'}
                            </button>
                          ) : null}
                          {busyKey?.includes(application.application_id) ? (
                            <Loader2 className="size-4 animate-spin text-primary" />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </StaffPanel>
        )
      ) : subTab === 'registrations' ? (
        data.errors.registrations ? (
          <StaffEndpointError
            endpoint="/staffs/registrations"
            message={data.errors.registrations}
            onRetry={() => void onRefresh()}
          />
        ) : (
          <StaffPanel>
            <StaffPanelTitle
              title={isThai ? 'คำขอสมัครใช้งาน' : 'Registration requests'}
              description={
                isThai
                  ? 'ใช้ GET /staffs/registrations?status=pending และ approve/reject ตาม contract จริง'
                  : 'Uses GET /staffs/registrations?status=pending and the real approve/reject contracts.'
              }
              action={
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  {registrations.length}
                </span>
              }
            />
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                    <th className="px-4 py-3">GPAX</th>
                    <th className="px-4 py-3">{isThai ? 'วันที่ส่ง' : 'Submitted'}</th>
                    <th className="px-4 py-3 text-right">{isThai ? 'การดำเนินการ' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {registrations.map((registration) => (
                    <tr key={registration.request_id} className="hover:bg-muted/25">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-foreground">{registration.full_name}</p>
                        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                          {registration.student_code} · {registration.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-foreground">
                        {registration.declared_gpax ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {registration.created_at
                          ? new Date(registration.created_at).toLocaleDateString(
                              isThai ? 'th-TH' : 'en-GB'
                            )
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={busyKey !== null}
                            onClick={() =>
                              void runAction(
                                `registration-approve:${registration.request_id}`,
                                () => approveRegistrationRequest(registration.request_id)
                              )
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="size-3.5" />
                            {isThai ? 'อนุมัติ' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRegistrationRejectTarget(registration)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/20 bg-destructive/5 px-3 text-[11px] font-bold text-destructive"
                          >
                            <XCircle className="size-3.5" />
                            {isThai ? 'ปฏิเสธ' : 'Reject'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </StaffPanel>
        )
      ) : data.errors.assignments ? (
        <StaffEndpointError
          endpoint="/staffs/advisor-assignments"
          message={data.errors.assignments}
          onRetry={() => void onRefresh()}
        />
      ) : (
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'การมอบหมายอาจารย์ที่ปรึกษา' : 'Advisor assignments'}
            description={
              isThai
                ? 'ดูอย่างเดียวตามขอบเขต Wave E'
                : 'Read-only in this wave as requested.'
            }
          />
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                  <th className="px-4 py-3">{isThai ? 'อาจารย์' : 'Advisor'}</th>
                  <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th>
                  <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {assignments.map((assignment) => (
                  <tr key={assignment.assignment_id}>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      {assignment.student_name}
                    </td>
                    <td className="px-4 py-3 text-foreground">{assignment.advisor_name}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{assignment.company_name}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {assignment.position_name}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                        {assignment.internship_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </StaffPanel>
      )}

      <StaffPanel>
        <StaffPanelTitle
          title={isThai ? 'สัญญา write endpoint ที่เชื่อมไว้' : 'Connected write contracts'}
          description={
            isThai
              ? 'ปุ่มจะใช้งานเมื่อคิวข้อมูลโหลดได้; ไม่ได้กดทดสอบกับฐานข้อมูลของผู้ใช้'
              : 'Actions activate when their queue loads; none were executed against the user’s database.'
          }
        />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {[
            'PATCH /staffs/applications/{id}/interview',
            'PATCH /staffs/applications/{id}/attendance',
            'PATCH /staffs/applications/{id}/waiting-result',
            'PATCH /staffs/applications/{id}/reject',
            'POST /staffs/applications/{id}/accept',
            'POST /staffs/registrations/{id}/approve',
            'POST /staffs/registrations/{id}/reject',
          ].map((endpoint) => (
            <div
              key={endpoint}
              className="rounded-xl border border-border bg-muted/30 px-3 py-2.5 font-mono text-[11px] text-foreground"
            >
              {endpoint}
            </div>
          ))}
        </div>
      </StaffPanel>

      {scheduleTarget ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-foreground">
              {isThai ? 'กำหนดนัดสัมภาษณ์' : 'Schedule interview'}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {scheduleTarget.student_name || scheduleTarget.student_code}
            </p>
            <label className="mt-5 block text-xs font-semibold text-foreground">
              {isThai ? 'วันและเวลา' : 'Date and time'}
              <input
                type="datetime-local"
                value={interviewAt}
                onChange={(event) => setInterviewAt(event.target.value)}
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/40 px-3 text-sm outline-none focus:border-primary/40"
              />
            </label>
            <label className="mt-4 block text-xs font-semibold text-foreground">
              {isThai ? 'ช่องทาง' : 'Channel'}
              <select
                value={interviewChannel}
                onChange={(event) =>
                  setInterviewChannel(event.target.value as 'online' | 'onsite' | 'phone')
                }
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/40 px-3 text-sm outline-none"
              >
                <option value="online">Online</option>
                <option value="onsite">On-site</option>
                <option value="phone">Phone</option>
              </select>
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-foreground"
              >
                {isThai ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!interviewAt || busyKey !== null}
                onClick={() => void submitSchedule()}
                className="h-9 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground disabled:opacity-50"
              >
                {isThai ? 'บันทึกนัด' : 'Save schedule'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {rejectTarget ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-foreground">
              {isThai ? 'ปฏิเสธใบสมัคร' : 'Reject application'}
            </h3>
            <label className="mt-5 block text-xs font-semibold text-foreground">
              {isThai ? 'เหตุผล' : 'Rejection reason'}
              <textarea
                value={rejectionReason}
                onChange={(event) => setRejectionReason(event.target.value)}
                rows={3}
                className="mt-2 w-full resize-none rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm outline-none"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-foreground"
              >
                {isThai ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void submitRejection()}
                className="h-9 rounded-lg bg-destructive px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                {isThai ? 'ปฏิเสธ' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {registrationRejectTarget ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-foreground">
              {isThai ? 'ปฏิเสธคำขอสมัครใช้งาน' : 'Reject registration request'}
            </h3>
            <label className="mt-5 block text-xs font-semibold text-foreground">
              {isThai ? 'หมายเหตุ' : 'Review note'}
              <textarea
                value={registrationNote}
                onChange={(event) => setRegistrationNote(event.target.value)}
                rows={3}
                className="mt-2 w-full resize-none rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm outline-none"
              />
            </label>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRegistrationRejectTarget(null)}
                className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-foreground"
              >
                {isThai ? 'ยกเลิก' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void submitRegistrationRejection()}
                className="h-9 rounded-lg bg-destructive px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                {isThai ? 'ปฏิเสธ' : 'Reject'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function Clock3() {
  return <span className="text-[11px]">◷</span>
}
