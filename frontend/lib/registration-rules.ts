// docs/ui-guide.html #eq-js: one message per mistake. `final` (the field was left)
// also calls out a half-typed number. An empty field is not a mistake. Used by the
// landing eligibility checker and the registration form.
export type GpaxMistake = 'errChars' | 'errDecimals' | 'errOverMax' | 'errIncomplete'

export function gpaxMistake(value: string, final: boolean): GpaxMistake | null {
  if (value === '') return null
  if (!/^\d*\.?\d*$/.test(value)) return 'errChars'
  if (/\.\d{3,}$/.test(value)) return 'errDecimals'
  if (Number(value) > 4) return 'errOverMax'
  if (final && (value === '.' || value.endsWith('.'))) return 'errIncomplete'
  return null
}

// Over the cap is a typing mistake, not a failed rule (R3).
export function creditsMistake(value: string, max: number | null): 'errWhole' | 'errOverCredits' | null {
  if (value === '') return null
  if (!/^\d+$/.test(value)) return 'errWhole'
  return max !== null && Number(value) > max ? 'errOverCredits' : null
}
