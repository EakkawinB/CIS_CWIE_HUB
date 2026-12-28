'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  Edit3,
  Filter,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  Send,
  Trash2,
} from 'lucide-react'

import {
  DashboardBadge,
  DashboardButton,
  DashboardDialog,
  DashboardInput,
  DashboardSelect,
  DashboardTextarea,
  LoadingState,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import {
  createAnnouncement,
  deleteAnnouncement,
  getAnnouncements,
  getB5ErrorMessage,
  updateAnnouncement,
  type AnnouncementDto,
  type AnnouncementPriority,
  type AnnouncementTarget,
} from '@/src/services/phase2b-b5-api'

import {
  AdminEmptyModule,
  AdminFilterBar,
  AdminModuleHeader,
  AdminPanel,
  AdminPanelTitle,
} from './admin-module-primitives'

const formatPriority = createEnumFormatter('announcementPriority')
const formatTarget = createEnumFormatter('announcementTarget')

type AnnouncementForm = {
  title_th: string
  title_en: string
  body_th: string
  body_en: string
  priority: AnnouncementPriority
  target: AnnouncementTarget
  is_active: boolean
}

const emptyForm: AnnouncementForm = {
  title_th: '',
  title_en: '',
  body_th: '',
  body_en: '',
  priority: 'normal',
  target: 'all',
  is_active: true,
}

export function AdminAnnouncementsModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [items, setItems] = useState<AnnouncementDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; message: string } | null>(null)
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<AnnouncementTarget | ''>('')
  const [priority, setPriority] = useState<AnnouncementPriority | ''>('')
  const [isActive, setIsActive] = useState<'' | 'true' | 'false'>('')
  const [form, setForm] = useState<AnnouncementForm>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<AnnouncementDto | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getAnnouncements({
        search,
        target: target || undefined,
        priority: priority || undefined,
        isActive: isActive === '' ? undefined : isActive === 'true',
        pageSize: 100,
      })
      setItems(response.items)
    } catch (requestError) {
      setItems([])
      setError(getB5ErrorMessage(requestError, language))
    } finally {
      setLoading(false)
    }
  }, [isActive, language, priority, search, target])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads announcements on mount; restructure when module 9 rebuilds this screen
    void load()
  }, [load])

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSubmitting(true)
    setFeedback(null)
    try {
      if (editingId) {
        await updateAnnouncement(editingId, form)
        dashboardToast(isThai ? 'อัปเดตประกาศเรียบร้อยแล้ว' : 'Announcement updated.')
      } else {
        await createAnnouncement(form)
        dashboardToast(isThai ? 'สร้างประกาศเรียบร้อยแล้ว' : 'Announcement created.')
      }
      resetForm()
      await load()
    } catch (requestError) {
      setFeedback({ tone: 'error', message: getB5ErrorMessage(requestError, language) })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (announcement: AnnouncementDto) => {
    setFeedback(null)
    try {
      await deleteAnnouncement(announcement.announcement_id)
      dashboardToast(isThai ? 'ลบประกาศเรียบร้อยแล้ว' : 'Announcement deleted.')
      if (editingId === announcement.announcement_id) resetForm()
      await load()
    } catch (requestError) {
      setFeedback({ tone: 'error', message: getB5ErrorMessage(requestError, language) })
    }
  }

  const editItem = (item: AnnouncementDto) => {
    setEditingId(item.announcement_id)
    setForm({
      title_th: item.title_th,
      title_en: item.title_en,
      body_th: item.body_th,
      body_en: item.body_en,
      priority: item.priority,
      target: item.target,
      is_active: item.is_active,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div id="admin-announcements-module" className="space-y-6">
      <AdminModuleHeader
        title={isThai ? 'ประกาศระบบและการแจ้งเตือน' : 'System Broadcasts & Announcements'}
        description={isThai ? 'สร้าง แก้ไข เปิด/ปิด และลบประกาศภาษาไทย/อังกฤษตามกลุ่มเป้าหมาย' : 'Create, edit, activate, and delete bilingual announcements by audience.'}
        action={
          <DashboardButton type="button" variant="outline" size="md" disabled={loading} onClick={() => void load()}>
            <RefreshCw className={loading ? 'size-4 animate-spin' : 'size-4'} />
            {isThai ? 'รีเฟรช' : 'Refresh'}
          </DashboardButton>
        }
      />

      {error ? <div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div> : null}
      {feedback ? (
        <div
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          aria-live={feedback.tone === 'error' ? 'assertive' : 'polite'}
          className={`rounded-lg border px-4 py-3 text-sm ${feedback.tone === 'error' ? 'border-destructive/20 bg-destructive/10 text-destructive' : 'border-success/20 bg-success/10 text-success'}`}
        >
          {feedback.message}
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(22rem,0.8fr)_minmax(0,1.2fr)]">
        <AdminPanel>
          <AdminPanelTitle
            title={editingId ? (isThai ? 'แก้ไขประกาศ' : 'Edit announcement') : (isThai ? 'สร้างประกาศ' : 'Create announcement')}
            description={isThai ? 'ข้อมูลภาษาไทยและอังกฤษต้องมีครบก่อนบันทึก' : 'Thai and English content is required before publishing.'}
            action={<Megaphone className="size-5 text-primary" />}
          />
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <DashboardInput
                label={isThai ? 'หัวข้อภาษาไทย' : 'Thai title'}
                value={form.title_th}
                onChange={(event) => setForm((current) => ({ ...current, title_th: event.target.value }))}
                maxLength={200}
                size="lg"
              />
              <DashboardInput
                label={isThai ? 'หัวข้อภาษาอังกฤษ' : 'English title'}
                value={form.title_en}
                onChange={(event) => setForm((current) => ({ ...current, title_en: event.target.value }))}
                maxLength={200}
                size="lg"
              />
            </div>
            <DashboardTextarea
              label={isThai ? 'เนื้อหาภาษาไทย' : 'Thai body'}
              value={form.body_th}
              onChange={(event) => setForm((current) => ({ ...current, body_th: event.target.value }))}
              maxLength={20000}
              rows={5}
            />
            <DashboardTextarea
              label={isThai ? 'เนื้อหาภาษาอังกฤษ' : 'English body'}
              value={form.body_en}
              onChange={(event) => setForm((current) => ({ ...current, body_en: event.target.value }))}
              maxLength={20000}
              rows={5}
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <DashboardSelect
                label={isThai ? 'กลุ่มเป้าหมาย' : 'Target'}
                value={form.target}
                onChange={(event) => setForm((current) => ({ ...current, target: event.target.value as AnnouncementTarget }))}
                size="lg"
              >
                {(['all', 'student', 'advisor', 'mentor', 'staff'] as const).map((item) => (
                  <option key={item} value={item}>{formatTarget(item, language)}</option>
                ))}
              </DashboardSelect>
              <DashboardSelect
                label={isThai ? 'ระดับความสำคัญ' : 'Priority'}
                value={form.priority}
                onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as AnnouncementPriority }))}
                size="lg"
              >
                {(['normal', 'important', 'critical'] as const).map((item) => (
                  <option key={item} value={item}>{formatPriority(item, language)}</option>
                ))}
              </DashboardSelect>
              <label className="flex h-10 items-center gap-2 self-end rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground">
                <input type="checkbox" checked={form.is_active} onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.checked }))} className="size-4 accent-primary" />
                {isThai ? 'เปิดใช้งาน' : 'Active'}
              </label>
            </div>
            <div className="flex gap-2">
              <DashboardButton type="submit" size="lg" disabled={submitting}>
                {editingId ? <Save className="size-4" /> : <Plus className="size-4" />}
                {submitting ? (isThai ? 'กำลังบันทึก…' : 'Saving…') : editingId ? (isThai ? 'บันทึกการแก้ไข' : 'Save changes') : (isThai ? 'สร้างประกาศ' : 'Create announcement')}
              </DashboardButton>
              {editingId ? (
                <DashboardButton type="button" variant="outline" size="lg" onClick={resetForm}>
                  {isThai ? 'ยกเลิก' : 'Cancel'}
                </DashboardButton>
              ) : null}
            </div>
          </form>
        </AdminPanel>

        <div className="space-y-4">
          <AdminFilterBar>
            <DashboardInput
              label={isThai ? 'ค้นหาประกาศ' : 'Search announcements'}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={isThai ? 'ค้นหาประกาศ' : 'Search announcements'}
              size="lg"
              className="md:max-w-sm"
            />
            <div className="flex flex-wrap items-end gap-2">
              <DashboardSelect
                label={isThai ? 'กลุ่มเป้าหมาย' : 'Target'}
                value={target}
                onChange={(event) => setTarget(event.target.value as AnnouncementTarget | '')}
                size="lg"
                className="min-w-36"
              >
                <option value="">{isThai ? 'ทุกกลุ่ม' : 'All targets'}</option>
                {(['all', 'student', 'advisor', 'mentor', 'staff'] as const).map((item) => (
                  <option key={item} value={item}>{formatTarget(item, language)}</option>
                ))}
              </DashboardSelect>
              <DashboardSelect
                label={isThai ? 'ระดับความสำคัญ' : 'Priority'}
                value={priority}
                onChange={(event) => setPriority(event.target.value as AnnouncementPriority | '')}
                size="lg"
                className="min-w-36"
              >
                <option value="">{isThai ? 'ทุกระดับ' : 'All priorities'}</option>
                {(['normal', 'important', 'critical'] as const).map((item) => (
                  <option key={item} value={item}>{formatPriority(item, language)}</option>
                ))}
              </DashboardSelect>
              <DashboardSelect
                label={isThai ? 'สถานะ' : 'Status'}
                value={isActive}
                onChange={(event) => setIsActive(event.target.value as '' | 'true' | 'false')}
                size="lg"
                className="min-w-36"
              >
                <option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option>
                <option value="true">{isThai ? 'เปิดใช้งาน' : 'Active'}</option>
                <option value="false">{isThai ? 'ปิดใช้งาน' : 'Inactive'}</option>
              </DashboardSelect>
              <DashboardButton type="button" size="lg" onClick={() => void load()}>
                <Filter className="size-4" />
                {isThai ? 'กรอง' : 'Filter'}
              </DashboardButton>
            </div>
          </AdminFilterBar>

          <AdminPanel>
            <AdminPanelTitle title={isThai ? 'ประกาศที่เผยแพร่' : 'Published announcements'} description={`${items.length} ${isThai ? 'รายการประกาศที่เผยแพร่' : 'published announcement records'}`} action={<Send className="size-5 text-primary" />} />
            {loading ? (
              <LoadingState
                variant="cards"
                size="md"
                tone="primary"
                label={isThai ? 'กำลังโหลดประกาศ' : 'Loading announcements'}
                skeleton="cards"
                rows={2}
                columns={3}
                className="min-h-[18rem]"
              />
            ) : items.length === 0 && !error ? (
              <AdminEmptyModule compact title={isThai ? 'ไม่มีประกาศ' : 'No announcements'} description={isThai ? 'สร้างประกาศจากแบบฟอร์มด้านซ้าย' : 'Create an announcement using the form beside this list.'} />
            ) : (
              <div className="space-y-4">
                {items.map((item) => (
                  <article key={item.announcement_id} className="rounded-lg border border-border bg-background p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap gap-2">
                          <DashboardBadge tone={item.priority === 'critical' ? 'destructive' : item.priority === 'important' ? 'warning' : 'primary'} label={formatPriority(item.priority, language)} />
                          <DashboardBadge tone="neutral" label={formatTarget(item.target, language)} />
                          {!item.is_active ? <DashboardBadge tone="neutral" label={isThai ? 'ปิดใช้งาน' : 'Inactive'} /> : null}
                        </div>
                        <h3 className="mt-3 font-semibold text-foreground">{isThai ? item.title_th : item.title_en}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{isThai ? item.title_en : item.title_th}</p>
                      </div>
                      <div className="flex gap-2">
                        <DashboardButton type="button" variant="outline" size="sm" aria-label={isThai ? `แก้ไข ${item.title_th}` : `Edit ${item.title_en}`} onClick={() => editItem(item)}>
                          <Edit3 className="size-4" />
                        </DashboardButton>
                        <DashboardButton type="button" variant="ghost" size="sm" aria-label={isThai ? `ลบ ${item.title_th}` : `Delete ${item.title_en}`} onClick={() => setDeleteTarget(item)} className="text-destructive">
                          <Trash2 className="size-4" />
                        </DashboardButton>
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{isThai ? item.body_th : item.body_en}</p>
                  </article>
                ))}
              </div>
            )}
          </AdminPanel>
        </div>
      </div>

      <DashboardDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        title={isThai ? 'ยืนยันการลบประกาศ' : 'Confirm announcement deletion'}
        description={
          deleteTarget
            ? isThai
              ? `ประกาศ “${deleteTarget.title_th}” จะถูกลบอย่างถาวรและไม่สามารถย้อนกลับได้`
              : `“${deleteTarget.title_en}” will be permanently deleted and cannot be restored.`
            : ''
        }
        closeLabel={isThai ? 'ปิด' : 'Close'}
        footer={
          <>
            <DashboardButton type="button" variant="outline" size="md" onClick={() => setDeleteTarget(null)}>
              {isThai ? 'ยกเลิก' : 'Cancel'}
            </DashboardButton>
            <DashboardButton type="button" variant="destructive" size="md" onClick={() => {
              if (!deleteTarget) return
              const target = deleteTarget
              setDeleteTarget(null)
              void handleDelete(target)
            }}>
              <Trash2 className="size-4" />
              {isThai ? 'ลบประกาศ' : 'Delete announcement'}
            </DashboardButton>
          </>
        }
      >
        {null}
      </DashboardDialog>
    </div>
  )
}
