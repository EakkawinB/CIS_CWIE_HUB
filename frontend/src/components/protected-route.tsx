'use client'

import { useEffect, type ReactNode } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '../../lib/auth-context'
import { normalizeRole, type AppRole } from '../../lib/rbac'
import { useLanguage } from '../../lib/language-context'
import { getTranslation } from '../../lib/translations'
import { BrandLoader } from './feedback/brand-loader'

interface ProtectedRouteProps {
  children: ReactNode
  /** Role(s) allowed to open this page. */
  requiredRole?: AppRole | AppRole[]
  /** Legacy prop name kept for backward compatibility. */
  requiredRoles?: AppRole[]
}

function resolveRequiredRoles(
  requiredRole: ProtectedRouteProps['requiredRole'],
  requiredRoles: ProtectedRouteProps['requiredRoles']
): AppRole[] | null {
  if (requiredRoles && requiredRoles.length > 0) {
    return requiredRoles
  }
  if (!requiredRole) {
    return null
  }
  return Array.isArray(requiredRole) ? requiredRole : [requiredRole]
}

export function ProtectedRoute({
  children,
  requiredRole,
  requiredRoles,
}: ProtectedRouteProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { user, isLoading, isAuthenticated } = useAuth()
  const { language } = useLanguage()
  const t = getTranslation(language)

  const allowedRoles = resolveRequiredRoles(requiredRole, requiredRoles)
  const role = normalizeRole(user?.role)
  const allowed =
    allowedRoles === null
      ? isAuthenticated
      : role !== null && allowedRoles.includes(role)
  // R3: a student who is not approved has no home page yet, only the registration form.
  const mustRegister =
    // null = on no roster, which the server refuses too; absent = the server did not say.
    allowedRoles !== null && allowed && role === 'student' && user?.eligibility !== undefined && user.eligibility !== 'approved'

  useEffect(() => {
    if (isLoading) return

    if (!isAuthenticated) {
      router.push(`/login?redirect=${pathname}`)
      return
    }

    if (!allowed) {
      router.push(`/unauthorized?from=${encodeURIComponent(pathname)}`)
    } else if (mustRegister) {
      router.replace('/login?mode=register')
    }
  }, [isLoading, isAuthenticated, allowed, mustRegister, router, pathname])

  if (isLoading) {
    return <BrandLoader step={t.authBoundary.loading} />
  }

  if (!isAuthenticated || mustRegister) {
    return (
      <div className="min-h-screen bg-surface text-foreground" role="status" aria-live="polite">
        <div className="flex min-h-screen items-center justify-center px-5 text-center">
          <p className="text-sm text-muted-foreground">{t.authBoundary.redirecting}</p>
        </div>
      </div>
    )
  }

  if (!allowed) {
    return (
      <div className="min-h-screen bg-surface text-foreground" role="status" aria-live="polite">
        <div className="flex min-h-screen items-center justify-center px-5 text-center">
          <p className="text-sm text-destructive">{t.authBoundary.accessDenied}</p>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
