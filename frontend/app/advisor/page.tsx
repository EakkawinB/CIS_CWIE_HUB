'use client'

import { ProtectedRoute } from '@/components/protected-route'
import { RoleDashboard } from '@/components/dashboard/role-dashboard'

export default function AdvisorPage() {
  return (
    <ProtectedRoute requiredRole="advisor">
      <RoleDashboard role="advisor" />
    </ProtectedRoute>
  )
}
