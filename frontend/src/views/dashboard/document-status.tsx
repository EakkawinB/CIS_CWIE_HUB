import { Check, Clock, Info } from 'lucide-react'

import type { StudentDocumentDto } from '@/src/services/api'

import { ApplicationBadge } from './application-badge'

type Status = StudentDocumentDto['status']

const BADGE = {
  submitted: { th: 'รอตรวจ', en: 'Waiting', tone: 'warning', icon: Clock },
  approved: { th: 'อนุมัติแล้ว', en: 'Approved', tone: 'success', icon: Check },
  rejected: { th: 'ขอแก้ไข', en: 'Changes needed', tone: 'info', icon: Info },
} as const

export function DocumentBadge({ status, language }: { status: Status | null; language: 'th' | 'en' }) {
  if (status === null) return <ApplicationBadge tone="neutral" label={language === 'th' ? 'ยังไม่ส่ง' : 'Not sent'} />
  const badge = BADGE[status]
  return <ApplicationBadge tone={badge.tone} label={badge[language]} icon={badge.icon} />
}

export const documentDay = (value: string, language: 'th' | 'en') =>
  new Date(value).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  })
