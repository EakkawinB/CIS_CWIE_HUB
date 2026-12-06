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

import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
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
  const [feedback, setFeedback] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [target, setTarget] = useState<AnnouncementTarget | ''>('')
  const [priority, setPriority] = useState<AnnouncementPriority | ''>('')
  const [isActive, setIsActive] = useState<'' | 'true' | 'false'>('')
  const [form, setForm] = useState<AnnouncementForm>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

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
        setFeedback(isThai ? 'อัปเดตประกาศเรียบร้อยแล้ว' : 'Announcement updated.')
      } else {
        await createAnnouncement(form)
        setFeedback(isThai ? 'สร้างประกาศเรียบร้อยแล้ว' : 'Announcement created.')
      }
      resetForm()
      await load()
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (announcement: AnnouncementDto) => {
    const confirmed = window.confirm(
      isThai
        ? `ลบประกาศ “${announcement.title_th}” หรือไม่?`
        : `Delete announcement “${announcement.title_en}”?`
    )
    if (!confirmed) return
    setFeedback(null)
    try {
      await deleteAnnouncement(announcement.announcement_id)
      setFeedback(isThai ? 'ลบประกาศเรียบร้อยแล้ว' : 'Announcement deleted.')
      if (editingId === announcement.announcement_id) resetForm()
      await load()
    } catch (requestError) {
      setFeedback(getB5ErrorMessage(requestError, language))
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
          <button type="button" onClick={() => void load()} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-semibold disabled:opacity-60">
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />{isThai ? 'รีเฟรช' : 'Refresh'}
          </button>
        }
      />

      {error ? <div className="rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">{error}</div> : null}
      {feedback ? <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary" role="status">{feedback}</div> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(22rem,0.8fr)_minmax(0,1.2fr)]">
        <AdminPanel>
          <AdminPanelTitle
            title={editingId ? (isThai ? 'แก้ไขประกาศ' : 'Edit announcement') : (isThai ? 'สร้างประกาศ' : 'Create announcement')}
            description={isThai ? 'ข้อมูลภาษาไทยและอังกฤษต้องมีครบก่อนบันทึก' : 'Thai and English content is required before publishing.'}
            action={<Megaphone className="size-5 text-primary" />}
          />
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'หัวข้อภาษาไทย' : 'Thai title'}
                <input value={form.title_th} onChange={(event) => setForm((current) => ({ ...current, title_th: event.target.value }))} maxLength={200} className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'หัวข้อภาษาอังกฤษ' : 'English title'}
                <input value={form.title_en} onChange={(event) => setForm((current) => ({ ...current, title_en: event.target.value }))} maxLength={200} className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
              </label>
            </div>
            <label className="block text-sm font-semibold text-foreground">
              {isThai ? 'เนื้อหาภาษาไทย' : 'Thai body'}
              <textarea rows={5} value={form.body_th} onChange={(event) => setForm((current) => ({ ...current, body_th: event.target.value }))} maxLength={20000} className="mt-2 w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
            </label>
            <label className="block text-sm font-semibold text-foreground">
              {isThai ? 'เนื้อหาภาษาอังกฤษ' : 'English body'}
              <textarea rows={5} value={form.body_en} onChange={(event) => setForm((current) => ({ ...current, body_en: event.target.value }))} maxLength={20000} className="mt-2 w-full resize-none rounded-xl border border-border bg-card px-3 py-2 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'กลุ่มเป้าหมาย' : 'Target'}
                <select value={form.target} onChange={(event) => setForm((current) => ({ ...current, target: event.target.value as AnnouncementTarget }))} className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal">
                  {['all', 'student', 'advisor', 'mentor', 'staff'].map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-foreground">
                {isThai ? 'ระดับความสำคัญ' : 'Priority'}
                <select value={form.priority} onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as AnnouncementPriority }))} className="mt-2 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal">
                  {['normal', 'important', 'critical'].map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-semibold text-foreground">
                <input type="checkbox" checked={form.is_active} onChange={(event) => setForm((current) => ({ ...current, is_active: event.target.checked }))} className="size-4 accent-primary" />
                {isThai ? 'เปิดใช้งาน' : 'Active'}
              </label>
            </div>
            <div className="flex gap-2">
              <button type="submit" disabled={submitting} className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground disabled:opacity-60">
                {editingId ? <Save className="size-4" /> : <Plus className="size-4" />}
                {submitting ? (isThai ? 'กำลังบันทึก…' : 'Saving…') : editingId ? (isThai ? 'บันทึกการแก้ไข' : 'Save changes') : (isThai ? 'สร้างประกาศ' : 'Create announcement')}
              </button>
              {editingId ? <button type="button" onClick={resetForm} className="h-10 rounded-xl border border-border bg-card px-4 text-xs font-bold">{isThai ? 'ยกเลิก' : 'Cancel'}</button> : null}
            </div>
          </form>
        </AdminPanel>

        <div className="space-y-4">
          <AdminFilterBar>
            <div className="relative w-full md:w-80">
              <Filter className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={isThai ? 'ค้นหาประกาศ' : 'Search announcements'} className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm outline-none focus:border-primary" />
            </div>
            <div className="flex flex-wrap gap-2">
              <select value={target} onChange={(event) => setTarget(event.target.value as AnnouncementTarget | '')} className="h-10 rounded-xl border border-border bg-card px-3 text-xs"><option value="">{isThai ? 'ทุกกลุ่ม' : 'All targets'}</option>{['all', 'student', 'advisor', 'mentor', 'staff'].map((item) => <option key={item} value={item}>{item}</option>)}</select>
              <select value={priority} onChange={(event) => setPriority(event.target.value as AnnouncementPriority | '')} className="h-10 rounded-xl border border-border bg-card px-3 text-xs"><option value="">{isThai ? 'ทุกระดับ' : 'All priorities'}</option>{['normal', 'important', 'critical'].map((item) => <option key={item} value={item}>{item}</option>)}</select>
              <select value={isActive} onChange={(event) => setIsActive(event.target.value as '' | 'true' | 'false')} className="h-10 rounded-xl border border-border bg-card px-3 text-xs"><option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option><option value="true">active</option><option value="false">inactive</option></select>
              <button type="button" onClick={() => void load()} className="h-10 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground">{isThai ? 'กรอง' : 'Filter'}</button>
            </div>
          </AdminFilterBar>

          <AdminPanel>
            <AdminPanelTitle title={isThai ? 'ประกาศที่เผยแพร่' : 'Published announcements'} description={`${items.length} ${isThai ? 'รายการจาก /admin/announcements' : 'records from /admin/announcements'}`} action={<Send className="size-5 text-primary" />} />
            {loading ? <div className="space-y-3">{[0, 1].map((item) => <div key={item} className="h-36 animate-pulse rounded-xl bg-muted/60" />)}</div> : items.length === 0 && !error ? (
              <AdminEmptyModule compact title={isThai ? 'ไม่มีประกาศ' : 'No announcements'} description={isThai ? 'สร้างประกาศจากแบบฟอร์มด้านซ้าย' : 'Create an announcement using the form beside this list.'} />
            ) : (
              <div className="space-y-4">
                {items.map((item) => (
                  <article key={item.announcement_id} className="rounded-2xl border border-border bg-background/70 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap gap-2">
                          <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-bold ring-1', item.priority === 'critical' ? 'bg-destructive/10 text-destructive ring-destructive/20' : item.priority === 'important' ? 'bg-amber-500/10 text-amber-700 ring-amber-600/20 dark:text-amber-300' : 'bg-primary/10 text-primary ring-primary/20')}>{item.priority}</span>
                          <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold">{item.target}</span>
                          {!item.is_active ? <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-bold text-muted-foreground">inactive</span> : null}
                        </div>
                        <h3 className="mt-3 font-semibold text-foreground">{isThai ? item.title_th : item.title_en}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{isThai ? item.title_en : item.title_th}</p>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => editItem(item)} className="grid size-8 place-items-center rounded-lg border border-border bg-card" title={isThai ? 'แก้ไข' : 'Edit'}><Edit3 className="size-4" /></button>
                        <button type="button" onClick={() => void handleDelete(item)} className="grid size-8 place-items-center rounded-lg border border-destructive/20 bg-destructive/5 text-destructive" title={isThai ? 'ลบ' : 'Delete'}><Trash2 className="size-4" /></button>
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
    </div>
  )
}
