'use client'

import { ThemeProvider } from '@/components/theme-provider'
import { AdminDashboardView } from '@/src/views/dashboard/admin-dashboard'
import { AdvisorDashboardView } from '@/src/views/dashboard/advisor-dashboard'
import { MentorDashboardView } from '@/src/views/dashboard/mentor-dashboard'
import { StaffDashboardView } from '@/src/views/dashboard/staff-dashboard'
import { StudentDashboardView } from '@/src/views/dashboard/student-dashboard'

import { type DashboardRole } from './dashboard-shell'

export function RoleDashboard({ role }: { role: DashboardRole }) {
  if (role === 'staff') {
    return (
      <ThemeProvider>
        <StaffDashboardView />
      </ThemeProvider>
    )
  }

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

  return null
}
