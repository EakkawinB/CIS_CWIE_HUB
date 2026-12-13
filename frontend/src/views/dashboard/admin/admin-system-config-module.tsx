'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertTriangle, RefreshCw, Save, ServerCog } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardInput,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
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
  const [otpError, setOtpError] = useState<string | undefined>()
  const [uploadError, setUploadError] = useState<string | undefined>()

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads system settings on mount; restructure when module 10 rebuilds this screen
    void load()
  }, [load])

  const validate = () => {
    const parsedOtp = Number(otpTtl)
    const parsedUpload = Number(uploadSize)
    const nextOtpError = !Number.isFinite(parsedOtp) || parsedOtp < 30 || parsedOtp > 3600
      ? isThai
        ? 'ต้องอยู่ระหว่าง 30–3600 วินาที'
        : 'Enter a value between 30 and 3600 seconds.'
      : undefined
    const nextUploadError = !Number.isFinite(parsedUpload) || parsedUpload < 1 || parsedUpload > 1024
      ? isThai
        ? 'ต้องอยู่ระหว่าง 1–1024 MB'
        : 'Enter a value between 1 and 1024 MB.'
      : undefined
    setOtpError(nextOtpError)
    setUploadError(nextUploadError)
    return !nextOtpError && !nextUploadError
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFeedback(null)
    if (!validate()) return
    setSaving(true)
    try {
      const updated = await updateSystemSettings({
        maintenance_mode: maintenanceMode,
        otp_ttl_seconds: Number(otpTtl),
        max_upload_size_mb: Number(uploadSize),
      })
      setSettings(updated)
      setPublicMaintenance(updated.maintenance_mode)
      dashboardToast(isThai ? 'บันทึกค่าแล้ว แต่ยังไม่มีผลกับระบบที่ทำงานอยู่' : 'Settings saved. They are not yet applied to the running system.')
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
        description={isThai ? 'อ่านและบันทึกค่าระบบ พร้อมแสดงสถานะสาธารณะจากระบบจริง' : 'Read and save system values with live public status.'}
        action={
          <DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void load()}>
            <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </DashboardButton>
        }
      />

      <div className="flex flex-col gap-4 rounded-lg border border-warning/30 bg-warning/5 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-card text-warning ring-1 ring-warning/20">
            <AlertTriangle className="size-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-foreground">{isThai ? 'ค่าเหล่านี้ถูกจัดเก็บเท่านั้น' : 'These settings are stored only'}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{isThai ? 'ค่าโหมดบำรุงรักษา อายุ OTP และขนาดไฟล์อัปโหลดถูกบันทึกไว้ แต่ยังไม่มีผลกับระบบที่ทำงานอยู่' : 'Maintenance mode, OTP lifetime, and upload size are saved but not yet applied to the running system.'}</p>
          </div>
        </div>
        <DashboardBadge tone="warning" label={isThai ? 'จัดเก็บเท่านั้น' : 'Stored only'} />
      </div>

      {error ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{feedback}</div> : null}

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'ค่าระบบที่จัดเก็บ' : 'Stored system values'} description={settings?.updated_at ? `${isThai ? 'อัปเดตเมื่อ' : 'Updated at'} ${new Date(settings.updated_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}` : (isThai ? 'รอข้อมูลเพิ่มเติม' : 'Awaiting information')} action={<ServerCog className="size-5 text-primary" />} />
        {loading ? (
          <LoadingState
            variant="panel"
            size="md"
            tone="primary"
            label={isThai ? 'กำลังโหลดค่าตั้งค่าระบบ' : 'Loading system settings'}
            skeleton="panel"
            className="min-h-[16rem]"
          />
        ) : (
          <form onSubmit={(event) => void save(event)} className="space-y-5">
            <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/50 p-4">
              <div>
                <p className="text-sm font-bold text-foreground">{isThai ? 'โหมดบำรุงรักษา' : 'Maintenance mode'}</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{isThai ? 'ค่าสาธารณะจากระบบจริง' : 'Live public value'}</p>
              </div>
              <div className="flex items-center gap-3">
                <DashboardBadge tone={publicMaintenance ? 'destructive' : 'success'} label={publicMaintenance === null ? '—' : publicMaintenance ? (isThai ? 'เปิดอยู่' : 'On') : (isThai ? 'ปิดอยู่' : 'Off')} />
                <button
                  type="button"
                  role="switch"
                  aria-checked={maintenanceMode}
                  aria-label={isThai ? 'โหมดบำรุงรักษา' : 'Maintenance mode'}
                  onClick={() => setMaintenanceMode((current) => !current)}
                  className={`dashboard-motion relative h-7 w-12 rounded-full transition ${maintenanceMode ? 'bg-destructive' : 'bg-muted'}`}
                >
                  <span className={`absolute top-1 size-5 rounded-full bg-background shadow transition ${maintenanceMode ? 'left-6' : 'left-1'}`} />
                </button>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <DashboardInput
                label={isThai ? 'อายุ OTP (วินาที)' : 'OTP TTL (seconds)'}
                type="number"
                min={30}
                max={3600}
                value={otpTtl}
                onChange={(event) => setOtpTtl(event.target.value)}
                error={otpError}
                hint={isThai ? 'ช่วงที่ระบบรองรับ: 30–3600 วินาที' : 'Supported range: 30–3600 seconds.'}
                size="lg"
              />
              <DashboardInput
                label={isThai ? 'ขนาดไฟล์อัปโหลดสูงสุด (MB)' : 'Maximum upload size (MB)'}
                type="number"
                min={1}
                max={1024}
                value={uploadSize}
                onChange={(event) => setUploadSize(event.target.value)}
                error={uploadError}
                hint={isThai ? 'ช่วงที่ระบบรองรับ: 1–1024 MB' : 'Supported range: 1–1024 MB.'}
                size="lg"
              />
            </div>
            <DashboardButton type="submit" size="lg" disabled={saving}>
              <Save className="size-4" />
              {saving ? (isThai ? 'กำลังบันทึก…' : 'Saving…') : (isThai ? 'บันทึกค่าตั้งค่า' : 'Save settings')}
            </DashboardButton>
          </form>
        )}
      </AdminPanel>
    </div>
  )
}
