export type EnumLanguage = 'en' | 'th'

export type EnumFormatter<T extends string = string> = {
  values: Readonly<Record<T, Record<EnumLanguage, string>>>
  fallback?: (value: string) => string
}

export type EnumRegistry = Record<string, EnumFormatter>

const identityFallback = (value: string) => value

export const enumFormatters: EnumRegistry = {
  announcementPriority: {
    values: {
      normal: { en: 'Normal', th: 'ปกติ' },
      important: { en: 'Important', th: 'สำคัญ' },
      critical: { en: 'Critical', th: 'เร่งด่วน' },
    },
    fallback: identityFallback,
  },
}

export function formatEnumValue(
  registry: EnumRegistry,
  enumName: string,
  value: string,
  language: EnumLanguage
): string {
  const formatter = registry[enumName]
  if (!formatter) return value

  const localized = formatter.values[value]?.[language]
  if (localized) return localized

  return formatter.fallback?.(value) ?? value
}

export function createEnumFormatter<T extends string>(
  enumName: keyof EnumRegistry,
  registry: EnumRegistry = enumFormatters
): (value: T, language: EnumLanguage) => string {
  return (value, language) =>
    formatEnumValue(registry, String(enumName), value, language)
}
