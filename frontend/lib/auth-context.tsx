'use client'

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react'
import { ApiError, SESSION_EXPIRED_EVENT, authApi, type SessionUser } from './api'
import { normalizeRole, type AppRole } from './rbac'

export interface AuthUser {
  email: string
  /** The role in use now (the active role of the session). */
  role: AppRole
  /** Every role the account holds (R12); more than one only for advisor / staff / admin. */
  roles: AppRole[]
  profile_id: string | number
  /** Students only: null when on no roster, absent when the server did not say. */
  eligibility?: string | null
}

interface AuthContextType {
  user: AuthUser | null
  isLoading: boolean
  isAuthenticated: boolean
  /** True after a call answered 401 while signed in; the session popup shows. */
  sessionExpired: boolean
  /** Ask the server who is signed in (the cookie decides). */
  refresh: () => Promise<AuthUser | null>
  /** End the session on the server, then forget the user here. */
  logout: () => Promise<void>
  /** Continue as another held role; the server re-issues the session cookies. */
  switchRole: (role: AppRole) => Promise<AppRole>
  /** Drop the local user once the popup sends the person to sign in again. */
  clearExpired: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

// Written by the version that kept the token in the browser (before module 2g).
// The session is a cookie now, so any left-over copy is removed on first load.
const OLD_STORAGE_KEYS = ['cis_cwie_auth', 'cis_cwie_token', 'access_token']

function toAuthUser(session: SessionUser): AuthUser | null {
  const role = normalizeRole(session.active_role ?? session.role)
  if (!role) return null
  const roles = (session.roles ?? []).map((value) => normalizeRole(value)).filter((value): value is AppRole => value !== null)
  return {
    email: session.email,
    role,
    roles: roles.includes(role) ? roles : [role, ...roles],
    profile_id: session.profile_id,
    eligibility: role === 'student' ? session.eligibility_status : undefined,
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const { user: session } = await authApi.getCurrentUser()
      const next = toAuthUser(session)
      setUser(next)
      return next
    } catch (error) {
      // 401 = nobody is signed in. A network error leaves the page signed out
      // rather than guessing; the next navigation asks again.
      if (!(error instanceof ApiError)) console.error('Failed to read the session:', error)
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    for (const key of OLD_STORAGE_KEYS) localStorage.removeItem(key)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- L1: the first read of the session cookie; remove when the screen is rebuilt
    void refresh().finally(() => setIsLoading(false))
  }, [refresh])

  useEffect(() => {
    const onExpired = () => setSessionExpired(true)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // Already signed out or the server is unreachable: the cookies expire by themselves.
    }
    setUser(null)
    setSessionExpired(false)
  }, [])

  const switchRole = useCallback(async (role: AppRole) => {
    const answer = await authApi.switchRole(role)
    await refresh()
    return (normalizeRole(answer.active_role ?? role) ?? role) as AppRole
  }, [refresh])

  const clearExpired = useCallback(() => {
    setUser(null)
    setSessionExpired(false)
  }, [])

  const value: AuthContextType = {
    user,
    isLoading,
    isAuthenticated: user !== null,
    sessionExpired,
    refresh,
    logout,
    switchRole,
    clearExpired,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
