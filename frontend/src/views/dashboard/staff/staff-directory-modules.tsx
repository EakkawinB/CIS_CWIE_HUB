'use client'

import { useMemo, useState } from 'react'
import {
  Filter,
  MapPin,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  DashboardNotAvailable,
  DataTable,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import { createAdvisorAssignment, getApiErrorStatus } from '@/src/services/api'

import {
  StaffEndpointError,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import { StaffRegistrationQueue } from './staff-registration-queue'
import type { StaffWorkspaceData } from './staff-types'

const formatInternshipStatus = createEnumFormatter('internshipStatus')
const formatPositionStatus = createEnumFormatter('positionStatus')

function statusTone(status: string) {
  if (status === 'placed' || status === 'accepted') return 'success' as const
  if (status === 'closed' || status === 'rejected') return 'destructive' as const
  return 'warning' as const
}

export function StaffStudentsModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const students = data.eligibleStudents ?? []

  return (
    <div id="staff-students-module" className="space-y-6">
      <StaffRegistrationQueue />

      <StaffModuleHeader
        title={isThai ? 'นักศึกษา CWIE' : 'CWIE Students'}
        description={isThai ? 'แสดงนักศึกษาที่มีสถานะฝึกงานและพร้อมรับการมอบหมายที่ปรึกษา' : 'Shows students with placement records who are eligible for advisor assignment.'}
      />

      {data.errors.eligibleStudents ? (
        <StaffEndpointError message={data.errors.eligibleStudents} />
      ) : students.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/50 p-5 text-sm text-muted-foreground">
          {isThai ? 'ยังไม่มีนักศึกษาที่พร้อมรับการมอบหมายที่ปรึกษา' : 'No students are currently eligible for advisor assignment.'}
        </div>
      ) : (
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'รายชื่อพร้อมรับการมอบหมาย' : 'Eligible advisor-assignment students'}
            description={isThai ? 'รายชื่อนักศึกษาที่พร้อมรับการมอบหมาย' : 'Students eligible for advisor assignment.'}
            action={<DashboardBadge tone="neutral" label={`${students.length} ${isThai ? 'คน' : 'students'}`} />}
          />
          <div className="hidden md:block">
            <DataTable caption={isThai ? 'รายชื่อนักศึกษา' : 'Student roster'}>
              <thead className="bg-muted/40 text-xs font-bold text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                  <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th>
                  <th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th>
                  <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((student) => (
                  <tr key={student.student_id} className="hover:bg-muted/25">
                    <td className="px-4 py-3"><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{student.student_code || student.student_id}</p></td>
                    <td className="px-4 py-3"><p className="font-medium text-foreground">{student.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{student.position_name}</p></td>
                    <td className="px-4 py-3 text-muted-foreground">{student.start_date || '—'} — {student.end_date || '—'}</td>
                    <td className="px-4 py-3 text-right"><DashboardBadge tone={statusTone(student.internship_status)} label={formatInternshipStatus(student.internship_status, language)} /></td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </div>
          <div className="grid gap-3 md:hidden">
            {students.map((student) => (
              <article key={student.student_id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="font-semibold text-foreground">{student.student_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{student.student_code || student.student_id}</p></div>
                  <DashboardBadge tone={statusTone(student.internship_status)} label={formatInternshipStatus(student.internship_status, language)} />
                </div>
                <p className="mt-3 text-sm text-foreground">{student.company_name} · {student.position_name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{student.start_date || '—'} — {student.end_date || '—'}</p>
              </article>
            ))}
          </div>
        </StaffPanel>
      )}
    </div>
  )
}

export function StaffCompaniesModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<'all' | 'open' | 'closed'>('all')
  const companies = useMemo(() => data.companies ?? [], [data.companies])
  const positions = useMemo(() => data.positions ?? [], [data.positions])
  const filteredCompanies = useMemo(() => {
    const query = search.trim().toLowerCase()
    return companies.filter((company) => !query || company.company_name.toLowerCase().includes(query) || company.industry?.toLowerCase().includes(query) || company.province?.toLowerCase().includes(query))
  }, [companies, search])
  const filteredPositions = useMemo(() => {
    const query = search.trim().toLowerCase()
    return positions.filter((position) => (status === 'all' || position.status === status) && (!query || position.position_name.toLowerCase().includes(query)))
  }, [positions, search, status])

  return (
    <div id="staff-companies-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'บริษัทและตำแหน่งฝึกงาน' : 'Companies & Internship Positions'} description={isThai ? 'ดูบริษัทและตำแหน่งฝึกงานแบบอ่านอย่างเดียว' : 'Read-only company and position directory.'} />
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 md:flex-row md:items-end">
        <DashboardInput label={isThai ? 'ค้นหา' : 'Search'} value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isThai ? 'ค้นหาบริษัท ตำแหน่ง จังหวัด' : 'Search company, position, province'} size="lg" className="flex-1" />
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="size-4 text-muted-foreground" />
          {(['all', 'open', 'closed'] as const).map((item) => (
            <DashboardButton key={item} type="button" variant={status === item ? 'primary' : 'outline'} size="md" onClick={() => setStatus(item)}>
              {formatPositionStatus(item, language)}
            </DashboardButton>
          ))}
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies'} description={isThai ? 'รายชื่อบริษัทคู่ความร่วมมือ' : 'Partner company directory'} action={<DashboardBadge tone="neutral" label={String(filteredCompanies.length)} />} />
          <div className="space-y-3">
            {filteredCompanies.map((company) => (
              <div key={company.company_id} className="rounded-lg bg-muted/50 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0"><p className="font-semibold text-foreground">{company.company_name}</p><p className="mt-1 text-xs text-primary">{company.industry || (isThai ? 'ไม่ระบุอุตสาหกรรม' : 'Industry not specified')}</p></div>
                  <DashboardBadge tone={company.is_active ? 'success' : 'neutral'} label={company.is_active ? (isThai ? 'ใช้งาน' : 'Active') : (isThai ? 'ปิด' : 'Inactive')} />
                </div>
                {company.province ? <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground"><MapPin className="size-3.5" />{company.province}</p> : null}
              </div>
            ))}
          </div>
        </StaffPanel>
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'ตำแหน่งฝึกงาน' : 'Internship positions'} description={isThai ? 'ตำแหน่งฝึกงานที่เปิดใช้งาน' : 'Available internship positions'} action={<DashboardBadge tone="neutral" label={String(filteredPositions.length)} />} />
          <div className="space-y-3">
            {filteredPositions.map((position) => (
              <div key={position.position_id} className="flex items-start justify-between gap-4 rounded-lg bg-muted/50 p-4">
                <div className="min-w-0"><p className="font-semibold text-foreground">{position.position_name}</p><p className="mt-1 text-xs text-muted-foreground">{companies.find((company) => company.company_id === position.company_id)?.company_name || position.company_id}</p></div>
                <DashboardBadge tone={position.status === 'open' ? 'success' : 'neutral'} label={formatPositionStatus(position.status, language)} />
              </div>
            ))}
          </div>
        </StaffPanel>
      </div>
    </div>
  )
}

export function StaffMentorsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <div id="staff-mentors-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'พี่เลี้ยงสถานประกอบการ' : 'Enterprise Mentors'} description={isThai ? 'รายชื่อพี่เลี้ยงจะแสดงเมื่อมีข้อมูลให้ตรวจสอบ' : 'The mentor roster will appear when available.'} />
      <DashboardNotAvailable
        title={isThai ? 'ยังไม่มีรายชื่อพี่เลี้ยง' : 'No mentor roster'}
        description={isThai ? 'ขณะนี้ยังไม่มีรายชื่อพี่เลี้ยงสำหรับเจ้าหน้าที่ทั้งหมด' : 'A staff-wide mentor roster is not available yet.'}
      />
    </div>
  )
}

export function StaffAdvisorsModule({
  data,
  onRefresh,
}: {
  data: StaffWorkspaceData
  onRefresh?: () => Promise<void> | void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const activeAdvisors = data.activeAdvisors ?? []
  const assignments = data.assignments ?? []
  const pendingStudents = data.eligibleStudents ?? []
  const [selected, setSelected] = useState<Record<number, string>>({})
  const [submitting, setSubmitting] = useState<number | null>(null)
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const assign = async (studentId: number) => {
    const advisorId = selected[studentId]
    if (!advisorId) {
      setNotice({ tone: 'error', text: isThai ? 'กรุณาเลือกอาจารย์ที่ปรึกษา' : 'Please choose an advisor.' })
      return
    }
    setSubmitting(studentId)
    setNotice(null)
    try {
      await createAdvisorAssignment(studentId, advisorId)
      setSelected((current) => {
        const next = { ...current }
        delete next[studentId]
        return next
      })
      dashboardToast(isThai ? 'มอบหมายอาจารย์ที่ปรึกษาสำเร็จ' : 'Advisor assigned successfully.')
    } catch (error) {
      const conflict = getApiErrorStatus(error) === 409
      setNotice({
        tone: 'error',
        text: conflict
          ? (isThai ? 'นักศึกษาอาจได้รับการมอบหมายแล้ว รายการถูกรีเฟรช' : 'The student may already be assigned. The list was refreshed.')
          : (isThai ? 'ไม่สามารถมอบหมายอาจารย์ได้' : 'Unable to assign the advisor.'),
      })
    } finally {
      setSubmitting(null)
      await onRefresh?.()
    }
  }

  return (
    <div id="staff-advisors-module" className="space-y-6">
      <StaffModuleHeader title={isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisors & Assignments'} description={isThai ? 'ดูอาจารย์ที่ใช้งานอยู่ และมอบหมายที่ปรึกษาให้นักศึกษา' : 'Active advisors, and assigning them to students.'} />
      {notice ? (
        <div role={notice.tone === 'error' ? 'alert' : 'status'} className={notice.tone === 'error' ? 'rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive' : 'rounded-lg border border-success/20 bg-success/10 px-4 py-3 text-sm text-success'}>{notice.text}</div>
      ) : null}
      {data.errors.eligibleStudents ? <StaffEndpointError message={data.errors.eligibleStudents} /> : (
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'นักศึกษารอมอบหมายอาจารย์' : 'Students awaiting an advisor'} description={isThai ? 'เลือกอาจารย์แล้วกดมอบหมาย (มอบหมายได้คนละ 1 อาจารย์)' : 'Pick an advisor and assign (one advisor per student).'} action={<DashboardBadge tone="neutral" label={`${pendingStudents.length} ${isThai ? 'คน' : 'students'}`} />} />
          {pendingStudents.length === 0 ? (
            <p className="text-sm text-muted-foreground">{isThai ? 'ไม่มีนักศึกษาที่รอมอบหมาย' : 'No students are waiting for an advisor.'}</p>
          ) : (
            <div className="space-y-3">
              {pendingStudents.map((student) => (
                <div key={student.student_id} className="flex flex-col gap-3 rounded-lg bg-muted/50 p-4 md:flex-row md:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">{student.student_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground"><span className="font-mono">{student.student_code || student.student_id}</span> · {student.company_name} · {student.position_name}</p>
                  </div>
                  <select
                    aria-label={isThai ? `เลือกอาจารย์สำหรับ ${student.student_name}` : `Advisor for ${student.student_name}`}
                    value={selected[student.student_id] ?? ''}
                    onChange={(event) => setSelected((current) => ({ ...current, [student.student_id]: event.target.value }))}
                    disabled={submitting === student.student_id || activeAdvisors.length === 0}
                    className="h-10 rounded-lg border border-input bg-card px-3 text-sm text-foreground pointer-coarse:min-h-11 md:w-64"
                  >
                    <option value="">{isThai ? 'เลือกอาจารย์' : 'Select advisor'}</option>
                    {activeAdvisors.map((advisor) => <option key={advisor.advisor_id} value={advisor.advisor_id}>{advisor.advisor_name}</option>)}
                  </select>
                  <DashboardButton type="button" size="md" disabled={submitting !== null || !selected[student.student_id]} onClick={() => void assign(student.student_id)}>
                    {submitting === student.student_id ? (isThai ? 'กำลังบันทึก...' : 'Saving...') : (isThai ? 'มอบหมาย' : 'Assign')}
                  </DashboardButton>
                </div>
              ))}
            </div>
          )}
        </StaffPanel>
      )}
      {data.errors.activeAdvisors ? <StaffEndpointError message={data.errors.activeAdvisors} /> : (
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งาน' : 'Active advisors'} description={isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งานอยู่' : 'Advisors currently available.'} action={<DashboardBadge tone="neutral" label={String(activeAdvisors.length)} />} />
          <div className="grid gap-3 md:grid-cols-2">
            {activeAdvisors.map((advisor) => <div key={advisor.advisor_id} className="rounded-lg bg-muted/50 p-4"><p className="font-semibold text-foreground">{advisor.advisor_name}</p><p className="mt-1 text-xs text-muted-foreground">{advisor.department || (isThai ? 'ไม่ระบุภาควิชา' : 'Department not specified')}</p></div>)}
          </div>
        </StaffPanel>
      )}
      {data.errors.assignments ? <StaffEndpointError message={data.errors.assignments} /> : (
        <StaffPanel>
          <StaffPanelTitle title={isThai ? 'การมอบหมายนักศึกษา' : 'Advisor assignments'} description={isThai ? 'รายการที่มอบหมายแล้ว' : 'Current advisor assignments.'} />
          <div className="hidden md:block">
            <DataTable caption={isThai ? 'การมอบหมายอาจารย์' : 'Advisor assignments'}>
              <thead className="bg-muted/40 text-xs font-bold text-muted-foreground"><tr><th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th><th className="px-4 py-3">{isThai ? 'อาจารย์' : 'Advisor'}</th><th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th><th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th></tr></thead>
              <tbody className="divide-y divide-border">{assignments.map((assignment) => <tr key={assignment.assignment_id} className="hover:bg-muted/25"><td className="px-4 py-3"><p className="font-semibold text-foreground">{assignment.student_name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{assignment.student_code || assignment.student_id}</p></td><td className="px-4 py-3 text-foreground">{assignment.advisor_name}</td><td className="px-4 py-3"><p className="font-medium text-foreground">{assignment.company_name}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.position_name}</p></td><td className="px-4 py-3 text-right"><DashboardBadge tone={statusTone(assignment.internship_status)} label={formatInternshipStatus(assignment.internship_status, language)} /></td></tr>)}</tbody>
            </DataTable>
          </div>
          <div className="grid gap-3 md:hidden">{assignments.map((assignment) => <article key={assignment.assignment_id} className="rounded-lg border border-border bg-card p-4"><div className="flex justify-between gap-3"><p className="font-semibold text-foreground">{assignment.student_name}</p><DashboardBadge tone={statusTone(assignment.internship_status)} label={formatInternshipStatus(assignment.internship_status, language)} /></div><p className="mt-2 text-sm text-foreground">{assignment.advisor_name}</p><p className="mt-1 text-xs text-muted-foreground">{assignment.company_name} · {assignment.position_name}</p></article>)}</div>
        </StaffPanel>
      )}
    </div>
  )
}
