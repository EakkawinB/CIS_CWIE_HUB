'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronDown, Download, Filter, RefreshCw, ShieldAlert } from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DataTable,
  DashboardInput,
  DashboardSelect,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import {
  downloadAuditCsv,
  getAuditLogs,
  getB5ErrorMessage,
  type AuditLogDto,
} from '@/src/services/phase2b-b5-api'

import {
  AdminEmptyModule,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'

const formatAuditStatus = createEnumFormatter('auditStatus')

const TARGET_TYPES: Record<string, [string, string]> = {
  user: ['ผู้ใช้', 'User'],
  announcement: ['ประกาศ', 'Announcement'],
  backup_snapshot: ['ชุดสำรองข้อมูล', 'Backup'],
  system_settings: ['การตั้งค่าระบบ', 'System settings'],
}

function targetTypeLabel(value: string, isThai: boolean) {
  const label = TARGET_TYPES[value]
  return label ? label[isThai ? 0 : 1] : value
}

const formatRole = createEnumFormatter('adminRole')

export function AdminAuditLogsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [items, setItems] = useState<AuditLogDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [actionCode, setActionCode] = useState('')
  const [status, setStatus] = useState<'' | 'success' | 'failure'>('')
  const [targetType, setTargetType] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const query = useMemo(() => ({
    actionCode: actionCode || undefined,
    status: status || undefined,
    targetType: targetType || undefined,
    fromDate: fromDate ? new Date(fromDate).toISOString() : undefined,
    toDate: toDate ? new Date(toDate).toISOString() : undefined,
  }), [actionCode, status, targetType, fromDate, toDate])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getAuditLogs({ ...query, pageSize: 100 })
      setItems(response.items)
    } catch (requestError) {
      setItems([])
      setError(getB5ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language, query])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads audit logs on mount; restructure when module 10 rebuilds this screen
    void load()
  }, [load])

  const exportCsv = async () => {
    setFeedback(null)
    try {
      const blob = await downloadAuditCsv(query)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'audit_logs.csv'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(url)
      dashboardToast(isThai ? 'ส่งออก CSV สำเร็จ' : 'CSV export completed.')
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    }
  }

  const activeFilterCount = [actionCode, status, targetType, fromDate, toDate].filter(Boolean).length

  return (
    <div id="admin-audit-logs-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'บันทึกประวัติความปลอดภัยและการใช้งาน' : 'Security Audit Trail & Telemetry'}
        description={isThai ? 'ค้นหา กรอง และส่งออก CSV จากบันทึกการใช้งานจริง' : 'Search, filter, and export live usage records.'}
        action={
          <div className="flex flex-wrap gap-2">
            <DashboardButton type="button" variant="outline" size="md" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen}>
              <Filter className="size-4" />
              {isThai ? 'ตัวกรอง' : 'Filters'}
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
              <ChevronDown className={filtersOpen ? 'size-4 rotate-180' : 'size-4'} />
            </DashboardButton>
            <DashboardButton type="button" variant="outline" size="md" onClick={() => void exportCsv()}>
              <Download className="size-4" />
              {isThai ? 'ส่งออก CSV' : 'Export CSV'}
            </DashboardButton>
          </div>
        }
      />

      {filtersOpen ? (
        <div className="grid gap-4 rounded-lg border border-border bg-card p-4 md:grid-cols-2 xl:grid-cols-5">
          <DashboardInput
            label={isThai ? 'รหัสการกระทำ' : 'Action code'}
            value={actionCode}
            onChange={(event) => setActionCode(event.target.value)}
            placeholder={isThai ? 'เช่น admin.user.suspend' : 'e.g. admin.user.suspend'}
            size="lg"
            className="md:col-span-2 xl:col-span-1"
          />
          <DashboardSelect
            label={isThai ? 'ประเภทเป้าหมาย' : 'Target type'}
            value={targetType}
            onChange={(event) => setTargetType(event.target.value)}
            size="lg"
          >
            <option value="">{isThai ? 'ทุกประเภท' : 'All target types'}</option>
            {['user', 'announcement', 'backup_snapshot', 'system_settings'].map((item) => (
              <option key={item} value={item}>{targetTypeLabel(item, isThai)}</option>
            ))}
          </DashboardSelect>
          <DashboardSelect
            label={isThai ? 'สถานะ' : 'Status'}
            value={status}
            onChange={(event) => setStatus(event.target.value as '' | 'success' | 'failure')}
            size="lg"
          >
            <option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option>
            <option value="success">{formatAuditStatus('success', language)}</option>
            <option value="failure">{formatAuditStatus('failure', language)}</option>
          </DashboardSelect>
          <DashboardInput
            label={isThai ? 'ตั้งแต่' : 'From'}
            type="datetime-local"
            value={fromDate}
            onChange={(event) => setFromDate(event.target.value)}
            size="lg"
          />
          <DashboardInput
            label={isThai ? 'ถึง' : 'To'}
            type="datetime-local"
            value={toDate}
            onChange={(event) => setToDate(event.target.value)}
            size="lg"
          />
          <div className="md:col-span-2 xl:col-span-5">
            <DashboardButton type="button" size="lg" onClick={() => void load()}>
              <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
              {isThai ? 'ใช้ตัวกรอง' : 'Apply filters'}
            </DashboardButton>
          </div>
        </div>
      ) : null}

      {error ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{feedback}</div> : null}

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'รายการเหตุการณ์' : 'Event records'} description={`${items.length} ${isThai ? 'รายการเหตุการณ์จากบันทึกการใช้งานจริง' : 'live usage events'}`} action={<ShieldAlert className="size-5 text-primary" />} />
        {loading ? (
          <LoadingState
            variant="table"
            size="md"
            tone="primary"
            label={isThai ? 'กำลังโหลดบันทึกการใช้งาน' : 'Loading audit logs'}
            skeleton="table"
            rows={3}
            columns={6}
            className="min-h-[20rem]"
          />
        ) : items.length === 0 && !error ? (
          <AdminEmptyModule compact title={isThai ? 'ไม่มีบันทึกประวัติ' : 'No audit records'} description={isThai ? 'ปรับตัวกรองหรือรอเหตุการณ์จากระบบ' : 'Adjust the filters or wait for new system activity.'} />
        ) : (
          <>
            <p className="mb-3 text-xs text-muted-foreground md:hidden">
              {isThai ? 'เลื่อนตารางแนวนอนเพื่อดูข้อมูลทั้งหมด' : 'Scroll the table horizontally to view all fields.'}
            </p>
            <div className="hidden md:block">
              <DataTable caption={isThai ? 'รายการเหตุการณ์' : 'Audit events'} stickyHeader>
            <thead className="bg-muted/40 text-xs font-bold text-muted-foreground">
              <tr>
                <th className="px-4 py-3">{isThai ? 'เวลา' : 'Time'}</th>
                <th className="px-4 py-3">{isThai ? 'ผู้ใช้ / บทบาท' : 'Actor / role'}</th>
                <th className="px-4 py-3">{isThai ? 'การกระทำ' : 'Action'}</th>
                <th className="px-4 py-3">{isThai ? 'เป้าหมาย' : 'Target'}</th>
                <th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th>
                <th className="px-4 py-3">{isThai ? 'รายละเอียด' : 'Details'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((item) => (
                <tr key={item.audit_id} className="bg-card align-top hover:bg-muted/25">
                  <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">{new Date(item.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}</td>
                  <td className="px-4 py-4">
                    <p className="break-all font-mono text-xs text-foreground">{item.actor_user_id ? item.actor_user_id.slice(0, 8) : '—'}</p>
                    <p className="mt-1 text-muted-foreground">{item.actor_role ? formatRole(item.actor_role, language) : '—'}</p>
                  </td>
                  <td className="px-4 py-4 font-mono text-xs font-semibold">{item.action_code}</td>
                  <td className="px-4 py-4">
                    <p>{item.target_type ?? '—'}</p>
                    <p className="mt-1 max-w-40 truncate font-mono text-xs text-muted-foreground">{item.target_id ? item.target_id.slice(0, 8) : '—'}</p>
                  </td>
                  <td className="px-4 py-4">
                    <DashboardBadge tone={item.status === 'success' ? 'success' : 'destructive'} label={formatAuditStatus(item.status, language)} />
                  </td>
                  <td className="max-w-xs px-4 py-4 text-sm text-muted-foreground">
                    {item.details ? `${Object.keys(item.details).length} ${isThai ? 'รายการข้อมูล' : 'recorded fields'}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
              </DataTable>
            </div>
            <div className="grid gap-3 md:hidden">
              {items.map((item) => (
                <article key={item.audit_id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{item.action_code}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}</p>
                    </div>
                    <DashboardBadge tone={item.status === 'success' ? 'success' : 'destructive'} label={formatAuditStatus(item.status, language)} />
                  </div>
                  <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                    <div><dt className="font-semibold text-muted-foreground">{isThai ? 'ผู้ใช้ / บทบาท' : 'Actor / role'}</dt><dd className="mt-1 break-words text-foreground">{item.actor_user_id ? item.actor_user_id.slice(0, 8) : '—'}{item.actor_role ? ` · ${formatRole(item.actor_role, language)}` : ''}</dd></div>
                    <div><dt className="font-semibold text-muted-foreground">{isThai ? 'เป้าหมาย' : 'Target'}</dt><dd className="mt-1 break-words text-foreground">{item.target_type ?? '—'}{item.target_id ? ` · ${item.target_id.slice(0, 8)}` : ''}</dd></div>
                    <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">{isThai ? 'รายละเอียด' : 'Details'}</dt><dd className="mt-1 break-words text-foreground">{item.details ? `${Object.keys(item.details).length} ${isThai ? 'รายการข้อมูล' : 'recorded fields'}` : '—'}</dd></div>
                  </dl>
                </article>
              ))}
            </div>
          </>
        )}
      </AdminPanel>
    </div>
  )
}
