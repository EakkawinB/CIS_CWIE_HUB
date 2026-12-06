'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, RefreshCw, Save, ServerCog } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  getB5ErrorMessage,
  getPublicSystemStatus,
  getSystemSettings,
  updateSystemSettings,
  type SystemSettingsDto,
} from '@/src/services/phase2b-b5-api'

import {
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'

export function AdminSystemConfigModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [settings, setSettings] = useState<SystemSettingsDto | null>(null)
  const [maintenanceMode, setMaintenanceMode] = useState(false)
  const [otpTtl, setOtpTtl] = useState('180')
  const [uploadSize, setUploadSize] = useState('10')
  const [publicMaintenance, setPublicMaintenance] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [adminSettings, status] = await Promise.all([
        getSystemSettings(),
        getPublicSystemStatus(),
      ])
      setSettings(adminSettings)
      setMaintenanceMode(adminSettings.maintenance_mode)
      setOtpTtl(String(adminSettings.otp_ttl_seconds))
      setUploadSize(String(adminSettings.max_upload_size_mb))
      setPublicMaintenance(status.maintenance_mode)
    } catch (requestError) {
      setError(getB5ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language])

  useEffect(() => {
    void load()
  }, [load])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const updated = await updateSystemSettings({
        maintenance_mode: maintenanceMode,
        otp_ttl_seconds: Number(otpTtl),
        max_upload_size_mb: Number(uploadSize),
      })
      setSettings(updated)
      setPublicMaintenance(updated.maintenance_mode)
      setFeedback(isThai ? 'บันทึกค่าตั้งค่าแล้ว (ยังไม่ apply กับ runtime)' : 'Settings saved (not applied to runtime).')
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div id="admin-system-config-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'การตั้งค่าระบบ' : 'System Configuration'}
        description={isThai ? 'อ่านและบันทึกค่าจาก /admin/settings พร้อมสถานะสาธารณะจาก /system/status' : 'Read and save values through /admin/settings with public status from /system/status.'}
        action={
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold disabled:opacity-60">
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />{isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      <div className="flex flex-col gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-card text-amber-600 ring-1 ring-amber-500/20 dark:text-amber-300"><AlertTriangle className="size-5" /></span>
          <div>
            <h3 className="text-sm font-bold text-foreground">{isThai ? 'ค่าเหล่านี้ถูกจัดเก็บเท่านั้น' : 'These settings are stored only'}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{isThai ? 'โหมดบำรุงรักษา อายุ OTP และขนาดไฟล์อัปโหลดยังไม่ถูกนำไปใช้กับ runtime จนกว่าจะมีการเปลี่ยนแปลงที่ผ่านการตรวจสอบแยก' : 'Maintenance mode, OTP TTL, and upload size are not applied to runtime until a separately reviewed change wires them.'}</p>
          </div>
        </div>
        <span className="w-fit rounded-full bg-card px-3 py-1.5 text-xs font-bold text-amber-700 ring-1 ring-amber-500/20 dark:text-amber-300">stored only</span>
      </div>

      {error ? <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</div> : null}
      {feedback ? <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary" role="status">{feedback}</div> : null}

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'ค่าระบบที่จัดเก็บ' : 'Stored system values'} description={settings?.updated_at ? `${isThai ? 'อัปเดตเมื่อ' : 'Updated at'} ${new Date(settings.updated_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}` : (isThai ? 'รอข้อมูลจาก API' : 'Awaiting live API data')} action={<ServerCog className="size-5 text-primary" />} />
        {loading ? <div className="h-48 animate-pulse rounded-xl bg-muted/60" /> : (
          <form onSubmit={(event) => void save(event)} className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-muted/30 p-4">
              <div>
                <p className="text-sm font-bold text-foreground">{isThai ? 'โหมดบำรุงรักษา' : 'Maintenance mode'}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{isThai ? 'ค่าสาธารณะจาก /system/status' : 'Public value from /system/status'}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={cn('rounded-full px-2.5 py-1 text-xs font-bold', publicMaintenance ? 'bg-destructive/10 text-destructive' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300')}>{publicMaintenance === null ? '—' : String(publicMaintenance)}</span>
                <button type="button" role="switch" aria-checked={maintenanceMode} onClick={() => setMaintenanceMode((current) => !current)} className={cn('relative h-7 w-12 rounded-full transition', maintenanceMode ? 'bg-destructive' : 'bg-muted')}>
                  <span className={cn('absolute top-1 size-5 rounded-full bg-white shadow transition', maintenanceMode ? 'left-6' : 'left-1')} />
                </button>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="block text-sm font-semibold text-foreground">{isThai ? 'อายุ OTP (วินาที)' : 'OTP TTL (seconds)'}<input type="number" min="30" max="3600" value={otpTtl} onChange={(event) => setOtpTtl(event.target.value)} className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" /></label>
              <label className="block text-sm font-semibold text-foreground">{isThai ? 'ขนาดไฟล์อัปโหลดสูงสุด (MB)' : 'Maximum upload size (MB)'}<input type="number" min="1" max="1024" value={uploadSize} onChange={(event) => setUploadSize(event.target.value)} className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" /></label>
            </div>
            <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground disabled:opacity-60"><Save className="size-4" />{saving ? (isThai ? 'กำลังบันทึก…' : 'Saving…') : (isThai ? 'บันทึกค่าตั้งค่า' : 'Save settings')}</button>
          </form>
        )}
      </AdminPanel>
    </div>
  )
}
