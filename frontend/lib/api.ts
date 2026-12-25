// API utilities for backend communication
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export interface ApiResponse<T> {
  data?: T
  message?: string
  detail?: string
  role?: string
  profile_id?: number | string
  // TODO(before-production, R23 item 19): the backend still sends this; the frontend never stores or uses it.
  access_token?: string
  token_type?: string
  /** verify-otp / switch-role: every role the account holds, and the one in use. */
  roles?: string[]
  active_role?: string
  status?: string
  success?: boolean
  /** request-otp: code requests left for this email, and whether to warn. */
  requests_remaining?: number
  request_warning?: boolean
}

/** The signed-in account as `GET /auth/me` answers it. */
export interface SessionUser {
  email: string
  role: string
  active_role: string
  roles: string[]
  profile_id: string | number
  /** Students only: how their registration stands (R3). */
  eligibility_status?: string | null
  permissions?: string[]
}

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public detail?: string,
    /** From the Retry-After header of a 429. */
    public retryAfterSeconds?: number,
    /** From a wrong OTP (400): tries left before the lock, and whether to warn. */
    public attempts?: { remaining: number; warning: boolean },
    /** A machine-readable reason, from endpoints that send `detail: {code, message}`. */
    public code?: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// The session lives in an HttpOnly cookie that the browser sends by itself
// (credentials: 'include'); the frontend never sees or stores the token (R13).
// A write must also echo the readable CSRF cookie in X-CSRF-Token (R23 item 12).
export const CSRF_COOKIE_NAME = 'cwie_csrf'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function readCsrfToken(): string | null {
  if (typeof document === 'undefined') return null
  for (const part of document.cookie.split('; ')) {
    const [name, ...rest] = part.split('=')
    if (name === CSRF_COOKIE_NAME) return decodeURIComponent(rest.join('='))
  }
  return null
}

/** Headers every call to the API needs besides the cookie. */
export function csrfHeaders(method: string = 'GET'): Record<string, string> {
  if (SAFE_METHODS.has(method.toUpperCase())) return {}
  const token = readCsrfToken()
  return token ? { 'X-CSRF-Token': token } : {}
}

/**
 * A call answered 401 while the person believed they were signed in. The
 * session popup (components/auth/session-expired-popup.tsx) listens for this.
 */
export const SESSION_EXPIRED_EVENT = 'cwie:session-expired'

export function notifySessionExpired(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
}

// 401 from these is part of signing in or of asking "am I signed in?"; it is not an expiry.
const NO_EXPIRY_NOTICE = ['/auth/me', '/auth/request-otp', '/auth/verify-otp', '/auth/logout']

// Helper function to map backend error messages to translation keys
function getErrorKey(
  statusCode: number,
  detail: string | undefined
): string {
  if (!detail) {
    if (statusCode === 403) return 'login.errors.accessDenied'
    if (statusCode === 404) return 'login.errors.userNotFound'
    if (statusCode === 400) return 'login.errors.invalidOTP'
    if (statusCode >= 500) return 'login.errors.unknownError'
    return 'login.errors.fetchFailed'
  }

  // Map backend error messages to translation keys
  const detailLower = detail.toLowerCase()

  if (detailLower.includes('ไม่มีสิทธิ์') || detailLower.includes('not authorized')) {
    return 'login.errors.accessDenied'
  }
  if (detailLower.includes('ไม่ถูกต้อง') || detailLower.includes('incorrect')) {
    return 'login.errors.otpInvalid'
  }
  if (detailLower.includes('หมดอายุ') || detailLower.includes('expired')) {
    return 'login.errors.otpExpired'
  }
  if (detailLower.includes('ไม่พบ') || detailLower.includes('not found')) {
    return 'login.errors.userNotFound'
  }
  if (detailLower.includes('ส่งอีเมล') || detailLower.includes('send email')) {
    return 'login.errors.otpSendFailed'
  }

  // Rate limiting and account lockout (429) have their own messages; the
  // lockout detail is more specific so it is checked first.
  if (statusCode === 429) {
    if (detailLower.includes('ล็อกชั่วคราว') || detailLower.includes('temporarily locked')) {
      return 'login.errors.otpLocked'
    }
    return 'login.errors.rateLimited'
  }

  return 'login.errors.unknownError'
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE_URL}${endpoint}`

  const headers = new Headers(options.headers)
  // A FormData body needs the boundary the browser writes itself.
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  for (const [name, value] of Object.entries(csrfHeaders(options.method ?? 'GET'))) {
    headers.set(name, value)
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
    })

    if (!response.ok) {
      if (response.status === 401 && !NO_EXPIRY_NOTICE.includes(endpoint)) notifySessionExpired()
      const errorData = await response.json().catch(() => ({}))
      const sent = errorData.detail || errorData.message
      const reason = sent && typeof sent === 'object' && !Array.isArray(sent) ? sent : null
      const errorDetail = reason ? reason.message : sent
      const errorKey =
        reason?.code === 'registration_pending'
          ? 'login.errors.registrationPending'
          : reason?.code === 'registration_required'
            ? 'login.errors.registrationRequired'
            : getErrorKey(response.status, errorDetail)

      const retryAfter = Number(response.headers.get('Retry-After')) || undefined
      const attempts =
        typeof errorData.attempts_remaining === 'number'
          ? { remaining: errorData.attempts_remaining, warning: Boolean(errorData.attempts_warning) }
          : undefined
      throw new ApiError(response.status, errorKey, errorDetail, retryAfter, attempts, reason?.code)
    }

    return await response.json()
  } catch (error) {
    if (error instanceof ApiError) {
      throw error
    }

    // Request aborted (timeout)
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError(408, 'login.errors.requestTimeout')
    }

    // Network error
    if (error instanceof TypeError) {
      throw new ApiError(
        0,
        'login.errors.networkError',
        error.message
      )
    }

    throw new ApiError(
      500,
      'login.errors.unknownError',
      error instanceof Error ? error.message : 'Unknown error occurred'
    )
  }
}

export const authApi = {
  // Request OTP
  requestOtp: async (
    email: string,
    options?: { signal?: AbortSignal }
  ): Promise<ApiResponse<void>> => {
    return request('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
      signal: options?.signal,
    })
  },

  // Verify OTP. The answer also sets the session cookies.
  verifyOtp: async (
    email: string,
    otp: string
  ): Promise<ApiResponse<void>> => {
    return request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    })
  },

  // Who is signed in (the cookie decides). 401 = nobody.
  getCurrentUser: async (): Promise<{ user: SessionUser }> => {
    return request('/auth/me', {
      method: 'GET',
    })
  },

  // End the session on the server and clear the cookies.
  logout: async (): Promise<void> => {
    await request('/auth/logout', { method: 'POST' })
  },

  // Continue as another role the account holds; the server re-issues the cookies.
  switchRole: async (
    role: string
  ): Promise<ApiResponse<void> & { switched?: boolean }> => {
    return request('/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ role }),
    })
  },

  // TODO: Implement Google OAuth callback handler
  // googleLogin: async (token: string) => { ... }
}

/**
 * KMUTNB ICIT SSO (OAuth 2.0 authorization-code flow).
 *
 * The browser only asks for the authorization URL and later receives the app
 * JWT; the client secret is used exclusively by the backend.
 */
export const ssoApi = {
  getAuthorizationUrl: async (): Promise<string> => {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 15000)

    try {
      const response = await fetch(`${API_BASE_URL}/auth/sso/authorize`, {
        method: 'GET',
        // Keeps the cookie that ties the sign-in to this browser.
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        const detail =
          typeof errorData?.detail === 'string' ? errorData.detail : undefined

        if (response.status === 503) {
          throw new ApiError(503, 'login.errors.ssoNotConfigured', detail)
        }
        throw new ApiError(response.status, 'login.errors.ssoUnavailable', detail)
      }

      const data = await response.json().catch(() => ({}))
      if (!data?.authorization_url) {
        throw new ApiError(502, 'login.errors.ssoUnavailable')
      }

      return data.authorization_url as string
    } catch (error) {
      if (error instanceof ApiError) throw error

      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ApiError(408, 'login.errors.requestTimeout')
      }

      throw new ApiError(
        0,
        'login.errors.networkError',
        error instanceof Error ? error.message : undefined
      )
    } finally {
      clearTimeout(timeoutId)
    }
  },
}

/** The signed-in person's own profile (`/me/profile`). Only the phone can be changed. */
export interface MyProfile {
  email: string
  phone: string | null
  roles: string[]
  active_role: string | null
}

export const profileApi = {
  get: (): Promise<MyProfile> => request('/me/profile', { method: 'GET' }),
  savePhone: (phone: string | null): Promise<MyProfile> =>
    request('/me/profile', { method: 'PATCH', body: JSON.stringify({ phone }) }),
}

/**
 * Local-only sign-in as any seeded account (backend `/auth/dev/*`). Every route
 * answers 404 unless the backend runs with APP_ENV=local and DEV_LOGIN_ENABLED,
 * which is how the sign-in page knows whether to show the panel.
 */
export const devLoginApi = {
  users: (): Promise<{ users: { email: string; roles: string[] }[] }> =>
    request('/auth/dev/users', { method: 'GET' }),
  login: (email: string, role?: string): Promise<ApiResponse<void>> =>
    request('/auth/dev/login', { method: 'POST', body: JSON.stringify(role ? { email, role } : { email }) }),
}

export interface RegistrationSubmitResult {
  request_id?: string
  status?: string
}

/**
 * Public registration request (no token). Sent as multipart/form-data so the browser
 * sets the boundary; do not add a Content-Type header here.
 */
export const registrationApi = {
  submit: async (
    form: FormData,
    options?: { signal?: AbortSignal }
  ): Promise<RegistrationSubmitResult> => {
    let response: Response
    try {
      response = await fetch(`${API_BASE_URL}/registrations`, {
        method: 'POST',
        body: form,
        signal: options?.signal,
      })
    } catch (error) {
      throw new ApiError(
        0,
        'register.errors.network',
        error instanceof Error ? error.message : 'Network error'
      )
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      const detail =
        typeof errorData?.detail === 'string' ? errorData.detail : undefined
      throw new ApiError(response.status, 'register.errors.unknown', detail)
    }

    return (await response.json().catch(() => ({}))) as RegistrationSubmitResult
  },
}

/** The public registration form (R25): no sign-in. */
export interface RegistrationFormInfo {
  window: { is_open: boolean; opens_at: string | null; closes_at: string | null }
  rules: { min_gpax: number | null; min_earned_credits: number | null; max_earned_credits: number | null }
  max_upload_mb: number
}

export interface RegistrationCheck {
  rule: 'min_earned_credits' | 'min_gpax'
  passed: boolean
  value: number
  limit: number
}

/** The same for everyone: it never says who is on the roster. */
export interface RegistrationReceipt {
  submitted_at: string
  gpax: number
  earned_credits: number
  checks: RegistrationCheck[]
  max_upload_mb: number
}

export const publicRegistrationApi = {
  info: async (): Promise<RegistrationFormInfo> => {
    const info = await request<RegistrationFormInfo>('/public/registration', { method: 'GET' })
    // A proxy or an older API can answer 200 with something else entirely.
    if (!info?.window || !info.rules) throw new Error('/public/registration answered an unexpected shape')
    return info
  },
  submit: (form: FormData): Promise<RegistrationReceipt> =>
    request('/public/registration', { method: 'POST', body: form }),
}

/** Department staff: the R3 review queue and the registration window. */
export interface ReviewItem {
  registration_id: string
  student_code: string
  first_name: string
  last_name: string
  gpax: number
  earned_credits: number
  auto_check_passed: boolean
  checks: RegistrationCheck[]
  submitted_at: string
  email: string
  /** What the roster says about the typed student ID; null when it is on none. */
  roster: { first_name: string; last_name: string; email: string } | null
  warnings: ('not_on_roster' | 'name_differs' | 'email_differs' | 'email_not_id' | 'duplicate')[]
  blocked: 'already_approved' | 'email_in_use' | null
}

export interface ReviewDecision {
  status: 'approved' | 'rejected'
  email_sent: boolean
}

export interface RegistrationWindowSetting {
  year_be: number
  /** Whole days in Asia/Bangkok, as YYYY-MM-DD; the closing day is included. */
  opens_on: string | null
  closes_on: string | null
  is_open: boolean
  thresholds_set: boolean
}

export const registrationReviewApi = {
  list: (): Promise<{ items: ReviewItem[]; total: number }> =>
    request('/staffs/student-registrations', { method: 'GET' }),
  transcript: (id: string): Promise<{ url: string }> =>
    request(`/staffs/student-registrations/${id}/transcript`, { method: 'GET' }),
  /** `confirm`: staff saw the differences from the roster and approve anyway. */
  approve: (id: string, confirm = false): Promise<ReviewDecision> =>
    request(`/staffs/student-registrations/${id}/approve`, { method: 'POST', body: JSON.stringify({ confirm }) }),
  reject: (id: string, reason: string): Promise<ReviewDecision> =>
    request(`/staffs/student-registrations/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),
  window: (): Promise<RegistrationWindowSetting> => request('/staffs/registration-window', { method: 'GET' }),
  saveWindow: (opens_on: string | null, closes_on: string | null): Promise<RegistrationWindowSetting> =>
    request('/staffs/registration-window', { method: 'PUT', body: JSON.stringify({ opens_on, closes_on }) }),
}

export interface ApplicationSettings {
  /** Null means no limit. */
  max_concurrent_applications: number | null
}

export const applicationSettingsApi = {
  get: (): Promise<ApplicationSettings> => request('/staffs/application-settings', { method: 'GET' }),
  save: (settings: ApplicationSettings): Promise<ApplicationSettings> =>
    request('/staffs/application-settings', { method: 'PUT', body: JSON.stringify(settings) }),
}
