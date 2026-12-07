'use client'

import type { ReactNode } from 'react'

import {
  DashboardEmptyModule as SharedEmptyModule,
  DashboardEndpointError as SharedEndpointError,
  DashboardModuleHeader as SharedModuleHeader,
  DashboardPanel as SharedPanel,
  DashboardPanelTitle as SharedPanelTitle,
  DashboardUnavailableButton as SharedUnavailableButton,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

export function StaffModuleHeader(props: {
  title: string
  description: string
  action?: ReactNode
}) {
  return <SharedModuleHeader {...props} />
}

export function StaffPanel(props: {
  children: ReactNode
  className?: string
}) {
  return <SharedPanel {...props} />
}

export function StaffPanelTitle(props: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return <SharedPanelTitle {...props} />
}

export function StaffEmptyModule(props: {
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

export function StaffEndpointError(props: {
  endpoint: string
  message?: string | null
  onRetry?: () => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <SharedEndpointError
      {...props}
      title={isThai ? 'อ่านข้อมูลไม่สำเร็จ' : 'Data source unavailable'}
      retryLabel={isThai ? 'ลองใหม่' : 'Retry'}
      message={
        props.message ||
        (isThai
          ? 'endpoint นี้ยังไม่สามารถอ่านข้อมูลได้ในขณะนี้'
          : 'This endpoint could not return records in the current environment.')
      }
    />
  )
}

export function StaffDisabledButton(props: {
  children: ReactNode
  title: string
  className?: string
}) {
  return <SharedUnavailableButton {...props} />
}
