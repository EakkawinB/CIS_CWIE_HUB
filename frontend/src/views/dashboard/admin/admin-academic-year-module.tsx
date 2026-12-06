'use client'

import {
  Calendar,
  GraduationCap,
  Lock,
  Plus,
  Unlock,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'

import {
  AdminEmptyModule,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
  AdminUnavailableButton,
} from './admin-module-primitives'

export function AdminAcademicYearModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="admin-academic-year-module" className="space-y-6">
      <AdminModuleHeader
        title={
          isThai
            ? 'ปีการศึกษาและวงจรชีวิตหลักสูตร'
            : 'Academic Cohort & Co-op Lifecycle'
        }
        description={
          isThai
            ? 'โครงสร้างการควบคุมปีการศึกษา ระยะการส่งข้อมูล และหลักสูตรตามต้นแบบ'
            : 'Reference structure for academic-session controls, submission phases, and programs.'
        }
        action={
          <AdminUnavailableButton title={isThai ? 'ยังไม่มี endpoint ปีการศึกษา' : 'No academic-year endpoint'}>
            <Plus className="size-4" />
            {isThai ? 'เปิดรุ่นใหม่' : 'New cohort'}
          </AdminUnavailableButton>
        }
      />

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'ปีการศึกษาที่กำลังใช้งาน' : 'Active academic session'}
          description={
            isThai
              ? 'ค่าทั้งหมดต้องโหลดจากปีการศึกษาจริงในฐานข้อมูล'
              : 'All values must come from the live academic-session records.'
          }
        />
        <div className="flex flex-col gap-5 rounded-2xl border border-dashed border-primary/25 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-xl bg-card text-primary ring-1 ring-primary/15">
              <Calendar className="size-5" />
            </span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {isThai ? 'Active cohort' : 'Active cohort'}
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-foreground">
                {isThai ? 'รอข้อมูลปีการศึกษา' : 'Awaiting academic-year data'}
              </p>
            </div>
          </div>
          <span className="w-fit rounded-full bg-card px-3 py-1.5 text-xs font-bold text-primary ring-1 ring-primary/15">
            Phase 2
          </span>
        </div>
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'การล็อกและปลดล็อกระยะการส่งข้อมูล' : 'Phase lock and submission gates'}
          description={
            isThai
              ? 'โครงสร้าง 4 ระยะตามต้นแบบ โดยสถานะยังรอข้อมูลจาก backend'
              : 'The reference four-phase layout, with state awaiting backend data.'
          }
        />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((phase) => (
            <div
              key={phase}
              className="rounded-2xl border border-dashed border-border bg-muted/30 p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] text-primary ring-1 ring-primary/15">
                    {isThai ? `ขั้นตอนที่ ${phase}` : `Phase ${phase}`}
                  </span>
                  <h4 className="mt-3 text-sm font-bold text-foreground">
                    {isThai ? 'รอข้อมูลระยะการส่งงาน' : 'Awaiting phase configuration'}
                  </h4>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    {isThai
                      ? 'ยังไม่มี endpoint สำหรับชื่อ วันที่ และสถานะล็อกของระยะนี้'
                      : 'No endpoint exposes the phase name, dates, or lock state.'}
                  </p>
                </div>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-muted-foreground ring-1 ring-border">
                  {phase === 4 ? <Lock className="size-4" /> : <Unlock className="size-4" />}
                </span>
              </div>
            </div>
          ))}
        </div>
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle
          title={isThai ? 'หลักสูตรและโครงการ' : 'Programs and curriculum tracks'}
          description={
            isThai
              ? 'ตารางตามต้นแบบ รอข้อมูลจำนวนนักศึกษาและอัตราการจับคู่จริง'
              : 'Reference table awaiting live enrollment and placement counts.'
          }
          action={
            <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
              <GraduationCap className="size-4" />
              {isThai ? 'ไม่มีข้อมูล' : 'No records'}
            </span>
          }
        />
        <AdminEmptyModule
          compact
          title={isThai ? 'ยังไม่มีข้อมูลหลักสูตรสำหรับผู้ดูแล' : 'No administrator curriculum records'}
          description={
            isThai
              ? 'จำนวนผู้ลงทะเบียน โควตา และอัตราการจับคู่จะแสดงเมื่อมี endpoint จริง'
              : 'Enrollment, quota, and placement rates will appear when a live endpoint is available.'
          }
        />
      </AdminPanel>
    </div>
  )
}
