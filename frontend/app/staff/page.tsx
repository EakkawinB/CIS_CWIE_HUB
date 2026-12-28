'use client'

import { ProtectedRoute } from '@/components/protected-route'
import { RoleDashboard } from '@/components/dashboard/role-dashboard'

export default function StaffPage() {
  return (
    <ProtectedRoute requiredRole="staff">
      <RoleDashboard role="staff" />
    </ProtectedRoute>
  )
}
