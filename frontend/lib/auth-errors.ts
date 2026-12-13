import { ApiError } from './api'
import { getTranslation, type Language } from './translations'

/** ApiError.message carries a translation key such as "login.errors.rateLimited". */
export function translateError(error: unknown, language: Language): string {
  const t = getTranslation(language)
  if (error instanceof ApiError && error.message.startsWith('login.errors.')) {
    let value: unknown = t
    for (const key of error.message.split('.')) {
      value = (value as Record<string, unknown> | undefined)?.[key]
    }
    if (typeof value === 'string') return value
  }
  console.error('Sign-in request failed', error)
  return t.login.errors.unknownError
}
