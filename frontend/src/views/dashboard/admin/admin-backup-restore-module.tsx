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

import {
  DashboardBadge,
  DashboardButton,
  DashboardDialog,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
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

const formatBackupStatus = createEnumFormatter('backupStatus')
const formatArtifact = createEnumFormatter('backupArtifact')

export function AdminBackupRestoreModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [items, setItems] = useState<BackupSnapshotDto[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads backups on mount; restructure when module 10 rebuilds this screen
    void load()
  }, [load])

  const triggerBackup = async () => {
    setConfirmOpen(false)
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
          setFeedback(null)
          dashboardToast(isThai ? 'สำรองข้อมูลเสร็จสมบูรณ์' : 'Backup completed.')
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
      dashboardToast(isThai ? `ดาวน์โหลด ${formatArtifact(artifact, language)} สำเร็จ` : `${formatArtifact(artifact, language)} downloaded.`)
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
      value: latest ? formatBackupStatus(latest.status, language) : '—',
    },
    {
      icon: Database,
      title: isThai ? 'ชุดสำรองที่เสร็จสมบูรณ์' : 'Completed snapshots',
      detail: isThai ? 'จากคลังสำรองข้อมูล' : 'From the backup archive',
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
        title={isThai ? 'การสำรองระบบ' : 'System Backup'}
        description={isThai ? 'สร้างสำเนาข้อมูล ติดตามสถานะ และดาวน์โหลดโครงสร้างข้อมูล/ข้อมูล/รายการตรวจสอบ' : 'Create a data copy, track its status, and download the database structure, data, and verification list.'}
        action={
          <div className="flex gap-2">
            <DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void load()}>
              <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
              {isThai ? 'รีเฟรช' : 'Refresh'}
            </DashboardButton>
            <DashboardButton type="button" size="md" disabled={creating} onClick={() => setConfirmOpen(true)}>
              <Plus className="size-4" />
              {creating ? (isThai ? 'กำลังสำรอง…' : 'Backing up…') : (isThai ? 'สร้างชุดสำรอง' : 'Create snapshot')}
            </DashboardButton>
          </div>
        }
      />

      {error ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? <div role="status" aria-live="polite" className="rounded-lg border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary">{feedback}</div> : null}

      <section className="grid gap-4 md:grid-cols-3">
        {statusCards.map((card) => {
          const Icon = card.icon
          return (
            <div key={card.title} className="rounded-lg border border-border bg-card p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-muted-foreground">{card.title}</p>
                <Icon className="size-4 text-primary" />
              </div>
              <p className="mt-3 break-words font-display text-2xl font-bold text-foreground">{card.value}</p>
              <p className="mt-1 break-all text-xs text-muted-foreground">{card.detail}</p>
            </div>
          )
        })}
      </section>

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'ประวัติชุดสำรองข้อมูล' : 'Backup archive history'} description={`${items.length} ${isThai ? 'รายการชุดสำรองข้อมูล' : 'backup snapshots'}`} action={<FileArchive className="size-5 text-primary" />} />
        {loading ? (
          <LoadingState
            variant="cards"
            size="md"
            tone="primary"
            label={isThai ? 'กำลังโหลดประวัติสำรอง' : 'Loading backup history'}
            skeleton="cards"
            rows={2}
            columns={2}
            className="min-h-[16rem]"
          />
        ) : items.length === 0 && !error ? (
          <AdminEmptyModule compact title={isThai ? 'ยังไม่มีชุดสำรองข้อมูล' : 'No backup snapshots'} description={isThai ? 'กด “สร้างชุดสำรอง” แล้วดาวน์โหลดไฟล์ได้จากรายการนี้' : 'Create a backup, then download its files from this list.'} />
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <article key={item.backup_id} className="rounded-lg border border-border bg-background p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <DashboardBadge tone={item.status === 'completed' ? 'success' : item.status === 'failed' ? 'destructive' : 'warning'} label={formatBackupStatus(item.status, language)} />
                      <span className="font-mono text-xs font-semibold">{item.prefix}</span>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(item.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')} · {item.size_bytes ? `${(item.size_bytes / 1024).toFixed(1)} KB` : '—'}
                    </p>
                    {item.error_message ? <p className="mt-2 text-xs text-destructive">{item.error_message}</p> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(['manifest', 'schema', 'data'] as BackupArtifact[]).map((artifact) => (
                      <DashboardButton key={artifact} type="button" variant="outline" size="sm" disabled={item.status !== 'completed'} onClick={() => void download(item, artifact)}>
                        <Download className="size-3.5" />
                        {formatArtifact(artifact, language)}
                      </DashboardButton>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </AdminPanel>

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'การกู้คืนข้อมูล' : 'Backup restore'} description={isThai ? 'ข้อมูลสำรองยังไม่พร้อมใช้งาน' : 'Restore is not available yet.'} />
        <AdminEmptyModule compact title={isThai ? 'ยังไม่รองรับการกู้คืน' : 'Restore is not supported'} description={isThai ? 'ห้ามกู้คืนจากหน้านี้จนกว่าจะมี flow ยืนยันสองขั้นตอนและการอนุมัติ' : 'Do not restore from this page until a two-stage confirmation and approval flow exists.'} />
      </AdminPanel>

      <DashboardDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={isThai ? 'ยืนยันการสร้างชุดสำรอง' : 'Confirm backup snapshot'}
        description={isThai ? 'คำขอนี้จะสร้างสำเนาข้อมูลปัจจุบัน และอาจใช้ทรัพยากรของระบบในช่วงเวลาที่สำรอง' : 'This request creates a copy of current data and may use system resources while it runs.'}
        closeLabel={isThai ? 'ปิด' : 'Close'}
        footer={
          <>
            <DashboardButton type="button" variant="outline" size="md" onClick={() => setConfirmOpen(false)}>
              {isThai ? 'ยกเลิก' : 'Cancel'}
            </DashboardButton>
            <DashboardButton type="button" size="md" onClick={() => void triggerBackup()}>
              <Plus className="size-4" />
              {isThai ? 'สร้างชุดสำรอง' : 'Create snapshot'}
            </DashboardButton>
          </>
        }
      >
        {null}
      </DashboardDialog>
    </div>
  )
}
