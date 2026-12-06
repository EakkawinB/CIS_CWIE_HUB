'use client'

import { ProtectedRoute } from '@/components/protected-route'
import { RoleDashboard } from '@/components/dashboard/role-dashboard'

export default function MentorPage() {
  return (
    <ProtectedRoute requiredRole="mentor">
      <RoleDashboard role="mentor" />
    </ProtectedRoute>
  )
}
