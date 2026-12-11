'use client'

import { DashboardEndpointError } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'

export {
  DashboardModuleHeader as StaffModuleHeader,
  DashboardPanel as StaffPanel,
  DashboardPanelTitle as StaffPanelTitle,
  DashboardEmptyModule as StaffEmptyModule,
  DashboardUnavailableButton as StaffDisabledButton,
} from '@/components/dashboard/dashboard-primitives'

export function StaffEndpointError(props: {
  message?: string | null
  onRetry?: () => void
}) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  return (
    <DashboardEndpointError
      {...props}
      title={isThai ? 'อ่านข้อมูลไม่สำเร็จ' : 'Data source unavailable'}
      retryLabel={isThai ? 'ลองใหม่' : 'Retry'}
      message={
        props.message ||
        (isThai
          ? 'ไม่สามารถโหลดข้อมูลส่วนนี้ได้ในขณะนี้'
          : 'The requested records could not be loaded.')
      }
    />
  )
}
