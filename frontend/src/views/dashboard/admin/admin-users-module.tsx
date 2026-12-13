'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  KeyRound,
  MoreHorizontal,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DataTable,
  DashboardDialog,
  DashboardInput,
  DashboardSelect,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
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

const formatUserStatus = createEnumFormatter('adminUserStatus')
const formatRole = createEnumFormatter('adminRole')

type PendingAction = {
  user: AdminUserDto
  action: 'suspend' | 'reset'
}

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
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads accounts on mount; restructure when module 2 rebuilds this screen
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
        dashboardToast(isThai ? `ระงับบัญชี ${user.email} แล้ว` : `${user.email} was suspended.`)
      } else if (action === 'activate') {
        await activateAdminUser(user.user_id)
        dashboardToast(isThai ? `เปิดใช้งานบัญชี ${user.email} แล้ว` : `${user.email} was activated.`)
      } else {
        await resetAdminUserOtp(user.user_id)
        dashboardToast(isThai ? `ยกเลิก OTP ของ ${user.email} แล้ว` : `OTP was reset for ${user.email}.`)
      }
      await loadUsers()
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    } finally {
      setBusyId(null)
    }
  }

  const confirmPendingAction = async () => {
    if (!pendingAction) return
    const { user, action } = pendingAction
    setPendingAction(null)
    await runAction(user, action)
  }

  const statusTone = (value: AdminUserStatus) =>
    value === 'active'
      ? 'success'
      : value === 'suspended'
        ? 'destructive'
        : 'warning'

  const actionsFor = (user: AdminUserDto, isSelf: boolean) => (
    <>
      {user.is_active ? (
        <DashboardButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={busyId === user.user_id || isSelf}
          title={isSelf ? (isThai ? 'ห้ามระงับบัญชีตัวเอง' : 'Cannot suspend your own account') : undefined}
          onClick={() => setPendingAction({ user, action: 'suspend' })}
          className="justify-start text-destructive"
        >
          <UserX className="size-4" />
          {isThai ? 'ระงับบัญชี' : 'Suspend account'}
        </DashboardButton>
      ) : (
        <DashboardButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={busyId === user.user_id}
          onClick={() => void runAction(user, 'activate')}
          className="justify-start text-success"
        >
          <UserCheck className="size-4" />
          {isThai ? 'เปิดใช้งาน' : 'Activate account'}
        </DashboardButton>
      )}
      <DashboardButton
        type="button"
        variant="ghost"
        size="sm"
        disabled={busyId === user.user_id}
        onClick={() => setPendingAction({ user, action: 'reset' })}
        className="justify-start"
      >
        <KeyRound className="size-4" />
        {isThai ? 'รีเซ็ต OTP' : 'Reset OTP'}
      </DashboardButton>
    </>
  )

  return (
    <div id="admin-users-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'ผู้ใช้งานและสิทธิ์การเข้าถึง (RBAC)' : 'Users & Access (RBAC)'}
        description={
          isThai
            ? 'ค้นหา กรอง เปลี่ยนสถานะบัญชี และยกเลิก OTP ของผู้ใช้'
            : 'Search, filter, suspend/activate accounts, and reset user OTP.'
        }
        action={
          <DashboardButton
            type="button"
            variant="outline"
            size="md"
            disabled={loading}
            onClick={() => void (subview === 'directory' ? loadUsers() : loadRbac())}
          >
            <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </DashboardButton>
        }
      />

      <div className="flex w-fit rounded-lg bg-muted p-1" role="tablist" aria-label={isThai ? 'มุมมองผู้ใช้' : 'User views'}>
        {(['directory', 'rbac'] as const).map((item) => (
          <DashboardButton
            key={item}
            type="button"
            variant="ghost"
            size="md"
            role="tab"
            aria-selected={subview === item}
            onClick={() => setSubview(item)}
            className={
              subview === item
                ? 'bg-card text-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }
          >
            {item === 'directory'
              ? isThai
                ? 'รายชื่อผู้ใช้'
                : 'User directory'
              : isThai
                ? 'ตารางสิทธิ์ RBAC'
                : 'RBAC matrix'}
          </DashboardButton>
        ))}
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}
      {feedback ? (
        <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {feedback}
        </div>
      ) : null}

      {subview === 'directory' ? (
        <div className="space-y-4">
          <AdminFilterBar>
            <DashboardInput
              label={isThai ? 'ค้นหาผู้ใช้' : 'Search users'}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void loadUsers()
              }}
              placeholder={isThai ? 'ค้นหาอีเมลผู้ใช้' : 'Search user email'}
              size="lg"
              className="md:max-w-sm"
            />
            <div className="flex flex-wrap items-end gap-2">
              <DashboardSelect
                label={isThai ? 'บทบาท' : 'Role'}
                value={role}
                onChange={(event) => setRole(event.target.value)}
                size="lg"
                className="min-w-36"
              >
                <option value="">{isThai ? 'ทุกบทบาท' : 'All roles'}</option>
                {['admin', 'staff', 'advisor', 'mentor', 'student'].map((item) => (
                  <option key={item} value={item}>{formatRole(item, language)}</option>
                ))}
              </DashboardSelect>
              <DashboardSelect
                label={isThai ? 'สถานะ' : 'Status'}
                value={status}
                onChange={(event) => setStatus(event.target.value as AdminUserStatus | '')}
                size="lg"
                className="min-w-36"
              >
                <option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option>
                {(['active', 'pending', 'suspended'] as const).map((item) => (
                  <option key={item} value={item}>{formatUserStatus(item, language)}</option>
                ))}
              </DashboardSelect>
              <DashboardButton type="button" size="lg" onClick={() => void loadUsers()}>
                {isThai ? 'ค้นหา' : 'Search'}
              </DashboardButton>
            </div>
          </AdminFilterBar>

          <AdminPanel>
            <AdminPanelTitle
              title={isThai ? 'รายชื่อบัญชีผู้ใช้' : 'User accounts'}
              description={`${users.length} ${isThai ? 'รายการผู้ใช้จากระบบจริง' : 'live user accounts'}`}
            />
            {loading ? (
              <LoadingState
                variant="table"
                size="md"
                tone="primary"
                label={isThai ? 'กำลังโหลดรายชื่อผู้ใช้' : 'Loading user accounts'}
                skeleton="table"
                rows={3}
                columns={4}
                className="min-h-[20rem]"
              />
            ) : users.length === 0 && !error ? (
              <AdminEmptyModule compact title={isThai ? 'ไม่มีบัญชีที่ตรงเงื่อนไข' : 'No matching accounts'} description={isThai ? 'ปรับคำค้นหาหรือตัวกรองแล้วลองใหม่' : 'Adjust the search or filters and try again.'} />
            ) : (
              <>
                <div className="hidden md:block">
                  <DataTable caption={isThai ? 'รายชื่อบัญชีผู้ใช้' : 'User accounts'}>
                    <thead className="bg-muted/40 text-xs font-bold text-muted-foreground">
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
                            </td>
                            <td className="px-4 py-4 font-medium">{formatRole(user.user_role, language)}</td>
                            <td className="px-4 py-4">
                              <DashboardBadge tone={statusTone(user.status)} label={formatUserStatus(user.status, language)} />
                            </td>
                            <td className="px-4 py-4 text-right">
                              <details className="relative inline-block text-left">
                                <summary className="flex h-8 cursor-pointer list-none items-center justify-center gap-1 rounded-lg border border-border bg-card px-2 text-xs font-semibold text-foreground hover:bg-muted">
                                  <MoreHorizontal className="size-4" />
                                  <span className="sr-only">{isThai ? 'เปิดการจัดการบัญชี' : 'Open account actions'}</span>
                                </summary>
                                <div className="absolute right-0 z-20 mt-1 min-w-48 rounded-lg border border-border bg-card p-1 shadow-lg">
                                  {actionsFor(user, isSelf)}
                                </div>
                              </details>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </DataTable>
                </div>

                <div className="grid gap-3 md:hidden">
                  {users.map((user) => {
                    const isSelf = String(authUser.profile_id) === user.user_id
                    return (
                      <article key={user.user_id} className="rounded-lg border border-border bg-card p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-all font-semibold text-foreground">{user.email}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{formatRole(user.user_role, language)}</p>
                          </div>
                          <DashboardBadge tone={statusTone(user.status)} label={formatUserStatus(user.status, language)} />
                        </div>
                        <details className="relative mt-4">
                          <summary className="flex h-9 cursor-pointer list-none items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground">
                            <MoreHorizontal className="size-4" />
                            {isThai ? 'การจัดการบัญชี' : 'Account actions'}
                          </summary>
                          <div className="mt-2 grid gap-1">
                            {actionsFor(user, isSelf)}
                          </div>
                        </details>
                      </article>
                    )
                  })}
                </div>
              </>
            )}
          </AdminPanel>
        </div>
      ) : (
        <AdminPanel>
          <AdminPanelTitle
            title={isThai ? 'ตารางสิทธิ์ตามบทบาท' : 'Role permissions matrix'}
            description={`${roles.length} ${isThai ? 'บทบาทจากตารางสิทธิ์จริง' : 'live permission roles'}`}
            action={<ShieldCheck className="size-5 text-primary" />}
          />
          {loading ? (
            <LoadingState
              variant="table"
              size="md"
              tone="primary"
              label={isThai ? 'กำลังโหลดตารางสิทธิ์' : 'Loading permission matrix'}
              skeleton="table"
              rows={3}
              columns={3}
              className="min-h-[20rem]"
            />
          ) : roles.length === 0 && !error ? (
            <AdminEmptyModule title={isThai ? 'ไม่มีข้อมูลตารางสิทธิ์' : 'No RBAC matrix data'} description={isThai ? 'ตารางสิทธิ์จะแสดงเมื่อมีข้อมูล' : 'The permission matrix will appear when available.'} />
          ) : (
            <div className="space-y-3">
              {roles.map((item) => (
                <details key={item.role_name} className="rounded-lg border border-border bg-background">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4">
                    <span className="font-semibold text-foreground">{formatRole(item.role_name, language)}</span>
                    <DashboardBadge tone="primary" label={String(item.permissions.length)} />
                  </summary>
                  <div className="grid gap-2 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-3">
                    {item.permissions.map((permission) => (
                      <span key={permission} className="break-all rounded-lg bg-muted/55 px-3 py-2 font-mono text-xs text-muted-foreground">{permission}</span>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </AdminPanel>
      )}

      <DashboardDialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null)
        }}
        title={
          pendingAction?.action === 'suspend'
            ? isThai
              ? 'ยืนยันการระงับบัญชี'
              : 'Confirm account suspension'
            : isThai
              ? 'ยืนยันการรีเซ็ต OTP'
              : 'Confirm OTP reset'
        }
        description={
          pendingAction?.action === 'suspend'
            ? isThai
              ? `บัญชี ${pendingAction.user.email} จะถูกระงับและเข้าใช้งานระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง`
              : `${pendingAction.user.email} will be suspended and unable to access the system until reactivated.`
            : isThai
              ? `OTP ปัจจุบันของ ${pendingAction?.user.email} จะถูกยกเลิกและผู้ใช้ต้องขอรหัสใหม่`
              : `The current OTP for ${pendingAction?.user.email} will be invalidated and the user must request a new code.`
        }
        closeLabel={isThai ? 'ปิด' : 'Close'}
        footer={
          <>
            <DashboardButton type="button" variant="outline" size="md" onClick={() => setPendingAction(null)}>
              {isThai ? 'ยกเลิก' : 'Cancel'}
            </DashboardButton>
            <DashboardButton type="button" variant="destructive" size="md" onClick={() => void confirmPendingAction()}>
              {pendingAction?.action === 'suspend'
                ? isThai
                  ? 'ระงับบัญชี'
                  : 'Suspend account'
                : isThai
                  ? 'รีเซ็ต OTP'
                  : 'Reset OTP'}
            </DashboardButton>
          </>
        }
      >
        {null}
      </DashboardDialog>
    </div>
  )
}
