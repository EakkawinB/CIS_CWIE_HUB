'use client'

// The documents Department staff ask students for (R12, R38). Not drawn in docs/ui-guide.html.
import { useState } from 'react'
import { Plus } from 'lucide-react'

import { DashboardDialog } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { cn } from '@/lib/utils'
import type { DocumentKind, DocumentTypeDto } from '@/src/services/api'

import { ApplicationBadge } from '../application-badge'
import { FilePick, LoadNotice } from '../document-tools'
import { field, filled, outline, table } from './guide-styles'

const TEXT = {
  th: {
    title: 'ชนิดเอกสาร',
    add: 'เพิ่มชนิดเอกสาร',
    name: 'ชื่อเอกสาร',
    description: 'คำอธิบาย',
    kind: 'ชนิด',
    kinds: { upload: 'นักศึกษาส่ง', template: 'แม่แบบให้ดาวน์โหลด' },
    required: 'บังคับ',
    requiredHint: 'ต้องอนุมัติก่อนจึงยืนยันที่ฝึกได้',
    optional: 'ไม่บังคับ',
    template: 'ไฟล์แม่แบบ',
    templateHint: (mb: number) => `PDF, DOCX หรือ XLSX ไม่เกิน ${mb} MB`,
    removeTemplate: 'เอาแม่แบบออก',
    status: 'สถานะ',
    active: 'ใช้งาน',
    off: 'ปิดใช้',
    actions: 'การดำเนินการ',
    edit: 'แก้ไข',
    noRequired: 'ยังไม่มีเอกสารบังคับ นักศึกษาจะยืนยันที่ฝึกไม่ได้จนกว่าจะมีอย่างน้อย 1 ชนิด',
    empty: 'ยังไม่มีชนิดเอกสาร',
    addTitle: 'เพิ่มชนิดเอกสาร',
    editTitle: (name: string) => `แก้ไข ${name}`,
    save: 'บันทึก',
    cancel: 'กลับ',
    close: 'ปิด',
  },
  en: {
    title: 'Document types',
    add: 'Add a document type',
    name: 'Name',
    description: 'Description',
    kind: 'Kind',
    kinds: { upload: 'Students hand in', template: 'Template to download' },
    required: 'Required',
    requiredHint: 'Must be approved before a placement can be confirmed',
    optional: 'Optional',
    template: 'Template file',
    templateHint: (mb: number) => `PDF, DOCX or XLSX, up to ${mb} MB`,
    removeTemplate: 'Remove the template',
    status: 'Status',
    active: 'In use',
    off: 'Off',
    actions: 'Actions',
    edit: 'Edit',
    noRequired: 'No document is required yet, so no student can confirm a placement until at least one is.',
    empty: 'No document types yet',
    addTitle: 'Add a document type',
    editTitle: (name: string) => `Edit ${name}`,
    save: 'Save',
    cancel: 'Go back',
    close: 'Close',
  },
}

export type DocumentTypeForm = {
  name: string
  description: string
  kind: DocumentKind
  is_required: boolean
  is_active: boolean
  file: File | null
  removeTemplate: boolean
}

const blank: DocumentTypeForm = { name: '', description: '', kind: 'upload', is_required: false, is_active: true, file: null, removeTemplate: false }

/** `saved` is the type as far as it got, so that a second save changes it instead of adding it again. */
export type SaveRefusal = { error: string; saved?: DocumentTypeDto }

export function StaffDocumentTypes({
  types,
  failed,
  maxMb,
  onRetry,
  onSave,
}: {
  /** null while the list is loading */
  types: DocumentTypeDto[] | null
  failed: boolean
  maxMb: number
  onRetry: () => void
  /** `current` null = a new type */
  onSave: (current: DocumentTypeDto | null, form: DocumentTypeForm) => Promise<SaveRefusal | null>
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const [editing, setEditing] = useState<{ current: DocumentTypeDto | null; form: DocumentTypeForm } | null>(null)
  const [saving, setSaving] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  const close = () => {
    setEditing(null)
    setRefused(null)
  }
  const save = async () => {
    if (!editing) return
    setSaving(true)
    setRefused(null)
    const refusal = await onSave(editing.current, editing.form)
    setSaving(false)
    if (!refusal) return close()
    setRefused(refusal.error)
    if (refusal.saved) setEditing({ current: refusal.saved, form: editing.form })
  }
  const open = (current: DocumentTypeDto | null) =>
    setEditing({
      current,
      form: current
        ? { ...blank, name: current.name, description: current.description ?? '', kind: current.kind, is_required: current.is_required, is_active: current.is_active }
        : blank,
    })
  const set = (changes: Partial<DocumentTypeForm>) =>
    setEditing((now) => (now ? { ...now, form: { ...now.form, ...changes } } : now))
  const form = editing?.form ?? blank
  const current = editing?.current ?? null
  const hasRequired = types?.some((type) => type.is_active && type.is_required)

  return (
    <section className="rounded-[14px] border border-border bg-card p-4" aria-labelledby="document-types-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="document-types-title" className="text-base font-bold text-foreground">
          {t.title}
        </h2>
        <button type="button" onClick={() => open(null)} className={filled}>
          <Plus aria-hidden className="size-4" />
          {t.add}
        </button>
      </div>
      {types === null || hasRequired ? null : <p className="mb-3 rounded-lg bg-warning-bg px-3 py-2 text-sm text-warning">{t.noRequired}</p>}
      {types === null ? (
        <LoadNotice failed={failed} onRetry={onRetry} />
      ) : types.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={cn(table, 'min-w-[640px]')}>
            <thead>
              <tr>
                <th>{t.name}</th>
                <th>{t.kind}</th>
                <th>{t.required}</th>
                <th>{t.template}</th>
                <th>{t.status}</th>
                <th>{t.actions}</th>
              </tr>
            </thead>
            <tbody>
              {types.map((type) => (
                <tr key={type.document_type_id}>
                  <td>
                    {type.name}
                    {type.description ? <span className="block text-xs text-muted-foreground">{type.description}</span> : null}
                  </td>
                  <td>{t.kinds[type.kind]}</td>
                  <td>{type.is_required ? t.required : t.optional}</td>
                  <td className="[overflow-wrap:anywhere]">{type.template_name ?? '—'}</td>
                  <td>
                    <ApplicationBadge tone={type.is_active ? 'success' : 'neutral'} label={type.is_active ? t.active : t.off} />
                  </td>
                  <td>
                    <button type="button" onClick={() => open(type)} className={outline}>
                      {t.edit}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <DashboardDialog
        open={editing !== null}
        onOpenChange={(next) => {
          if (!next && !saving) close()
        }}
        title={current ? t.editTitle(current.name) : t.addTitle}
        closeLabel={t.close}
        footer={
          <>
            <button type="button" disabled={saving} onClick={close} className={outline}>
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={saving || !form.name.trim()}
              onClick={() => void save()}
              className={filled}
            >
              {t.save}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block text-sm font-medium">
            {t.name}
            <input value={form.name} maxLength={150} onChange={(event) => set({ name: event.target.value })} className={field} />
          </label>
          <label className="block text-sm font-medium">
            {t.description}
            <textarea rows={2} maxLength={1000} value={form.description} onChange={(event) => set({ description: event.target.value })} className={field} />
          </label>
          {/* The kind is fixed once made: files already handed in would lose their meaning. */}
          <label className="block text-sm font-medium">
            {t.kind}
            <select
              value={form.kind}
              disabled={current !== null}
              onChange={(event) => set({ kind: event.target.value as DocumentKind, is_required: false })}
              className={field}
            >
              <option value="upload">{t.kinds.upload}</option>
              <option value="template">{t.kinds.template}</option>
            </select>
          </label>
          {form.kind === 'upload' ? (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={form.is_required} onChange={(event) => set({ is_required: event.target.checked })} className="mt-1 size-4 accent-primary pointer-coarse:size-6" />
              <span>
                <span className="font-medium">{t.required}</span>
                <span className="block text-xs text-muted-foreground">{t.requiredHint}</span>
              </span>
            </label>
          ) : null}
          {current ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={form.is_active} onChange={(event) => set({ is_active: event.target.checked })} className="size-4 accent-primary pointer-coarse:size-6" />
              {t.active}
            </label>
          ) : null}
          <div className="text-sm">
            <p className="mb-1 font-medium">{t.template}</p>
            <FilePick label={t.template} accept=".pdf,.docx,.xlsx" file={form.file} onPick={(file) => set({ file, removeTemplate: false })} />
            <p className="mt-1 text-xs text-muted-foreground">
              {current?.template_name ? `${current.template_name} · ` : ''}
              {t.templateHint(maxMb)}
            </p>
          </div>
          {current?.template_name ? (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.removeTemplate} disabled={form.file !== null} onChange={(event) => set({ removeTemplate: event.target.checked })} className="size-4 accent-primary pointer-coarse:size-6" />
              {t.removeTemplate}
            </label>
          ) : null}
          {refused ? (
            <p role="alert" className="text-[13px] text-destructive">
              {refused}
            </p>
          ) : null}
        </div>
      </DashboardDialog>
    </section>
  )
}
