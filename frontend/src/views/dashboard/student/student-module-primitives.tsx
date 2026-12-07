'use client'

import type { ReactNode } from 'react'

import {
  DashboardEmptyModule as SharedEmptyModule,
  DashboardModuleHeader as SharedModuleHeader,
  DashboardPanel as SharedPanel,
  DashboardPanelTitle as SharedPanelTitle,
  DashboardUnavailableButton as SharedUnavailableButton,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

export function StudentModuleHeader(props: {
  title: string
  description: string
  action?: ReactNode
}) {
  return <SharedModuleHeader {...props} />
}

export function StudentPanel(props: {
  children: ReactNode
  className?: string
}) {
  return <SharedPanel {...props} />
}

export function StudentPanelTitle(props: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return <SharedPanelTitle {...props} />
}

export function StudentEmptyModule(props: {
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

export function StudentDisabledButton(props: {
  children: ReactNode
  title: string
  className?: string
}) {
  return <SharedUnavailableButton {...props} />
}
