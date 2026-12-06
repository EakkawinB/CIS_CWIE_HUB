'use client'

import { ThemeProvider } from '@/components/theme-provider'
import { AdminDashboardView } from '@/src/views/dashboard/admin-dashboard'
import { AdvisorDashboardView } from '@/src/views/dashboard/advisor-dashboard'
import { MentorDashboardView } from '@/src/views/dashboard/mentor-dashboard'
import { StaffDashboardView } from '@/src/views/dashboard/staff-dashboard'
import { StudentDashboardView } from '@/src/views/dashboard/student-dashboard'

import { DashboardShell, type DashboardRole } from './dashboard-shell'

const roleViews = {
  student: StudentDashboardView,
  advisor: AdvisorDashboardView,
  mentor: MentorDashboardView,
  staff: StaffDashboardView,
  admin: AdminDashboardView,
}

export function RoleDashboard({ role }: { role: DashboardRole }) {
  if (role === 'mentor') {
    return (
      <ThemeProvider>
        <MentorDashboardView />
      </ThemeProvider>
    )
  }

  if (role === 'advisor') {
    return (
      <ThemeProvider>
        <AdvisorDashboardView />
      </ThemeProvider>
    )
  }

  if (role === 'student') {
    return (
      <ThemeProvider>
        <StudentDashboardView />
      </ThemeProvider>
    )
  }

  if (role === 'admin') {
    return (
      <ThemeProvider>
        <AdminDashboardView />
      </ThemeProvider>
    )
  }

  const View = roleViews[role]

  return (
    <ThemeProvider>
      <DashboardShell role={role}>
        <View />
      </DashboardShell>
    </ThemeProvider>
  )
}
