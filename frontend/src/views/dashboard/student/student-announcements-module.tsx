'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, Megaphone, RefreshCw } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  getB5ErrorMessage,
  getStudentAnnouncements,
  type AnnouncementDto,
} from '@/src/services/phase2b-b5-api'

import {
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentAnnouncementsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [items, setItems] = useState<AnnouncementDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getStudentAnnouncements(1, 50)
      setItems(response.items)
    } catch (requestError) {
      setItems([])
      setError(getB5ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div id="student-announcements-module" className="space-y-6">
      <StudentModuleHeader
        title={isThai ? 'ประกาศจากระบบ' : 'System Announcements'}
        description={isThai ? 'ข่าวสารที่เปิดใช้งานและมีไว้สำหรับนักศึกษา เรียงตามความสำคัญ' : 'Active announcements addressed to students, ordered by priority.'}
        action={
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold disabled:opacity-60">
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />{isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      {error ? <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</div> : null}

      <StudentPanel>
        <StudentPanelTitle
          title={isThai ? 'ข่าวสารสำหรับนักศึกษา' : 'Student announcements'}
          description={`${items.length} ${isThai ? 'รายการจาก /students/me/announcements' : 'records from /students/me/announcements'}`}
          action={<Megaphone className="size-5 text-primary" />}
        />
        {loading ? <div className="space-y-3">{[0, 1].map((item) => <div key={item} className="h-32 animate-pulse rounded-xl bg-muted/60" />)}</div> : items.length === 0 && !error ? (
          <StudentEmptyModule title={isThai ? 'ยังไม่มีประกาศสำหรับนักศึกษา' : 'No student announcements'} description={isThai ? 'ประกาศที่เปิดใช้งานสำหรับนักศึกษาจะปรากฏที่นี่' : 'Active announcements addressed to students appear here.'} />
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article key={item.announcement_id} className="rounded-2xl border border-border bg-background/70 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] ring-1', item.priority === 'critical' ? 'bg-destructive/10 text-destructive ring-destructive/20' : item.priority === 'important' ? 'bg-amber-500/10 text-amber-700 ring-amber-600/20 dark:text-amber-300' : 'bg-primary/10 text-primary ring-primary/20')}>{item.priority}</span>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold">{item.target}</span>
                  <span className="ml-auto text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}</span>
                </div>
                <div className="mt-4 flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Bell className="size-5" /></span>
                  <div>
                    <h3 className="font-display text-lg font-bold text-foreground">{isThai ? item.title_th : item.title_en}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{isThai ? item.title_en : item.title_th}</p>
                    <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{isThai ? item.body_th : item.body_en}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </StudentPanel>
    </div>
  )
}
