'use client'

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'

const MARK = 'cwie_signed_in'
const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Call right before leaving the sign-in page: the next guarded page plays the after-login loader. */
export function markSignedIn() {
  window.sessionStorage.setItem(MARK, '1')
}

export function clearSignedIn() {
  window.sessionStorage.removeItem(MARK)
  listeners.forEach((listener) => listener())
}

export function useJustSignedIn() {
  return useSyncExternalStore(subscribe, () => window.sessionStorage.getItem(MARK) === '1', () => false)
}

/** The page under the after-login loader reports its first load here. */
export const PageLoadingContext = createContext<(() => () => void) | null>(null)

export function usePageLoading(loading: boolean) {
  const begin = useContext(PageLoadingContext)
  useEffect(() => (loading && begin ? begin() : undefined), [begin, loading])
}
