'use client'

import { createContext, useContext, useEffect, useSyncExternalStore, ReactNode } from 'react'
import type { Language } from './translations'
import i18n from './i18n'

interface LanguageContextType {
  language: Language
  setLanguage: (lang: Language) => void
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined)

const DEFAULT_LANGUAGE: Language = 'th'

function subscribe(onChange: () => void) {
  i18n.on('languageChanged', onChange)
  return () => i18n.off('languageChanged', onChange)
}

const currentLanguage = (): Language => (i18n.language?.startsWith('en') ? 'en' : DEFAULT_LANGUAGE)

// The server has no saved choice, so it always renders Thai.
const serverLanguage = (): Language => DEFAULT_LANGUAGE

function setLanguage(lang: Language) {
  i18n.changeLanguage(lang)
  localStorage.setItem('language', lang)
  localStorage.setItem('i18nextLng', lang)
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(subscribe, currentLanguage, serverLanguage)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  const context = useContext(LanguageContext)

  // Return default value if context is not available (during SSR/initial render)
  if (!context) {
    return {
      language: DEFAULT_LANGUAGE,
      setLanguage: () => {},
    }
  }

  return context
}
