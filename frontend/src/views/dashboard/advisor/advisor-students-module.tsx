'use client'

import { useState } from 'react'
import {
  Building2,
  CalendarDays,
  GraduationCap,
  Mail,
  MapPin,
  UserRound,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { AdvisorStudentDto } from '@/src/services/api'

import {
  AdvisorEmptyModule,
  AdvisorModuleHeader,
  AdvisorPanel,
  AdvisorPanelTitle,
} from './advisor-module-primitives'

export function AdvisorStudentsModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [selectedId, setSelectedId] = useState<number | null>(
    students[0]?.student_id ?? null
  )
  const selected =
    students.find((student) => student.student_id === selectedId) ?? students[0]

  return (
    <div id="advisor-students-module" className="space-y-6">
      <AdvisorModuleHeader
        title={
          isThai ? 'นักศึกษาในความดูแล' : 'Assigned Students Roster'
        }
        description={
          isThai
            ? 'รายชื่อ บริษัท ตำแหน่ง และช่วงฝึกงานจาก /advisors/me/students'
            : 'Names, companies, positions, and internship periods from /advisors/me/students.'
        }
      />

      {students.length === 0 ? (
        <AdvisorEmptyModule
          title={isThai ? 'ยังไม่มีนักศึกษาในความดูแล' : 'No students in the current assignment'}
          description={
            isThai
              ? 'รายการจะปรากฏเมื่อมีการมอบหมายนักศึกษาให้อาจารย์ที่ปรึกษาคนนี้ในฐานข้อมูล'
              : 'Students will appear when they are assigned to this advisor in the database.'
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
          <AdvisorPanel>
            <AdvisorPanelTitle
              title={isThai ? 'รายชื่อนักศึกษา' : 'Student directory'}
              description={
                isThai
                  ? 'เลือกนักศึกษาเพื่อดูรายละเอียดจากข้อมูลจริง'
                  : 'Select a student to inspect the live placement details.'
              }
              action={
                <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                  {students.length} {isThai ? 'คน' : 'students'}
                </span>
              }
            />
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">{isThai ? 'นักศึกษา' : 'Student'}</th>
                    <th className="px-4 py-3">{isThai ? 'บริษัท / ตำแหน่ง' : 'Company / position'}</th>
                    <th className="px-4 py-3">{isThai ? 'ช่วงฝึกงาน' : 'Internship period'}</th>
                    <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {students.map((student) => {
                    const active = selected?.student_id === student.student_id
                    return (
                      <tr
                        key={student.student_id}
                        onClick={() => setSelectedId(student.student_id)}
                        className={`cursor-pointer transition hover:bg-muted/30 ${
                          active ? 'bg-primary/5' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-foreground">
                            {student.student_name}
                          </p>
                          <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                            {student.student_code || student.student_id}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-foreground">
                            {student.company_name}
                          </p>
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
                    )
                  })}
                </tbody>
              </table>
            </div>
          </AdvisorPanel>

          <AdvisorPanel>
            {selected ? (
              <div>
                <div className="border-b border-border pb-4">
                  <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    {isThai ? 'ข้อมูลนักศึกษาที่ดูแล' : 'Supervised student metadata'}
                  </span>
                  <h3 className="mt-2 font-display text-xl font-bold text-foreground">
                    {selected.student_name}
                  </h3>
                  <p className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <Mail className="size-3.5" />
                    {selected.email}
                  </p>
                </div>

                <dl className="mt-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <Building2 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        {isThai ? 'บริษัท' : 'Company'}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {selected.company_name}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        {isThai ? 'ตำแหน่ง' : 'Position'}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {selected.position_name}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CalendarDays className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        {isThai ? 'ช่วงฝึกงาน' : 'Internship period'}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {selected.start_date || '—'} — {selected.end_date || '—'}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                        {isThai ? 'สถานะการฝึกงาน' : 'Placement status'}
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {selected.internship_status}
                      </dd>
                    </div>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center text-center">
                <UserRound className="size-8 text-muted-foreground" />
                <p className="mt-3 text-sm text-muted-foreground">
                  {isThai ? 'เลือกนักศึกษาเพื่อดูรายละเอียด' : 'Select a student to view details.'}
                </p>
              </div>
            )}
          </AdvisorPanel>
        </div>
      )}
    </div>
  )
}
