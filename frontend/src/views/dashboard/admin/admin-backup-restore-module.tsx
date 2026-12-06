'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Clock,
  Database,
  Download,
  FileArchive,
  HardDrive,
  Plus,
  RefreshCw,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  createBackup,
  downloadBackupArtifact,
  getBackups,
  getB5ErrorMessage,
  type BackupArtifact,
  type BackupSnapshotDto,
} from '@/src/services/phase2b-b5-api'

import {
  AdminEmptyModule,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'

export function AdminBackupRestoreModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [items, setItems] = useState<BackupSnapshotDto[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getBackups({ pageSize: 100 })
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

  const triggerBackup = async () => {
    setCreating(true)
    setFeedback(null)
    try {
      await createBackup()
      setFeedback(isThai ? 'ส่งคำขอสำรองข้อมูลแล้ว กำลังรอผลลัพธ์' : 'Backup requested. Waiting for the job to complete.')
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 1000))
        const response = await getBackups({ pageSize: 100 })
        setItems(response.items)
        const latest = response.items[0]
        if (latest?.status === 'completed') {
          setFeedback(isThai ? 'สำรองข้อมูลเสร็จสมบูรณ์' : 'Backup completed.')
          return
        }
        if (latest?.status === 'failed') {
          setFeedback(latest.error_message ?? (isThai ? 'สำรองข้อมูลไม่สำเร็จ' : 'Backup failed.'))
          return
        }
      }
      setFeedback(isThai ? 'งานสำรองยังทำงานอยู่ กรุณารีเฟรชรายการ' : 'The backup is still running. Refresh the list shortly.')
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    } finally {
      setCreating(false)
    }
  }

  const download = async (backup: BackupSnapshotDto, artifact: BackupArtifact) => {
    setFeedback(null)
    try {
      const blob = await downloadBackupArtifact(backup.backup_id, artifact)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${backup.prefix}_${artifact}`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      setFeedback(isThai ? `ดาวน์โหลด ${artifact} สำเร็จ` : `${artifact} downloaded.`)
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    }
  }

  const completed = items.filter((item) => item.status === 'completed')
  const latest = completed[0]

  const statusCards = [
    {
      icon: Clock,
      title: isThai ? 'งานสำรองล่าสุด' : 'Latest backup',
      detail: latest ? new Date(latest.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB') : (isThai ? 'ยังไม่มีชุดสำรอง' : 'No completed snapshot'),
      value: latest ? latest.status : '—',
    },
    {
      icon: Database,
      title: isThai ? 'ชุดสำรองที่เสร็จสมบูรณ์' : 'Completed snapshots',
      detail: isThai ? 'จาก /admin/backups' : 'From /admin/backups',
      value: completed.length,
    },
    {
      icon: HardDrive,
      title: isThai ? 'พื้นที่ชุดสำรองล่าสุด' : 'Latest snapshot size',
      detail: latest?.prefix ?? '—',
      value: latest?.size_bytes ? `${(latest.size_bytes / 1024).toFixed(1)} KB` : '—',
    },
  ]

  return (
    <div id="admin-backup-restore-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'การสำรองฐานข้อมูล' : 'Database Backup'}
        description={isThai ? 'สร้าง snapshot จริง ติดตามสถานะ และดาวน์โหลด schema/data/manifest' : 'Create real snapshots, track status, and download schema/data/manifest artifacts.'}
        action={
          <div className="flex gap-2">
            <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold disabled:opacity-60"><RefreshCw className={cn('size-4', loading && 'animate-spin')} />{isThai ? 'รีเฟรช' : 'Refresh'}</button>
            <button type="button" onClick={() => void triggerBackup()} disabled={creating} className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground disabled:opacity-60"><Plus className="size-4" />{creating ? (isThai ? 'กำลังสำรอง…' : 'Backing up…') : (isThai ? 'สร้างชุดสำรอง' : 'Create snapshot')}</button>
          </div>
        }
      />

      {error ? <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</div> : null}
      {feedback ? <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary" role="status">{feedback}</div> : null}

      <section className="grid gap-4 md:grid-cols-3">
        {statusCards.map((card) => {
          const Icon = card.icon
          return <div key={card.title} className="rounded-2xl border border-border bg-card p-5 shadow-[0_12px_30px_-26px_rgba(59,35,48,0.7)]"><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold uppercase tracking-[0.1em] text-muted-foreground">{card.title}</p><Icon className="size-4 text-primary" /></div><p className="mt-3 break-words font-display text-2xl font-bold text-foreground">{card.value}</p><p className="mt-1 break-all text-xs text-muted-foreground">{card.detail}</p></div>
        })}
      </section>

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'ประวัติชุดสำรองข้อมูล' : 'Backup archive history'} description={`${items.length} ${isThai ? 'รายการจาก /admin/backups' : 'records from /admin/backups'}`} action={<FileArchive className="size-5 text-primary" />} />
        {loading ? <div className="space-y-3">{[0, 1].map((item) => <div key={item} className="h-20 animate-pulse rounded-xl bg-muted/60" />)}</div> : items.length === 0 && !error ? (
          <AdminEmptyModule compact title={isThai ? 'ยังไม่มีชุดสำรองข้อมูล' : 'No backup snapshots'} description={isThai ? 'สร้าง snapshot จาก test/runtime จริงเพื่อดาวน์โหลด artifact' : 'Create a snapshot against the real runtime to download artifacts.'} />
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article key={item.backup_id} className="rounded-2xl border border-border bg-background/70 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div><div className="flex flex-wrap items-center gap-2"><span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold ring-1', item.status === 'completed' ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300' : item.status === 'failed' ? 'bg-destructive/10 text-destructive ring-destructive/20' : 'bg-amber-500/10 text-amber-700 ring-amber-600/20 dark:text-amber-300')}>{item.status}</span><span className="font-mono text-xs font-semibold">{item.prefix}</span></div><p className="mt-2 text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')} · {item.size_bytes ? `${(item.size_bytes / 1024).toFixed(1)} KB` : '—'}</p>{item.error_message ? <p className="mt-2 text-xs text-destructive">{item.error_message}</p> : null}</div>
                  <div className="flex flex-wrap gap-2">
                    {(['manifest', 'schema', 'data'] as BackupArtifact[]).map((artifact) => <button key={artifact} type="button" disabled={item.status !== 'completed'} onClick={() => void download(item, artifact)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-bold disabled:opacity-40"><Download className="size-3.5" />{artifact}</button>)}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'การกู้คืนข้อมูล' : 'Backup restore'} description={isThai ? 'ยังไม่มี restore endpoint ใน Phase 2B' : 'No restore endpoint is available in Phase 2B'} />
        <AdminEmptyModule compact title={isThai ? 'ยังไม่รองรับการกู้คืน' : 'Restore is not supported'} description={isThai ? 'ห้ามกู้คืนจากหน้านี้จนกว่าจะมี flow ยืนยันสองขั้นตอนและการอนุมัติ' : 'Do not restore from this page until a two-stage confirmation and approval flow exists.'} />
      </AdminPanel>
    </div>
  )
}
