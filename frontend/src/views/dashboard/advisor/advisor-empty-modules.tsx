'use client'

import { useState } from 'react'
import {
  Award,
  BookOpen,
  Calendar,
  Clock,
  Download,
  FileText,
  MessageSquare,
  Save,
  UploadCloud,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { AdvisorStudentDto } from '@/src/services/api'

import {
  AdvisorDisabledButton,
  AdvisorEmptyModule,
  AdvisorModuleHeader,
  AdvisorPanel,
  AdvisorPanelTitle,
} from './advisor-module-primitives'

export function AdvisorDocumentsModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [selectedId, setSelectedId] = useState<number | null>(
    students[0]?.student_id ?? null
  )
  const selected = students.find((student) => student.student_id === selectedId)

  return (
    <div id="advisor-documents-module" className="space-y-6">
      <AdvisorModuleHeader
        title={
          isThai
            ? 'เอกสารของนักศึกษาที่ดูแล'
            : 'Documents of Supervised Students'
        }
        description={
          isThai
            ? 'โครงสร้างตามนักศึกษาและการตรวจสอบเอกสาร โดยไม่มีรายการจำลอง'
            : 'Student-grouped document audit structure with no simulated files.'
        }
      />

      <AdvisorPanel>
        <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-foreground">
              {selected
                ? isThai
                  ? `เอกสารของ ${selected.student_name}`
                  : `Documents of ${selected.student_name}`
                : isThai
                  ? 'เลือกนักศึกษา'
                  : 'Select a student'}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {isThai
                ? 'ยังไม่มี endpoint สำหรับอ่านเอกสารในขอบเขตอาจารย์ที่ปรึกษา'
                : 'No advisor-scoped endpoint currently exposes supervised student documents.'}
            </p>
          </div>
          <select
            value={selectedId ?? ''}
            onChange={(event) => setSelectedId(Number(event.target.value))}
            disabled={students.length === 0}
            className="h-10 rounded-xl border border-border bg-muted/40 px-3 text-sm text-foreground outline-none disabled:opacity-60"
          >
            {students.length === 0 ? (
              <option value="">{isThai ? 'ไม่มีนักศึกษา' : 'No students'}</option>
            ) : (
              students.map((student) => (
                <option key={student.student_id} value={student.student_id}>
                  {student.student_name} ({student.student_code || student.student_id})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[620px] text-left text-xs">
            <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{isThai ? 'เอกสาร' : 'Document'}</th>
                <th className="px-4 py-3">{isThai ? 'หมวดหมู่' : 'Category'}</th>
                <th className="px-4 py-3">{isThai ? 'อัปโหลด' : 'Uploaded'}</th>
                <th className="px-4 py-3 text-right">{isThai ? 'สถานะ' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={4} className="p-0">
                  <AdvisorEmptyModule
                    compact
                    title={isThai ? 'ยังไม่มีข้อมูลเอกสารของอาจารย์' : 'No advisor document records'}
                    description={
                      isThai
                        ? 'backend ยังไม่มี endpoint สำหรับดูเอกสารของนักศึกษาที่อาจารย์ที่ปรึกษาดูแล'
                        : 'The backend does not expose document access scoped to an advisor’s assigned students.'
                    }
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </AdvisorPanel>
    </div>
  )
}

export function AdvisorDiaryReviewModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="advisor-diary-review-module" className="space-y-6">
      <AdvisorModuleHeader
        title={isThai ? 'ตรวจบันทึกประจำสัปดาห์' : 'Weekly Diary Review'}
        description={
          isThai
            ? 'โครงสร้างคิวตรวจ ความคิดเห็น และเกณฑ์ประเมินตามต้นแบบ'
            : 'Reference queue, review comments, and assessment rubric.'
        }
        action={
          <AdvisorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint บันทึกประจำสัปดาห์' : 'No advisor diary endpoint'}
          >
            <BookOpen className="size-4" />
            {isThai ? 'เปิดคิวตรวจ' : 'Open review queue'}
          </AdvisorDisabledButton>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'บันทึกที่รอตรวจ' : 'Diaries awaiting review'}
            description={
              isThai
                ? 'ไม่มีรายการจนกว่าจะมี endpoint บันทึกของนักศึกษา'
                : 'No entries are rendered until a student diary endpoint exists.'
            }
          />
          <AdvisorEmptyModule
            title={isThai ? 'ยังไม่มีบันทึกรอตรวจ' : 'No diaries awaiting review'}
            description={
              isThai
                ? 'backend ยังไม่มี endpoint สำหรับอ่าน อนุมัติ หรือขอแก้ไขบันทึกประจำสัปดาห์ของนักศึกษา'
                : 'The backend does not expose student diary listing, approval, or revision requests.'
            }
          />
        </AdvisorPanel>

        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'เกณฑ์การตรวจ' : 'Advisor review rubric'}
            action={<MessageSquare className="size-5 text-primary" />}
          />
          <div className="space-y-3 text-sm leading-6 text-muted-foreground">
            <p>
              {isThai
                ? 'โครงสร้างนี้เตรียมไว้สำหรับข้อมูลบันทึกและผลตรวจจริงเท่านั้น'
                : 'This structure is reserved for live diary content and review outcomes.'}
            </p>
            <div className="rounded-xl bg-muted/35 p-4 text-xs">
              <p className="font-bold text-foreground">
                {isThai ? 'หลักเกณฑ์ที่จะตรวจ' : 'Review criteria'}
              </p>
              <p className="mt-1">
                {isThai
                  ? 'ความครบถ้วนของงาน · เวลาทำงาน · ปัญหาและแนวทางแก้ไข'
                  : 'Work completeness · hours · obstacles and proposed solutions'}
              </p>
            </div>
          </div>
        </AdvisorPanel>
      </div>
    </div>
  )
}

export function AdvisorCoopVisitModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="advisor-coop-visit-module" className="space-y-6">
      <AdvisorModuleHeader
        title={isThai ? 'การนิเทศงานสหกิจศึกษา' : 'Co-op Supervision Visits'}
        description={
          isThai
            ? 'โครงสร้างกำหนดรอบนิเทศ ตาราง และบันทึกการเยี่ยมสถานประกอบการ'
            : 'Reference structure for visit rounds, scheduling, and employer visit records.'
        }
      />

      <AdvisorPanel>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-primary">
              {isThai ? 'นโยบายหลักสูตร' : 'CWIE policy'}
            </p>
            <h3 className="mt-2 font-display text-lg font-bold text-foreground">
              {isThai ? 'โครงสร้างนิเทศงาน 2 รอบ' : 'Two-round supervision structure'}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {isThai
                ? 'รอบและวันที่จะแสดงเมื่อมีข้อมูลตารางนิเทศจริง'
                : 'Round and date values will appear from live scheduling records.'}
            </p>
          </div>
          <AdvisorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint การนิเทศ' : 'No advisor visit endpoint'}
          >
            <Calendar className="size-4" />
            {isThai ? 'กำหนดนิเทศ' : 'Schedule visit'}
          </AdvisorDisabledButton>
        </div>
      </AdvisorPanel>

      <div className="grid gap-6 xl:grid-cols-2">
        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'แบบฟอร์มกำหนดนิเทศ' : 'Visit scheduling form'}
            description={
              isThai
                ? 'ปุ่มบันทึกยังปิดอยู่จนกว่าจะมี endpoint การนิเทศ'
                : 'Saving stays disabled until a live visit endpoint exists.'
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-foreground">
              {isThai ? 'นักศึกษาเป้าหมาย' : 'Target student'}
              <select
                disabled
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
              >
                <option>
                  {students[0]?.student_name || (isThai ? 'ไม่มีนักศึกษา' : 'No students')}
                </option>
              </select>
            </label>
            <label className="text-sm font-semibold text-foreground">
              {isThai ? 'รอบนิเทศ' : 'Visit round'}
              <input
                disabled
                value="—"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
              />
            </label>
            <label className="text-sm font-semibold text-foreground">
              {isThai ? 'วันที่' : 'Visit date'}
              <input
                disabled
                value="—"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
              />
            </label>
            <label className="text-sm font-semibold text-foreground">
              {isThai ? 'เวลา' : 'Time'}
              <input
                disabled
                value="—"
                className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
              />
            </label>
          </div>
        </AdvisorPanel>

        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'ตารางนิเทศที่ยืนยันแล้ว' : 'Confirmed visit schedule'}
            action={<Clock className="size-5 text-primary" />}
          />
          <AdvisorEmptyModule
            title={isThai ? 'ยังไม่มีตารางนิเทศ' : 'No visit schedule'}
            description={
              isThai
                ? 'backend ยังไม่มี endpoint สำหรับบันทึกหรืออ่านการนิเทศของอาจารย์ที่ปรึกษา'
                : 'The backend does not expose advisor-scoped visit records or scheduling actions.'
            }
          />
        </AdvisorPanel>
      </div>
    </div>
  )
}

export function AdvisorExaminationModule({ students }: { students: AdvisorStudentDto[] }) {
  const { language } = useLanguage()
  const isThai = language === 'th'

  return (
    <div id="advisor-examination-module" className="space-y-6">
      <AdvisorModuleHeader
        title={isThai ? 'การสอบและการประเมินผล' : 'Examination & Evaluation'}
        description={
          isThai
            ? 'โครงสร้างการเลือกผู้สอบ เกณฑ์คะแนน และเอกสารประกอบการสอบ'
            : 'Reference candidate selection, scoring rubric, and defense materials.'
        }
        action={
          <AdvisorDisabledButton
            title={isThai ? 'ยังไม่มี endpoint การประเมิน' : 'No advisor evaluation endpoint'}
          >
            <Award className="size-4" />
            {isThai ? 'บันทึกคะแนน' : 'Save score'}
          </AdvisorDisabledButton>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'แบบฟอร์มประเมินคะแนน' : 'Evaluation score form'}
            description={
              isThai
                ? 'ช่องคะแนนและ feedback ปิดไว้เพราะยังไม่มีข้อมูลการสอบจริง'
                : 'Scores and feedback remain disabled because no live examination records are available.'
            }
          />
          <label className="block text-sm font-semibold text-foreground">
            {isThai ? 'นักศึกษาที่เข้ารับการประเมิน' : 'Examination candidate'}
            <select
              disabled
              className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3 text-sm text-muted-foreground outline-none"
            >
              <option>
                {students[0]?.student_name || (isThai ? 'ไม่มีนักศึกษา' : 'No students')}
              </option>
            </select>
          </label>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              isThai ? 'คุณภาพการนำเสนอ' : 'Presentation',
              isThai ? 'ความถูกต้องรายงาน' : 'Report accuracy',
              isThai ? 'สมรรถนะการตอบคำถาม' : 'Defense competence',
            ].map((label) => (
              <div
                key={label}
                className="rounded-xl border border-dashed border-border bg-muted/30 p-4"
              >
                <p className="text-xs font-semibold text-muted-foreground">{label}</p>
                <p className="mt-3 font-display text-2xl font-bold text-foreground">—</p>
              </div>
            ))}
          </div>
          <textarea
            disabled
            rows={3}
            placeholder={isThai ? 'รอข้อมูลการประเมินจริง' : 'Awaiting live evaluation data'}
            className="mt-4 w-full resize-none rounded-xl border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground outline-none"
          />
          <button
            type="button"
            disabled
            className="mt-4 inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-lg bg-muted px-3 text-xs font-semibold text-muted-foreground opacity-70"
          >
            <Save className="size-4" />
            {isThai ? 'บันทึกคะแนน' : 'Save examination score'}
          </button>
        </AdvisorPanel>

        <AdvisorPanel>
          <AdvisorPanelTitle
            title={isThai ? 'เอกสารประกอบการสอบ' : 'Defense materials'}
            action={<FileText className="size-5 text-primary" />}
          />
          <AdvisorEmptyModule
            title={isThai ? 'ยังไม่มีเอกสารประกอบการสอบ' : 'No defense materials'}
            description={
              isThai
                ? 'backend ยังไม่มี endpoint สำหรับคณะกรรมการสอบ เอกสาร หรือการบันทึกคะแนนของอาจารย์'
                : 'The backend does not expose examination boards, candidate materials, or advisor score records.'
            }
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <AdvisorDisabledButton
              title={isThai ? 'ยังไม่มี endpoint อัปโหลดเอกสารสอบ' : 'No exam-material upload endpoint'}
            >
              <UploadCloud className="size-4" />
              {isThai ? 'อัปโหลด' : 'Upload'}
            </AdvisorDisabledButton>
            <AdvisorDisabledButton
              title={isThai ? 'ยังไม่มี endpoint ดาวน์โหลดเอกสารสอบ' : 'No exam-material download endpoint'}
            >
              <Download className="size-4" />
              {isThai ? 'ดาวน์โหลด' : 'Download'}
            </AdvisorDisabledButton>
          </div>
        </AdvisorPanel>
      </div>
    </div>
  )
}
