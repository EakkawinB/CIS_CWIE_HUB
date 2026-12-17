/**
 * Role-Based Access Control (RBAC) helpers for the frontend.
 *
 * This mirrors the backend permission model in `backend/app/core/rbac.py`.
 * It is used for route protection only - the backend remains the source of
 * truth and re-checks every request.
 */

export type AppRole = 'student' | 'advisor' | 'mentor' | 'staff' | 'admin'

export const APP_ROLES: AppRole[] = [
  'student',
  'advisor',
  'mentor',
  'staff',
  'admin',
]

/** Legacy role names kept for backward compatibility with old sessions. */
const ROLE_ALIASES: Record<string, AppRole> = {
  teacher: 'advisor',
  adviser: 'advisor',
}

/**
 * Normalize a role coming from storage or the JWT.
 * Handles legacy aliases and dirty values such as "student\n".
 */
export function normalizeRole(role?: string | null): AppRole | null {
  if (role === undefined || role === null) return null

  const candidate = String(role).trim().toLowerCase()
  if (!candidate) return null

  const aliased = ROLE_ALIASES[candidate] ?? candidate

  return (APP_ROLES as string[]).includes(aliased) ? (aliased as AppRole) : null
}

/** Route a role lands on after signing in. */
export const ROLE_HOME: Record<AppRole, string> = {
  student: '/student',
  advisor: '/advisor',
  mentor: '/mentor',
  staff: '/staff',
  admin: '/dashboard',
}

/** Pages each role is allowed to open. `/dashboard` is the admin area. */
export const ROLE_ROUTES: Record<AppRole, string[]> = {
  student: ['/student'],
  advisor: ['/advisor'],
  mentor: ['/mentor'],
  staff: ['/staff'],
  admin: ['/dashboard'],
}

export function homeRouteForRole(role?: string | null): string {
  const normalized = normalizeRole(role)
  return normalized ? ROLE_HOME[normalized] : '/dashboard'
}

/** Pages every signed-in role may open besides its own area. */
const COMMON_ROUTES = ['/profile']

/**
 * Where to go after signing in. `target` comes from `?redirect=`, so it is
 * untrusted: only a path on this site that the role may open is followed,
 * anything else lands on the role's home.
 */
export function safeRedirect(target: string | null | undefined, role?: string | null): string {
  const home = homeRouteForRole(role)
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return home
  let url: URL
  try {
    url = new URL(target, 'http://redirect.invalid')
  } catch {
    return home
  }
  if (url.origin !== 'http://redirect.invalid') return home
  // The register side of the sign-in card is where a student fills in the R3 form.
  const registerSide = url.pathname === '/login' && url.search === '?mode=register' && normalizeRole(role) === 'student'
  const allowed = registerSide || COMMON_ROUTES.includes(url.pathname) || canAccessRoute(role, url.pathname)
  return allowed ? `${url.pathname}${url.search}` : home
}

/** Return true when `role` may open `pathname`. */
export function canAccessRoute(
  role: string | null | undefined,
  pathname: string | null | undefined
): boolean {
  const normalized = normalizeRole(role)
  if (!normalized) return false

  const path = (pathname || '/').split('?')[0].replace(/\/+$/, '') || '/'

  return ROLE_ROUTES[normalized].some(
    (route) => path === route || path.startsWith(`${route}/`)
  )
}
