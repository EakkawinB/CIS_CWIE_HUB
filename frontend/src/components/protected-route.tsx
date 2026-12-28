'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '../../lib/auth-context'
import { normalizeRole, type AppRole } from '../../lib/rbac'
import { useLanguage } from '../../lib/language-context'
import { getTranslation } from '../../lib/translations'
import { BrandLoader, SignInLoader } from './feedback/brand-loader'
import { clearSignedIn, PageLoadingContext, useJustSignedIn } from './feedback/page-loading'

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

/** Guide: nothing under 200 ms (the CSS delay), and a loader that did appear stays about 400 ms. */
function useHeldLoading(loading: boolean) {
  const [held, setHeld] = useState(loading)
  useEffect(() => {
    if (loading) return
    // How long it has really been on screen: the age of its CSS animation, less the delay.
    const started = document.querySelector('.brand-loader')?.getAnimations()[0]?.startTime
    const shownFor = started == null ? 0 : Number(document.timeline.currentTime) - Number(started) - 200
    const timer = window.setTimeout(() => setHeld(false), shownFor > 0 ? Math.max(0, 400 - shownFor) : 0)
    return () => window.clearTimeout(timer)
  }, [loading])
  return loading || held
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

  // Right after sign-in the loader lies over the page while the page loads under it.
  const justSignedIn = useJustSignedIn()
  const [pending, setPending] = useState(0)
  const beginLoad = useCallback(() => {
    setPending((count) => count + 1)
    return () => setPending((count) => count - 1)
  }, [])
  const held = useHeldLoading(isLoading)
  const refused = !isLoading && (!isAuthenticated || !allowed || mustRegister)
  const intro = justSignedIn && !refused

  useEffect(() => {
    if (refused) clearSignedIn()
  }, [refused])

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

  if (!intro && held) {
    return <BrandLoader step={t.authBoundary.loading} />
  }

  if (!intro && (!isAuthenticated || mustRegister)) {
    return (
      <div className="min-h-screen bg-surface text-foreground" role="status" aria-live="polite">
        <div className="flex min-h-screen items-center justify-center px-5 text-center">
          <p className="text-sm text-muted-foreground">{t.authBoundary.redirecting}</p>
        </div>
      </div>
    )
  }

  if (!intro && !allowed) {
    return (
      <div className="min-h-screen bg-surface text-foreground" role="status" aria-live="polite">
        <div className="flex min-h-screen items-center justify-center px-5 text-center">
          <p className="text-sm text-destructive">{t.authBoundary.accessDenied}</p>
        </div>
      </div>
    )
  }

  // One tree with and without the loader, so the page is not mounted a second time.
  return (
    <PageLoadingContext.Provider value={beginLoad}>
      <div className="contents" inert={intro}>
        {isLoading ? null : children}
      </div>
      {intro && <SignInLoader authed={!isLoading} ready={!isLoading && pending === 0} role={role} onDone={clearSignedIn} />}
    </PageLoadingContext.Provider>
  )
}
