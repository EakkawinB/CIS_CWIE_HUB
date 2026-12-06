'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Filter,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import {
  activateAdminUser,
  getAdminUsers,
  getB5ErrorMessage,
  getRbacMatrix,
  resetAdminUserOtp,
  suspendAdminUser,
  type AdminUserDto,
  type AdminUserStatus,
  type RbacRoleDto,
} from '@/src/services/phase2b-b5-api'

import {
  AdminEmptyModule,
  AdminFilterBar,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'
import type { AdminAuthUser } from './admin-types'

export function AdminUsersModule({ authUser }: { authUser: AdminAuthUser }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [subview, setSubview] = useState<'directory' | 'rbac'>('directory')
  const [users, setUsers] = useState<AdminUserDto[]>([])
  const [roles, setRoles] = useState<RbacRoleDto[]>([])
  const [search, setSearch] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState<AdminUserStatus | ''>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getAdminUsers({
        search,
        role,
        status: status || undefined,
        pageSize: 100,
      })
      setUsers(response.items)
    } catch (requestError) {
      setUsers([])
      setError(getB5ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language, role, search, status])

  const loadRbac = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getRbacMatrix()
      setRoles(response.roles)
    } catch (requestError) {
      setRoles([])
      setError(getB5ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [language])

  useEffect(() => {
    if (subview === 'directory') void loadUsers()
    else void loadRbac()
  }, [loadRbac, loadUsers, subview])

  const runAction = async (
    user: AdminUserDto,
    action: 'suspend' | 'activate' | 'reset'
  ) => {
    setBusyId(user.user_id)
    setFeedback(null)
    try {
      if (action === 'suspend') {
        await suspendAdminUser(user.user_id)
        setFeedback(isThai ? `ระงับบัญชี ${user.email} แล้ว` : `${user.email} was suspended.`)
      } else if (action === 'activate') {
        await activateAdminUser(user.user_id)
        setFeedback(isThai ? `เปิดใช้งานบัญชี ${user.email} แล้ว` : `${user.email} was activated.`)
      } else {
        await resetAdminUserOtp(user.user_id)
        setFeedback(isThai ? `ยกเลิก OTP ของ ${user.email} แล้ว` : `OTP was reset for ${user.email}.`)
      }
      await loadUsers()
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div id="admin-users-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'ผู้ใช้งานและสิทธิ์การเข้าถึง (RBAC)' : 'Users & Access (RBAC)'}
        description={
          isThai
            ? 'ค้นหา กรอง เปลี่ยนสถานะบัญชี และยกเลิก OTP จาก API ผู้ดูแลจริง'
            : 'Search, filter, suspend/activate accounts, and reset OTP through the live admin API.'
        }
        action={
          <button
            type="button"
            onClick={() => void (subview === 'directory' ? loadUsers() : loadRbac())}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground transition hover:bg-muted disabled:opacity-60"
          >
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      <div className="flex w-fit rounded-xl bg-muted p-1">
        {(['directory', 'rbac'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setSubview(item)}
            className={cn(
              'rounded-lg px-3 py-2 text-xs font-bold transition',
              subview === item
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {item === 'directory'
              ? isThai
                ? 'รายชื่อผู้ใช้'
                : 'User directory'
              : isThai
                ? 'ตารางสิทธิ์ RBAC'
                : 'RBAC matrix'}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary" role="status">
          {feedback}
        </div>
      ) : null}

      {subview === 'directory' ? (
        <div className="space-y-4">
          <AdminFilterBar>
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void loadUsers()
                }}
                placeholder={isThai ? 'ค้นหาอีเมลผู้ใช้' : 'Search user email'}
                className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="size-4 text-muted-foreground" />
              <select value={role} onChange={(event) => setRole(event.target.value)} className="h-10 rounded-xl border border-border bg-card px-3 text-xs font-semibold">
                <option value="">{isThai ? 'ทุกบทบาท' : 'All roles'}</option>
                {['admin', 'staff', 'advisor', 'mentor', 'student'].map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
              <select value={status} onChange={(event) => setStatus(event.target.value as AdminUserStatus | '')} className="h-10 rounded-xl border border-border bg-card px-3 text-xs font-semibold">
                <option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option>
                <option value="active">active</option>
                <option value="pending">pending</option>
                <option value="suspended">suspended</option>
              </select>
              <button type="button" onClick={() => void loadUsers()} className="h-10 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground">
                {isThai ? 'ค้นหา' : 'Search'}
              </button>
            </div>
          </AdminFilterBar>

          <AdminPanel>
            <AdminPanelTitle
              title={isThai ? 'รายชื่อบัญชีผู้ใช้' : 'User accounts'}
              description={`${users.length} ${isThai ? 'รายการจาก /admin/users' : 'records from /admin/users'}`}
            />
            {loading ? (
              <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-16 animate-pulse rounded-xl bg-muted/60" />)}</div>
            ) : users.length === 0 && !error ? (
              <AdminEmptyModule compact title={isThai ? 'ไม่มีบัญชีที่ตรงเงื่อนไข' : 'No matching accounts'} description={isThai ? 'ปรับคำค้นหาหรือตัวกรองแล้วลองใหม่' : 'Adjust the search or filters and try again.'} />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[860px] text-left text-xs">
                  <thead className="bg-muted/40 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">{isThai ? 'อีเมล' : 'Email'}</th>
                      <th className="px-4 py-3">{isThai ? 'บทบาท' : 'Role'}</th>
                      <th className="px-4 py-3">{isThai ? 'สถานะ' : 'Status'}</th>
                      <th className="px-4 py-3 text-right">{isThai ? 'การจัดการ' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {users.map((user) => {
                      const isSelf = String(authUser.profile_id) === user.user_id
                      return (
                        <tr key={user.user_id} className="bg-card hover:bg-muted/25">
                          <td className="px-4 py-4">
                            <p className="font-semibold text-foreground">{user.email}</p>
                            <p className="mt-1 font-mono text-[10px] text-muted-foreground">{user.user_id}</p>
                          </td>
                          <td className="px-4 py-4 font-medium capitalize">{user.user_role}</td>
                          <td className="px-4 py-4">
                            <span className={cn('rounded-full px-2.5 py-1 font-bold ring-1', user.status === 'active' ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300' : user.status === 'suspended' ? 'bg-destructive/10 text-destructive ring-destructive/20' : 'bg-amber-500/10 text-amber-700 ring-amber-600/20 dark:text-amber-300')}>
                              {user.status}
                            </span>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex justify-end gap-2">
                              {user.is_active ? (
                                <button type="button" disabled={busyId === user.user_id || isSelf} title={isSelf ? (isThai ? 'ห้ามระงับบัญชีตัวเอง' : 'Cannot suspend your own account') : undefined} onClick={() => void runAction(user, 'suspend')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-destructive/20 bg-destructive/5 px-2.5 text-xs font-bold text-destructive disabled:opacity-40">
                                  <UserX className="size-3.5" />{isThai ? 'ระงับ' : 'Suspend'}
                                </button>
                              ) : (
                                <button type="button" disabled={busyId === user.user_id} onClick={() => void runAction(user, 'activate')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-600/20 bg-emerald-500/10 px-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                  <UserCheck className="size-3.5" />{isThai ? 'เปิดใช้' : 'Activate'}
                                </button>
                              )}
                              <button type="button" disabled={busyId === user.user_id} onClick={() => void runAction(user, 'reset')} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-bold text-foreground">
                                <KeyRound className="size-3.5" />{isThai ? 'รีเซ็ต OTP' : 'Reset OTP'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </AdminPanel>
        </div>
      ) : (
        <AdminPanel>
          <AdminPanelTitle
            title={isThai ? 'ตารางสิทธิ์ตามบทบาท' : 'Role permissions matrix'}
            description={`${roles.length} ${isThai ? 'บทบาทจาก /admin/rbac-matrix' : 'roles from /admin/rbac-matrix'}`}
            action={<ShieldCheck className="size-5 text-primary" />}
          />
          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map((item) => <div key={item} className="h-28 animate-pulse rounded-xl bg-muted/60" />)}</div>
          ) : roles.length === 0 && !error ? (
            <AdminEmptyModule title={isThai ? 'ไม่มีข้อมูลตารางสิทธิ์' : 'No RBAC matrix data'} description={isThai ? 'ตารางสิทธิ์จะโหลดจาก API ผู้ดูแล' : 'The matrix will load from the live admin API.'} />
          ) : (
            <div className="space-y-4">
              {roles.map((item) => (
                <article key={item.role_name} className="rounded-2xl border border-border bg-background/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold capitalize text-foreground">{item.role_name}</h3>
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">{item.permissions.length}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {item.permissions.map((permission) => (
                      <span key={permission} className="rounded-lg bg-muted/55 px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">{permission}</span>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
        </AdminPanel>
      )}
    </div>
  )
}
