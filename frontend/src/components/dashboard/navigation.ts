/**
 * Sidebar of each role. Names and order follow docs/ui-guide.html; screens the guide
 * does not have stay at the end (CLAUDE.md R23 item 24). A guide entry with no screen
 * yet (ลงทะเบียน, ผลสหกิจ, the advisor's แบบประเมิน) is left out until it exists.
 * The guide gives no sidebar for Admin, so that list is unchanged.
 */
import {
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  Calendar,
  ClipboardCheck,
  Clock,
  Database,
  FileText,
  LayoutDashboard,
  Megaphone,
  Settings,
  ShieldAlert,
  User,
  UserRound,
  Users,
} from 'lucide-react'

import type { DashboardNavigationItem, DashboardRole } from './dashboard-shell'

const home = { id: 'dashboard', label: { en: 'Home', th: 'หน้าหลัก' }, icon: LayoutDashboard }
const profile = { id: 'profile', label: { en: 'Profile', th: 'ข้อมูลส่วนตัว' }, icon: UserRound }
const students = { id: 'students', label: { en: 'Students', th: 'นักศึกษา' }, icon: Users }
const documents = { id: 'documents', label: { en: 'Documents', th: 'เอกสาร' }, icon: FileText }
const exams = { id: 'examination', label: { en: 'Exams', th: 'การสอบ' }, icon: ClipboardCheck }

const student: DashboardNavigationItem[] = [
  home,
  { id: 'companies', label: { en: 'Positions', th: 'ตำแหน่งงาน' }, icon: Building2 },
  { id: 'matching', label: { en: 'Applications', th: 'ใบสมัคร' }, icon: Briefcase },
  { id: 'timesheets', label: { en: 'Timesheet', th: 'Timesheet' }, icon: Clock },
  exams,
  documents,
  { id: 'announcements', label: { en: 'Announcements', th: 'ประกาศ' }, icon: Megaphone },
  { id: 'diaries', label: { en: 'Weekly diaries', th: 'บันทึกประจำสัปดาห์' }, icon: BookOpen },
  profile,
]

const staff: DashboardNavigationItem[] = [
  home,
  students,
  {
    id: 'placements',
    label: { en: 'Placements', th: 'ที่ฝึกและพี่เลี้ยง' },
    icon: Building2,
    children: [
      { id: 'user-management', label: { en: 'Applications', th: 'ใบสมัคร' } },
      { id: 'advisors', label: { en: 'Advisors', th: 'อาจารย์ที่ปรึกษา' } },
      { id: 'mentors', label: { en: 'Mentors', th: 'พี่เลี้ยง' } },
      { id: 'work-log', label: { en: 'Hours and diaries', th: 'ชั่วโมงและบันทึก' } },
      { id: 'visits', label: { en: 'Visits', th: 'การนิเทศ' } },
      { id: 'companies', label: { en: 'Companies', th: 'บริษัท' } },
      { id: 'proposals', label: { en: 'Company proposals', th: 'ข้อเสนอบริษัท' } },
    ],
  },
  exams,
  { id: 'evaluation', label: { en: 'Grades', th: 'เกรด' }, icon: Award },
  { id: 'settings', label: { en: 'Settings', th: 'ตั้งค่า' }, icon: Settings },
  documents,
  { id: 'reports', label: { en: 'Reports', th: 'รายงาน' }, icon: BarChart3 },
  profile,
]

const advisor: DashboardNavigationItem[] = [
  home,
  students,
  { id: 'coop-visit', label: { en: 'Visits', th: 'การนิเทศ' }, icon: Calendar },
  exams,
  documents,
  { id: 'diary-review', label: { en: 'Diary review', th: 'ตรวจบันทึกประจำสัปดาห์' }, icon: BookOpen },
  profile,
]

const mentor: DashboardNavigationItem[] = [
  home,
  { id: 'timesheets-review', label: { en: 'Timesheet', th: 'Timesheet' }, icon: Clock },
  { id: 'evaluation', label: { en: 'Evaluation', th: 'แบบประเมิน' }, icon: Award },
  students,
  profile,
]

const admin: DashboardNavigationItem[] = [
  { id: 'dashboard', label: { en: 'System Overview', th: 'ภาพรวมระบบ' }, icon: LayoutDashboard },
  { id: 'users', label: { en: 'Users & Access (RBAC)', th: 'ผู้ใช้และสิทธิ์ (RBAC)' }, icon: Users },
  { id: 'academic-year', label: { en: 'Academic Cohort', th: 'ปีการศึกษาและหลักสูตร' }, icon: Calendar },
  { id: 'system-config', label: { en: 'System Configuration', th: 'ตั้งค่าระบบ' }, icon: Settings },
  { id: 'announcements', label: { en: 'Broadcasts', th: 'ประกาศระบบ' }, icon: Megaphone },
  { id: 'audit-logs', label: { en: 'Audit Logs', th: 'บันทึกประวัติ' }, icon: ShieldAlert },
  { id: 'backup-restore', label: { en: 'Backup & Recovery', th: 'สำรองและกู้คืน' }, icon: Database },
  { id: 'profile', label: { en: 'Admin Profile', th: 'ข้อมูลผู้ดูแล' }, icon: User },
]

export const navigationByRole: Record<DashboardRole, DashboardNavigationItem[]> = {
  student,
  staff,
  advisor,
  mentor,
  admin,
}
