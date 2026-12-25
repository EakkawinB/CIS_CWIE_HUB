'use client'

import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Building2, MapPin, Search } from 'lucide-react'

import {
  DashboardButton,
  DashboardInput,
  DashboardPanel,
  DashboardSelect,
  LoadingState,
  DashboardEmptyModule,
  dashboardToast,
} from '@/components/dashboard/dashboard-primitives'
import { createEnumFormatter } from '@/components/dashboard/enum-format'
import { useLanguage } from '@/lib/language-context'
import { browseCompanies, getMyMatching, submitApplication, type ApplicationResponseDto } from '@/src/services/api'
import type { CompanyBrowse, PositionStatusFilter } from '@/src/types/company'

import { OPEN_STATUSES, refusalText } from '../application-status'
import { StudentCompanyProposals } from './company-proposal'

// What the student's own applications say about a position (R7); the server decides again on send.
function standing(applications: ApplicationResponseDto[], positionId: string) {
  const mine = applications.filter((item) => item.position_id === positionId)
  if (mine.some((item) => item.status === 'confirmed' || OPEN_STATUSES.includes(item.status))) return 'applied'
  const refused = ['interview_rejected', 'placement_rejected', 'declined']
  if (mine.some((item) => refused.includes(item.status) && item.closed_reason !== 'position_full')) return 'blocked'
  return null
}

const formatPositionStatus=createEnumFormatter('positionStatus')

export function StudentCompaniesModule(){const {language}=useLanguage();const isThai=language==='th';const [draftSearch,setDraftSearch]=useState('');const [draftProvince,setDraftProvince]=useState('');const [draftStatus,setDraftStatus]=useState<PositionStatusFilter>('');const [appliedFilters,setAppliedFilters]=useState({search:'',province:'',status:'' as PositionStatusFilter});const [companies,setCompanies]=useState<CompanyBrowse[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState<string|null>(null);const [applications,setApplications]=useState<ApplicationResponseDto[]>([]);const [applyingPosition,setApplyingPosition]=useState<string|null>(null);const [actionError,setActionError]=useState<string|null>(null)
  const loadCompanies=useCallback(async(filters=appliedFilters)=>{setLoading(true);setError(null);try{const data=await browseCompanies({search:filters.search.trim()||undefined,province:filters.province||undefined,position_status:filters.status||undefined});setCompanies(data)}catch{setError(isThai?'ไม่สามารถโหลดข้อมูลบริษัทและตำแหน่งได้':'Companies and positions could not be loaded.')}finally{setLoading(false)}},[appliedFilters,isThai])
  // A failure here only leaves every button open: the server still refuses what it must.
  const loadApplications=useCallback(()=>getMyMatching().then((matching)=>setApplications(matching.application_history??[])).catch(()=>setApplications([])),[])
  useEffect(()=>{void loadApplications()},[loadApplications])
  // eslint-disable-next-line react-hooks/set-state-in-effect -- loads companies on mount; restructure when module 4 rebuilds this screen
  useEffect(()=>{void loadCompanies(appliedFilters)},[appliedFilters,loadCompanies])
  const handleSubmitSearch=(event:FormEvent)=>{event.preventDefault();setAppliedFilters({search:draftSearch,province:draftProvince,status:draftStatus})}
  const handleApply=async(positionId:string)=>{setApplyingPosition(positionId);setActionError(null);try{await submitApplication(positionId);dashboardToast(isThai?'ส่งใบสมัครเรียบร้อยแล้ว รอการตรวจสอบจากเจ้าหน้าที่':'Application submitted successfully and is awaiting review.')}catch(submitError){console.error('Application submission could not be completed',submitError);setActionError(refusalText(submitError,language,isThai?'ไม่สามารถส่งใบสมัครได้ กรุณาลองใหม่':'The application could not be submitted. Please try again.'))}finally{await loadApplications();setApplyingPosition(null)}}
  return <div id="student-companies-module" className="space-y-6"><div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between"><div><h1 className="font-display text-2xl font-bold tracking-tight text-balance text-foreground">{isThai?'บริษัทและตำแหน่งฝึกงาน':'Partner Companies & Positions'}</h1><p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">{isThai?'ค้นหาและสมัครจากบริษัทและตำแหน่งที่เปิดใช้งาน':'Search and apply using available company and position records.'}</p></div></div><StudentCompanyProposals/><form onSubmit={handleSubmitSearch} className="grid gap-4 rounded-lg border border-border bg-card p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_14rem_12rem_auto] xl:items-end"><DashboardInput label={isThai?'ค้นหา':'Search'} value={draftSearch} onChange={(event)=>setDraftSearch(event.target.value)} placeholder={isThai?'ค้นหาชื่อบริษัทหรือตำแหน่งงาน':'Search company or position'} size="lg"/><DashboardInput label={isThai?'จังหวัด':'Province'} value={draftProvince} onChange={(event)=>setDraftProvince(event.target.value)} placeholder={isThai?'กรอกชื่อจังหวัด':'Enter province'} size="lg"/><DashboardSelect label={isThai?'สถานะ':'Status'} value={draftStatus} onChange={(event)=>setDraftStatus(event.target.value as PositionStatusFilter)} size="lg"><option value="">{isThai?'ทุกสถานะ':'All statuses'}</option><option value="open">{formatPositionStatus('open',language)}</option><option value="closed">{formatPositionStatus('closed',language)}</option></DashboardSelect><DashboardButton type="submit" size="lg"><Search className="size-4"/>{isThai?'ใช้ตัวกรอง':'Apply filters'}</DashboardButton></form>{actionError?<div role="alert" className="rounded-lg border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">{actionError}</div>:null}{error?<div className="rounded-lg border border-dashed border-destructive/25 bg-destructive/5 p-6 text-sm text-destructive">{error}</div>:loading?<LoadingState variant="cards" size="md" tone="primary" label={isThai ? 'กำลังโหลดบริษัทและตำแหน่ง' : 'Loading companies and positions'} skeleton="cards" rows={3} columns={3} className="min-h-[22rem]" />:companies.length===0?<DashboardEmptyModule compact title={isThai?'ไม่พบบริษัทหรือตำแหน่งที่ตรงเงื่อนไข':'No matching companies or positions'} description={isThai?'ลองเปลี่ยนคำค้น จังหวัด หรือสถานะ':'Try a different keyword, province, or status.'}/>:<section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{companies.map((company)=><DashboardPanel key={company.company_id} className="flex flex-col"><div className="flex items-start justify-between gap-3"><span className="grid size-11 place-items-center rounded-lg bg-primary text-primary-foreground"><Building2 className="size-5"/></span>{company.province?<span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3.5"/>{company.province}</span>:null}</div><h3 className="mt-4 font-display text-lg font-bold text-foreground">{company.company_name}</h3><p className="mt-1 text-xs text-muted-foreground">{company.industry||(isThai?'ไม่ระบุอุตสาหกรรม':'Industry not specified')}</p>{company.description?<p className="mt-3 line-clamp-3 text-sm leading-6 text-muted-foreground">{company.description}</p>:null}<div className="mt-5 space-y-3 border-t border-border pt-4">{company.positions.length===0?<p className="text-xs text-muted-foreground">{isThai?'ไม่มีตำแหน่งในข้อมูลบริษัทนี้':'No positions in this company record.'}</p>:company.positions.map((position)=>{const mine=standing(applications,position.position_id);const closed=position.status==='closed';return <div key={position.position_id} className="rounded-lg bg-muted/50 p-3"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-foreground">{position.position_name}</p><p className="mt-1 text-xs text-muted-foreground">{position.capacity!==null?`${isThai?'รับ':'Capacity'} ${position.capacity}`:position.salary!==null?`${position.salary} ${isThai?'บาท':'THB'}`:formatPositionStatus(position.status,language)}</p></div><DashboardButton type="button" size="sm" disabled={closed||mine!==null||applyingPosition===position.position_id} onClick={()=>void handleApply(position.position_id)}>{mine==='applied'?(isThai?'สมัครแล้ว':'Applied'):mine==='blocked'?(isThai?'สมัครซ้ำไม่ได้':'Cannot reapply'):closed?formatPositionStatus('closed',language):applyingPosition===position.position_id?(isThai?'กำลังส่ง':'Sending'):(isThai?'สมัคร':'Apply')}</DashboardButton></div></div>})}</div></DashboardPanel>)}</section>}</div>}
