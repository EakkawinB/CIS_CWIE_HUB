/** The unauthenticated endpoints behind the landing and sign-in pages. */

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

export interface LandingData {
  positions: {
    position_id: string
    position_name: string
    company_name: string
    province: string | null
    application_deadline: string | null
  }[]
  companies: { company_id: string; company_name: string; logo_url: string | null }[]
  // max_earned_credits is optional: an API without that column means "no cap".
  eligibility: { min_gpax: number | null; min_earned_credits: number | null; max_earned_credits?: number | null }
}

export interface OtpPolicy {
  expires_seconds: number
  max_attempts: number
  lock_seconds: number
  resend_seconds: number
  /** False when e-mail OTP is switched off for university accounts (mentors still use it). */
  internal_otp_enabled?: boolean
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return response.json() as Promise<T>
}

export async function fetchLanding(): Promise<LandingData> {
  const data = await get<LandingData>('/public/landing')
  // A proxy or an older API can answer 200 with something else entirely.
  if (!Array.isArray(data?.positions) || !Array.isArray(data.companies) || !data.eligibility) {
    throw new Error('/public/landing answered an unexpected shape')
  }
  return data
}

export const fetchOtpPolicy = () => get<OtpPolicy>('/public/otp-policy')
