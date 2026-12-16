'use client'

import { useState } from 'react'
import { toast } from '@/components/ui/toast'
import { useAuth } from '@/lib/auth-context'
import { useLanguage } from '@/lib/language-context'
import { homeRouteForRole, type AppRole } from '@/lib/rbac'

// Role names follow CLAUDE.md Conventions.
export const ROLE_LABELS: Record<AppRole, { th: string; en: string }> = {
  student: { th: 'นักศึกษา', en: 'Student' },
  advisor: { th: 'อาจารย์ที่ปรึกษา', en: 'Advisor' },
  mentor: { th: 'พี่เลี้ยง', en: 'Mentor' },
  staff: { th: 'เจ้าหน้าที่ภาควิชา', en: 'Department staff' },
  admin: { th: 'ผู้ดูแลระบบ', en: 'Admin' },
}

const TEXT = {
  th: { label: 'บทบาท', aria: 'สลับบทบาท', failed: 'สลับบทบาทไม่สำเร็จ ลองใหม่อีกครั้ง' },
  en: { label: 'Role', aria: 'Switch role', failed: 'Could not switch role. Please try again' },
}

/**
 * The role picker in the top bar (docs/ui-guide.html). Shown only when the
 * account holds more than one role (R12: advisor / staff / admin). The server
 * checks the role and re-issues the session; this only asks and navigates.
 */
export function RoleSwitcher() {
  const { user, switchRole } = useAuth()
  const { language } = useLanguage()
  const [switching, setSwitching] = useState(false)
  const t = TEXT[language]

  if (!user || user.roles.length < 2) return null

  const change = async (value: string) => {
    const next = value as AppRole
    if (next === user.role) return
    setSwitching(true)
    try {
      const active = await switchRole(next)
      // Each role has its own area; leave the one the old role was in.
      window.location.assign(homeRouteForRole(active))
    } catch {
      setSwitching(false)
      toast.error(t.failed)
    }
  }

  return (
    <label className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
      <span className="hidden sm:inline">{t.label}</span>
      <select
        value={user.role}
        disabled={switching}
        aria-label={t.aria}
        onChange={(event) => void change(event.target.value)}
        className="min-h-9 min-w-0 max-w-full truncate rounded-[10px] border border-border bg-card px-2.5 py-1.5 text-sm text-foreground disabled:opacity-60"
      >
        {user.roles.map((role) => (
          <option key={role} value={role}>
            {ROLE_LABELS[role][language]}
          </option>
        ))}
      </select>
    </label>
  )
}
