'use client'

import type { ReactNode } from 'react'

import {
  DashboardDisabledInput as SharedDisabledInput,
  DashboardEmptyModule as SharedEmptyModule,
  DashboardFilterBar,
  DashboardModuleHeader as SharedModuleHeader,
  DashboardPanel as SharedPanel,
  DashboardPanelTitle as SharedPanelTitle,
  DashboardUnavailableButton as SharedUnavailableButton,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

export function AdminModuleHeader(props: {
  title: string
  description: string
  action?: ReactNode
}) {
  return <SharedModuleHeader {...props} />
}

export function AdminPanel(props: {
  children: ReactNode
  className?: string
}) {
  return <SharedPanel {...props} />
}

export function AdminPanelTitle(props: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return <SharedPanelTitle {...props} />
}

export function AdminEmptyModule(props: {
  title: string
  description: string
  compact?: boolean
}) {
  const { language } = useLanguage()
  return (
    <SharedEmptyModule
      {...props}
      awaitingLabel={
        language === 'th'
          ? 'รอข้อมูลระบบ (Phase 2)'
          : 'Awaiting system data (Phase 2)'
      }
    />
  )
}

export function AdminUnavailableButton(props: {
  children: ReactNode
  title: string
  className?: string
}) {
  return <SharedUnavailableButton {...props} />
}

export function AdminFilterBar(props: { children: ReactNode }) {
  return <DashboardFilterBar {...props} />
}

export function AdminDisabledInput(props: {
  label?: string
  placeholder: string
  icon?: ReactNode
}) {
  return <SharedDisabledInput {...props} />
}
