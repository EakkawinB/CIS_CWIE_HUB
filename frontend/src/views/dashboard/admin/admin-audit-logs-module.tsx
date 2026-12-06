'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, Filter, RefreshCw, Search, ShieldAlert } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  downloadAuditCsv,
  getAuditLogs,
  getB5ErrorMessage,
  type AuditLogDto,
} from '@/src/services/phase2b-b5-api'

import {
  AdminEmptyModule,
  AdminFilterBar,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'

export function AdminAuditLogsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [items, setItems] = useState<AuditLogDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [actionCode, setActionCode] = useState('')
  const [status, setStatus] = useState<'' | 'success' | 'failure'>('')
  const [targetType, setTargetType] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const query = {
    actionCode: actionCode || undefined,
    status: status || undefined,
    targetType: targetType || undefined,
    fromDate: fromDate ? new Date(fromDate).toISOString() : undefined,
    toDate: toDate ? new Date(toDate).toISOString() : undefined,
  }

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
  }, [language, query.actionCode, query.fromDate, query.status, query.targetType, query.toDate])

  useEffect(() => {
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
      setFeedback(isThai ? 'ส่งออก CSV สำเร็จ' : 'CSV export completed.')
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    }
  }

  return (
    <div id="admin-audit-logs-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'บันทึกประวัติความปลอดภัยและการใช้งาน' : 'Security Audit Trail & Telemetry'}
        description={isThai ? 'ค้นหา กรอง และส่งออก CSV จาก /admin/audit-logs' : 'Search, filter, and export live audit records from /admin/audit-logs.'}
        action={
          <button type="button" onClick={() => void exportCsv()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted">
            <Download className="size-4" />{isThai ? 'ส่งออก CSV' : 'Export CSV'}
          </button>
        }
      />

      <AdminFilterBar>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input value={actionCode} onChange={(event) => setActionCode(event.target.value)} placeholder={isThai ? 'action code เช่น admin.user.suspend' : 'Action code e.g. admin.user.suspend'} className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="size-4 text-muted-foreground" />
          <select value={targetType} onChange={(event) => setTargetType(event.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-xs"><option value="">{isThai ? 'ทุก target type' : 'All target types'}</option>{['user', 'announcement', 'backup_snapshot', 'system_settings'].map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <select value={status} onChange={(event) => setStatus(event.target.value as '' | 'success' | 'failure')} className="h-10 rounded-xl border border-border bg-card px-3 text-xs"><option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option><option value="success">success</option><option value="failure">failure</option></select>
          <input type="datetime-local" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-xs" title={isThai ? 'ตั้งแต่' : 'From'} />
          <input type="datetime-local" value={toDate} onChange={(event) => setToDate(event.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-xs" title={isThai ? 'ถึง' : 'To'} />
          <button type="button" onClick={() => void load()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground"><RefreshCw className={cn('size-4', loading && 'animate-spin')} />{isThai ? 'กรอง' : 'Filter'}</button>
        </div>
      </AdminFilterBar>

      {error ? <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</div> : null}
      {feedback ? <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary" role="status">{feedback}</div> : null}

      <AdminPanel>
        <AdminPanelTitle title={isThai ? 'รายการเหตุการณ์' : 'Event records'} description={`${items.length} ${isThai ? 'รายการจาก /admin/audit-logs' : 'records from /admin/audit-logs'}`} action={<ShieldAlert className="size-5 text-primary" />} />
        {loading ? <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-16 animate-pulse rounded-xl bg-muted/60" />)}</div> : items.length === 0 && !error ? (
          <AdminEmptyModule compact title={isThai ? 'ไม่มี audit record' : 'No audit records'} description={isThai ? 'ปรับตัวกรองหรือรอเหตุการณ์จากระบบ' : 'Adjust the filters or wait for new system activity.'} />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">{isThai ? 'เวลา' : 'Time'}</th>
                  <th className="px-4 py-3">{isThai ? 'ผู้ใช้ / บทบาท' : 'Actor / role'}</th>
                  <th className="px-4 py-3">{isThai ? 'การกระทำ' : 'Action'}</th>
                  <th className="px-4 py-3">{isThai ? 'เป้าหมาย' : 'Target'}</th>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th>
                  <th className="px-4 py-3">{isThai ? 'รายละเอียด' : 'Details'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((item) => (
                  <tr key={item.audit_id} className="bg-card align-top hover:bg-muted/25">
                    <td className="whitespace-nowrap px-4 py-4 text-muted-foreground">{new Date(item.created_at).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB')}</td>
                    <td className="px-4 py-4"><p className="font-mono text-[10px] text-foreground">{item.actor_user_id ?? '—'}</p><p className="mt-1 text-muted-foreground">{item.actor_role ?? '—'}</p></td>
                    <td className="px-4 py-4 font-mono text-[11px] font-semibold">{item.action_code}</td>
                    <td className="px-4 py-4"><p>{item.target_type ?? '—'}</p><p className="mt-1 max-w-40 truncate font-mono text-[10px] text-muted-foreground">{item.target_id ?? '—'}</p></td>
                    <td className="px-4 py-4 font-mono text-[10px] text-muted-foreground">{item.ip ?? '—'}</td>
                    <td className="px-4 py-4"><span className={cn('rounded-full px-2.5 py-1 font-bold ring-1', item.status === 'success' ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300' : 'bg-destructive/10 text-destructive ring-destructive/20')}>{item.status}</span></td>
                    <td className="max-w-xs px-4 py-4"><code className="block max-h-20 overflow-auto whitespace-pre-wrap break-all text-[10px] text-muted-foreground">{item.details ? JSON.stringify(item.details) : '—'}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminPanel>
    </div>
  )
}
