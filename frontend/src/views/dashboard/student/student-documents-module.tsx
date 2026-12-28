'use client'

import { useRef, useState } from 'react'
import { Download, FileCheck2, Inbox, RefreshCw, UploadCloud } from 'lucide-react'

import {
  DashboardButton,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import { documentsApi, getMyResumeDownload, uploadMyResume, type MyDocumentItemDto, type ResumeResponseDto } from '@/src/services/api'

import { refusalText } from '../application-status'
import { openFile, useLoaded, useUploadLimit } from '../document-tools'
import { StudentDocumentList } from './student-document-list'
import { StudentModuleHeader, StudentPanel, StudentPanelTitle } from './student-module-primitives'

const formatDocumentStatus = createEnumFormatter('documentStatus')
const formatDocumentType = createEnumFormatter('documentType')

/** What has to be handed in before a placement is confirmed (module 5). */
function MyDocumentsPanel({ maxMb }: { maxMb: number }) {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const mine = useLoaded(documentsApi.mine)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const why = (failure: unknown) => refusalText(failure, language, isThai ? 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่' : 'That did not work. Please try again')

  const upload = async (item: MyDocumentItemDto, file: File) => {
    setBusy(true)
    setProblem(null)
    try {
      await documentsApi.send(item.document_type_id, file)
      dashboardToast(isThai ? 'ส่งเอกสารแล้ว รอเจ้าหน้าที่ภาควิชาตรวจ' : 'Sent. Department staff will check it')
    } catch (failure) {
      setProblem(why(failure))
    }
    mine.reload()
    setBusy(false)
  }
  const open = (link: Promise<{ download_url: string }>) => {
    setProblem(null)
    openFile(link).catch((failure) => setProblem(why(failure)))
  }

  return (
    <div className="min-w-0">
      <StudentDocumentList
        items={mine.data?.items ?? null}
        missing={mine.data?.missing_required ?? 0}
        busy={busy}
        failed={mine.failed}
        problem={problem}
        maxMb={maxMb}
        onRetry={mine.reload}
        onUpload={(item, file) => void upload(item, file)}
        onOpen={(item) => item.document && open(documentsApi.myFile(item.document.document_id))}
        onTemplate={(item) => open(documentsApi.myTemplate(item.document_type_id))}
      />
    </div>
  )
}

export function StudentDocumentsModule({ resume, onRefresh }: { resume: ResumeResponseDto | null; onRefresh: () => Promise<void> }) {
  const { language } = useLanguage(); const isThai = language === 'th'
  const [version,setVersion]=useState(0); const maxMb=useUploadLimit(); const fileInputRef = useRef<HTMLInputElement>(null); const [uploading,setUploading]=useState(false); const [error,setError]=useState<string|null>(null)
  const handleUpload=async(file:File)=>{setUploading(true);setError(null);try{await uploadMyResume(file);dashboardToast(isThai?'อัปโหลด Resume สำเร็จ':'Resume uploaded successfully.');await onRefresh()}catch{setError(isThai?'ไม่สามารถอัปโหลด Resume ได้ กรุณาตรวจสอบว่าเป็น PDF และมีขนาดไม่เกินที่กำหนด':'The resume could not be uploaded. Use a valid PDF within the size limit.')}finally{setUploading(false);if(fileInputRef.current)fileInputRef.current.value=''}}
  const handleDownload=async()=>{setError(null);try{const response=await getMyResumeDownload();window.open(response.download_url,'_blank','noopener,noreferrer')}catch{setError(isThai?'ไม่สามารถเปิด Resume ได้':'The resume could not be opened.')}}
  const uploadControl=(<><input ref={fileInputRef} type="file" accept="application/pdf,.pdf" disabled={uploading} onChange={(event)=>{const file=event.target.files?.[0];if(file)void handleUpload(file)}} className="hidden"/><DashboardButton type="button" size="lg" disabled={uploading} onClick={()=>fileInputRef.current?.click()} className="w-full"><UploadCloud className="size-4"/>{uploading?(isThai?'กำลังอัปโหลด...':'Uploading...'):resume?(isThai?'แทนที่ Resume':'Replace resume'):(isThai?'อัปโหลด Resume':'Upload resume')}</DashboardButton></>)
  return <div id="student-documents-module" className="min-w-0 space-y-6"><StudentModuleHeader title={isThai?'เอกสาร':'Documents'} description={isThai?'ส่งเอกสารก่อนฝึกและจัดการ Resume':'Hand in your documents and look after your resume.'} action={<DashboardButton type="button" variant="outline" size="md" onClick={()=>{setVersion((v)=>v+1);void onRefresh()}}><RefreshCw className="size-4"/>{isThai?'รีเฟรช':'Refresh'}</DashboardButton>}/>{error?<div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</div>:null}<div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,0.65fr)]"><MyDocumentsPanel key={version} maxMb={maxMb}/><StudentPanel><StudentPanelTitle title="Resume" description={isThai?'สถานะ Resume ปัจจุบัน':'Current resume status.'} action={<FileCheck2 className="size-5 text-primary"/>}/>{resume?<div className="rounded-lg bg-muted/50 p-4"><span className="grid size-11 place-items-center rounded-lg bg-card text-success ring-1 ring-border"><FileCheck2 className="size-5"/></span><p className="mt-4 text-sm font-bold text-foreground">{formatDocumentType(resume.document_type||'resume',language)}</p><p className="mt-1 text-xs text-muted-foreground">{formatDocumentStatus(resume.status,language)} · {resume.uploaded_at?new Date(resume.uploaded_at).toLocaleDateString(isThai?'th-TH':'en-GB'):'—'}</p><DashboardButton type="button" size="lg" onClick={()=>void handleDownload()} className="mt-4 w-full"><Download className="size-4"/>{isThai?'เปิด Resume':'Open resume'}</DashboardButton><div className="mt-4 border-t border-border pt-4"><p className="text-xs font-semibold text-muted-foreground">{isThai?'อัปโหลดใหม่จะแทนที่ Resume ปัจจุบัน':'Uploading a replacement replaces the current resume.'}</p><div className="mt-3">{uploadControl}</div></div></div>:<div><div className="rounded-lg border border-border bg-muted/50 p-5 text-center"><Inbox className="mx-auto size-8 text-muted-foreground"/><p className="mt-3 text-sm font-semibold text-foreground">{isThai?'ยังไม่มี Resume':'No resume found'}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{isThai?`สามารถอัปโหลดไฟล์ PDF ได้ไม่เกิน ${maxMb} MB`:`Upload a PDF no larger than ${maxMb} MB.`}</p></div><div className="mt-4">{uploadControl}</div></div>}</StudentPanel></div></div>
}
