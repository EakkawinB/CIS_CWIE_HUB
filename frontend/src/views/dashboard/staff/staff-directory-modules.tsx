'use client'

import { useMemo, useState } from 'react'
import {
  Building2,
  Filter,
  GraduationCap,
  MapPin,
  Search,
  Users,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  StaffEndpointError,
  StaffEmptyModule,
  StaffModuleHeader,
  StaffPanel,
  StaffPanelTitle,
} from './staff-module-primitives'
import type { StaffWorkspaceData } from './staff-types'

export function StaffStudentsModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const students = data.eligibleStudents ?? []

  return (
    <div id="staff-students-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'นักศึกษา CWIE' : 'CWIE Students'}
        description={
          isThai
            ? 'แสดงนักศึกษาที่มีสถานะฝึกงานและพร้อมรับการมอบหมายที่ปรึกษา'
            : 'Shows students with placement records who are eligible for advisor assignment.'
        }
      />

      {data.errors.eligibleStudents ? (
        <StaffEndpointError
          endpoint="/staffs/advisor-assignments/eligible-students"
          message={data.errors.eligibleStudents}
        />
      ) : students.length === 0 ? (
        <StaffEmptyModule
          title={isThai ? 'ยังไม่มีนักศึกษาที่พร้อมมอบหมายที่ปรึกษา' : 'No students eligible for advisor assignment'}
          description={
            isThai
              ? 'รายชื่อจะปรากฏเมื่อ backend คืนข้อมูลนักศึกษาที่มีฝึกงานจริง'
              : 'The roster will appear when the backend returns live placement records.'
          }
        />
      ) : (
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'รายชื่อพร้อมรับการมอบหมาย' : 'Eligible advisor-assignment students'}
            description={
              isThai
                ? 'ข้อมูลจาก /staffs/advisor-assignments/eligible-students'
                : 'Data from /staffs/advisor-assignments/eligible-students.'
            }
            action={
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {students.length} {isThai ? 'คน' : 'students'}
              </span>
            }
          />
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                  <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th>
                  <th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th>
                  <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {students.map((student) => (
                  <tr key={student.student_id} className="transition hover:bg-muted/25">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{student.student_name}</p>
                      <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                        {student.student_code || student.student_id}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{student.company_name}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {student.position_name}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {student.start_date || '—'} — {student.end_date || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-bold text-muted-foreground">
                        {student.internship_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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

  const companies = data.companies ?? []
  const positions = data.positions ?? []
  const filteredCompanies = useMemo(() => {
    const query = search.trim().toLowerCase()
    return companies.filter(
      (company) =>
        !query ||
        company.company_name.toLowerCase().includes(query) ||
        company.industry?.toLowerCase().includes(query) ||
        company.province?.toLowerCase().includes(query)
    )
  }, [companies, search])
  const filteredPositions = useMemo(() => {
    const query = search.trim().toLowerCase()
    return positions.filter(
      (position) =>
        (status === 'all' || position.status === status) &&
        (!query || position.position_name.toLowerCase().includes(query))
    )
  }, [positions, search, status])

  return (
    <div id="staff-companies-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'บริษัทและตำแหน่งฝึกงาน' : 'Companies & Internship Positions'}
        description={
          isThai
            ? 'ดูบริษัทและตำแหน่งจาก API จริง โดยโมดูลนี้เป็นแบบอ่านอย่างเดียว'
            : 'Read-only company and position directory from live APIs.'
        }
      />

      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={isThai ? 'ค้นหาบริษัท ตำแหน่ง จังหวัด' : 'Search company, position, province'}
            className="h-10 w-full rounded-xl border border-border bg-muted/40 pl-9 pr-3 text-sm outline-none focus:border-primary/40"
          />
        </div>
        <div className="flex items-center gap-2">
          <Filter className="size-4 text-muted-foreground" />
          {(['all', 'open', 'closed'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setStatus(item)}
              className={`rounded-lg px-3 py-2 text-xs font-bold capitalize transition ${
                status === item
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-muted/40 text-muted-foreground'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'บริษัทคู่ความร่วมมือ' : 'Partner companies'}
            description={isThai ? 'จาก GET /companies' : 'From GET /companies'}
            action={
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {filteredCompanies.length}
              </span>
            }
          />
          <div className="space-y-3">
            {filteredCompanies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isThai ? 'ไม่พบบริษัท' : 'No matching companies.'}
              </p>
            ) : (
              filteredCompanies.map((company) => (
                <div
                  key={company.company_id}
                  className="rounded-xl border border-border bg-muted/30 p-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{company.company_name}</p>
                      <p className="mt-1 text-xs uppercase tracking-[0.08em] text-primary">
                        {company.industry || (isThai ? 'ไม่ระบุอุตสาหกรรม' : 'Industry not specified')}
                      </p>
                    </div>
                    <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-muted-foreground ring-1 ring-border">
                      {company.is_active ? (isThai ? 'ใช้งาน' : 'Active') : (isThai ? 'ปิด' : 'Inactive')}
                    </span>
                  </div>
                  {company.province ? (
                    <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" />
                      {company.province}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </StaffPanel>

        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'ตำแหน่งฝึกงาน' : 'Internship positions'}
            description={isThai ? 'จาก GET /positions' : 'From GET /positions'}
            action={
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {filteredPositions.length}
              </span>
            }
          />
          <div className="space-y-3">
            {filteredPositions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isThai ? 'ไม่พบตำแหน่ง' : 'No matching positions.'}
              </p>
            ) : (
              filteredPositions.map((position) => (
                <div
                  key={position.position_id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/30 p-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{position.position_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {companies.find((company) => company.company_id === position.company_id)?.company_name ||
                        position.company_id}
                    </p>
                  </div>
                  <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-bold text-muted-foreground ring-1 ring-border">
                    {position.status}
                  </span>
                </div>
              ))
            )}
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
      <StaffModuleHeader
        title={isThai ? 'พี่เลี้ยงสถานประกอบการ' : 'Enterprise Mentors'}
        description={
          isThai
            ? 'โครงสร้างรายชื่อพี่เลี้ยง บริษัท และนักศึกษาที่อยู่ในความดูแล'
            : 'Reference directory for mentors, companies, and supervised students.'
        }
      />
      <StaffEmptyModule
        title={isThai ? 'ยังไม่มี endpoint รายชื่อพี่เลี้ยง' : 'No mentor directory endpoint'}
        description={
          isThai
            ? 'GET /mentors อนุญาตเฉพาะบัญชีบทบาท mentor จึงยังไม่สามารถใช้เป็นรายชื่อสำหรับเจ้าหน้าที่ได้'
            : 'GET /mentors is restricted to mentor accounts and cannot currently provide a staff-wide mentor roster.'
        }
      />
    </div>
  )
}

export function StaffAdvisorsModule({ data }: { data: StaffWorkspaceData }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const activeAdvisors = data.activeAdvisors ?? []
  const assignments = data.assignments ?? []

  return (
    <div id="staff-advisors-module" className="space-y-6">
      <StaffModuleHeader
        title={isThai ? 'อาจารย์ที่ปรึกษา' : 'Advisors & Assignments'}
        description={
          isThai
            ? 'ดูอาจารย์ที่ใช้งานและการมอบหมายจาก API จริง โดยไม่สร้างหรือแก้ไขข้อมูลในโมดูลนี้'
            : 'Read-only active advisors and assignments from live APIs.'
        }
      />

      {data.errors.activeAdvisors ? (
        <StaffEndpointError
          endpoint="/staffs/advisor-assignments/active-advisors"
          message={data.errors.activeAdvisors}
        />
      ) : (
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'อาจารย์ที่ปรึกษาที่ใช้งาน' : 'Active advisors'}
            description={
              isThai
                ? 'จาก /staffs/advisor-assignments/active-advisors'
                : 'From /staffs/advisor-assignments/active-advisors.'
            }
            action={
              <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {activeAdvisors.length}
              </span>
            }
          />
          <div className="grid gap-3 md:grid-cols-2">
            {activeAdvisors.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {isThai ? 'ไม่พบอาจารย์ที่ปรึกษา' : 'No active advisors found.'}
              </p>
            ) : (
              activeAdvisors.map((advisor) => (
                <div
                  key={advisor.advisor_id}
                  className="rounded-xl border border-border bg-muted/30 p-4"
                >
                  <p className="font-semibold text-foreground">{advisor.advisor_name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {advisor.department || (isThai ? 'ไม่ระบุภาควิชา' : 'Department not specified')}
                  </p>
                </div>
              ))
            )}
          </div>
        </StaffPanel>
      )}

      {data.errors.assignments ? (
        <StaffEndpointError
          endpoint="/staffs/advisor-assignments"
          message={data.errors.assignments}
        />
      ) : (
        <StaffPanel>
          <StaffPanelTitle
            title={isThai ? 'การมอบหมายนักศึกษา' : 'Advisor assignments'}
            description={
              isThai
                ? 'ข้อมูลแบบอ่านอย่างเดียวจาก /staffs/advisor-assignments'
                : 'Read-only data from /staffs/advisor-assignments.'
            }
          />
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[680px] text-left text-xs">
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
                  <tr key={assignment.assignment_id} className="hover:bg-muted/25">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{assignment.student_name}</p>
                      <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                        {assignment.student_code || assignment.student_id}
                      </p>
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
    </div>
  )
}
