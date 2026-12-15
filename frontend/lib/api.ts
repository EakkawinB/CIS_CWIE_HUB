// API utilities for backend communication
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export interface ApiResponse<T> {
  data?: T
  message?: string
  detail?: string
  role?: string
  profile_id?: number | string
  access_token?: string
  token_type?: string
  status?: string
  success?: boolean
  /** request-otp: code requests left for this email, and whether to warn. */
  requests_remaining?: number
  request_warning?: boolean
}

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public detail?: string,
    /** From the Retry-After header of a 429. */
    public retryAfterSeconds?: number,
    /** From a wrong OTP (400): tries left before the lock, and whether to warn. */
    public attempts?: { remaining: number; warning: boolean }
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// Helper function to get JWT token from localStorage
function getAuthToken(): string | null {
  if (typeof window !== 'undefined') {
    return localStorage.getItem('cis_cwie_token')
  }
  return null
}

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
  const token = getAuthToken()

  const headers = new Headers(options.headers)
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  // Add authorization header if token exists
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  try {
    const response = await fetch(url, {
      ...options,
      headers,
    })

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}))
      const errorDetail = errorData.detail || errorData.message
      const errorKey = getErrorKey(response.status, errorDetail)

      const retryAfter = Number(response.headers.get('Retry-After')) || undefined
      const attempts =
        typeof errorData.attempts_remaining === 'number'
          ? { remaining: errorData.attempts_remaining, warning: Boolean(errorData.attempts_warning) }
          : undefined
      throw new ApiError(response.status, errorKey, errorDetail, retryAfter, attempts)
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

  // Verify OTP
  verifyOtp: async (
    email: string,
    otp: string
  ): Promise<ApiResponse<{ role: string; profile_id: number; access_token: string }>> => {
    return request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    })
  },

  // Get current user
  getCurrentUser: async () => {
    return request('/auth/me', {
      method: 'GET',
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
