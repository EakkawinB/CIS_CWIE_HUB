'use client'

// What the student has to hand in before confirming a placement (R12, R38). The page is not
// drawn in docs/ui-guide.html; its home page only counts what is left.
import { useRef } from 'react'
import { Download, UploadCloud } from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import type { MyDocumentItemDto } from '@/src/services/api'

import { DocumentBadge, documentDay } from '../document-status'
import { LoadNotice } from '../document-tools'
import { filled, outline } from '../staff/guide-styles'

const TEXT = {
  th: {
    title: 'เอกสารก่อนฝึก',
    left: (count: number) => (count > 0 ? `เหลือ ${count} ฉบับ` : 'ครบแล้ว'),
    note: (mb: number) => `ต้องได้รับอนุมัติเอกสารบังคับครบก่อนจึงยืนยันที่ฝึกได้ · PDF, JPG หรือ PNG ไม่เกิน ${mb} MB`,
    empty: 'ภาควิชายังไม่ได้กำหนดเอกสาร',
    required: 'บังคับ',
    optional: 'ไม่บังคับ',
    template: 'ดาวน์โหลดแม่แบบ',
    upload: 'อัปโหลด',
    again: 'ส่งไฟล์ใหม่',
    open: 'เปิดไฟล์ที่ส่ง',
    sentAt: (day: string) => `ส่งเมื่อ ${day}`,
    reason: 'เหตุผลที่ให้แก้',
  },
  en: {
    title: 'Documents before the placement',
    left: (count: number) => (count > 0 ? `${count} to go` : 'All done'),
    note: (mb: number) => `Every required document must be approved before you can confirm a placement · PDF, JPG or PNG, up to ${mb} MB`,
    empty: 'The department has not listed any document yet',
    required: 'Required',
    optional: 'Optional',
    template: 'Download template',
    upload: 'Upload',
    again: 'Send a new file',
    open: 'Open your file',
    sentAt: (day: string) => `Sent ${day}`,
    reason: 'What to change',
  },
}

export function StudentDocumentList({
  items,
  missing,
  busy,
  failed,
  problem,
  maxMb,
  onRetry,
  onUpload,
  onOpen,
  onTemplate,
}: {
  /** null while the list is loading */
  items: MyDocumentItemDto[] | null
  missing: number
  busy: boolean
  failed: boolean
  problem: string | null
  maxMb: number
  onRetry: () => void
  onUpload: (item: MyDocumentItemDto, file: File) => void
  onOpen: (item: MyDocumentItemDto) => void
  onTemplate: (item: MyDocumentItemDto) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  return (
    <section className="rounded-[14px] border border-border bg-card p-4" aria-labelledby="my-documents-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="my-documents-title" className="text-base font-bold text-foreground">
          {t.title}
        </h2>
        {items?.some((item) => item.is_required) ? <span className="text-sm font-semibold">{t.left(missing)}</span> : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{t.note(maxMb)}</p>
      {problem ? (
        <p role="alert" className="mt-3 rounded-lg bg-destructive-bg px-3 py-2 text-sm text-destructive">
          {problem}
        </p>
      ) : null}
      {items === null ? (
        <div className="mt-3">
          <LoadNotice failed={failed} onRetry={onRetry} />
        </div>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{t.empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-border">
          {items.map((item) => (
            <Row key={item.document_type_id} item={item} busy={busy} onUpload={onUpload} onOpen={onOpen} onTemplate={onTemplate} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Row({
  item,
  busy,
  onUpload,
  onOpen,
  onTemplate,
}: {
  item: MyDocumentItemDto
  busy: boolean
  onUpload: (item: MyDocumentItemDto, file: File) => void
  onOpen: (item: MyDocumentItemDto) => void
  onTemplate: (item: MyDocumentItemDto) => void
}) {
  const { language } = useLanguage()
  const t = TEXT[language]
  const picker = useRef<HTMLInputElement>(null)
  const document = item.document
  const hands = item.kind === 'upload'
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">
            {item.name}
            {hands ? (
              <span className="ml-2 text-xs font-normal text-muted-foreground">{item.is_required ? t.required : t.optional}</span>
            ) : null}
          </p>
          {item.description ? <p className="text-[13px] text-muted-foreground">{item.description}</p> : null}
          {document ? <p className="text-xs text-muted-foreground">{t.sentAt(documentDay(document.uploaded_at, language))}</p> : null}
        </div>
        {hands ? <DocumentBadge status={document?.status ?? null} language={language} /> : null}
      </div>
      {document?.status === 'rejected' && document.review_comment ? (
        <p className="mt-2 rounded-lg bg-info-bg px-3 py-2 text-[13px] text-info">
          {t.reason}: {document.review_comment}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap justify-end gap-1.5">
        {item.template_name ? (
          <button type="button" onClick={() => onTemplate(item)} className={outline}>
            <Download aria-hidden className="size-4" />
            {t.template}
          </button>
        ) : null}
        {document ? (
          <button type="button" onClick={() => onOpen(item)} className={outline}>
            {t.open}
          </button>
        ) : null}
        {hands && document?.status !== 'approved' ? (
          <>
            <input
              ref={picker}
              aria-label={`${t.upload} ${item.name}`}
              type="file"
              hidden
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onUpload(item, file)
                event.target.value = ''
              }}
            />
            <button type="button" disabled={busy} onClick={() => picker.current?.click()} className={document?.status === 'submitted' ? outline : filled}>
              <UploadCloud aria-hidden className="size-4" />
              {document ? t.again : t.upload}
            </button>
          </>
        ) : null}
      </div>
    </li>
  )
}
