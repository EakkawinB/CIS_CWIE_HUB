'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'

import { useLanguage } from '@/lib/language-context'
import {
  browseCompanies,
  getApiErrorDetail,
  submitApplication,
} from '@/src/services/api'
import type { CompanyBrowse, PositionStatusFilter } from '@/src/types/company'

import {
  StudentEmptyModule,
  StudentModuleHeader,
  StudentPanel,
  StudentPanelTitle,
} from './student-module-primitives'

export function StudentCompaniesModule() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [search, setSearch] = useState('')
  const [province, setProvince] = useState('')
  const [status, setStatus] = useState<PositionStatusFilter>('')
  const [companies, setCompanies] = useState<CompanyBrowse[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [appliedPositions, setAppliedPositions] = useState<string[]>([])
  const [applyingPosition, setApplyingPosition] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const loadCompanies = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await browseCompanies({
        search: search.trim() || undefined,
        province: province || undefined,
        position_status: status || undefined,
      })
      setCompanies(data)
    } catch {
      setError(
        isThai
          ? 'ไม่สามารถโหลดข้อมูลบริษัทและตำแหน่งได้'
          : 'Companies and positions could not be loaded.'
      )
    } finally {
      setLoading(false)
    }
  }, [isThai, province, search, status])

  useEffect(() => {
    void loadCompanies()
  }, [loadCompanies])

  const provinces = useMemo(
    () =>
      Array.from(
        new Set(
          companies
            .map((company) => company.province)
            .filter((value): value is string => Boolean(value))
        )
      ).sort(),
    [companies]
  )

  const handleSubmitSearch = (event: FormEvent) => {
    event.preventDefault()
    void loadCompanies()
  }

  const handleApply = async (positionId: string) => {
    setApplyingPosition(positionId)
    setActionMessage(null)
    setActionError(null)
    try {
      await submitApplication(positionId)
      setAppliedPositions((current) => [...current, positionId])
      setActionMessage(
        isThai
          ? 'ส่งใบสมัครเรียบร้อยแล้ว รอการตรวจสอบจากเจ้าหน้าที่'
          : 'Application submitted successfully and is awaiting review.'
      )
    } catch (submitError) {
      setActionError(
        getApiErrorDetail(submitError) ||
          (isThai
            ? 'ไม่สามารถส่งใบสมัครได้ กรุณาลองใหม่'
            : 'The application could not be submitted. Please try again.')
      )
    } finally {
      setApplyingPosition(null)
    }
  }

  return (
    <div id="student-companies-module" className="space-y-6">
      <StudentModuleHeader
        title={
          isThai ? 'บริษัทและตำแหน่งฝึกงาน' : 'Partner Companies & Positions'
        }
        description={
          isThai
            ? 'ค้นหาและสมัครจากข้อมูลบริษัทและตำแหน่งที่เปิดใช้งานในระบบจริง'
            : 'Search and apply using live company and position records.'
        }
        action={
          <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary">
            <Sparkles className="size-3.5" />
            {isThai ? 'ข้อมูลสด' : 'Live data'}
          </span>
        }
      />

      <form
        onSubmit={handleSubmitSearch}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 md:flex-row md:items-center"
      >
        <div className="relative w-full md:flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={
              isThai
                ? 'ค้นหาชื่อบริษัทหรือตำแหน่งงาน'
                : 'Search company or position'
            }
            className="h-10 w-full rounded-xl border border-border bg-muted/40 pl-9 pr-3 text-sm text-foreground outline-none transition focus:border-primary/40 focus:bg-card"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="size-4 text-muted-foreground" />
          <select
            value={province}
            onChange={(event) => setProvince(event.target.value)}
            className="h-10 rounded-xl border border-border bg-muted/40 px-3 text-sm text-foreground outline-none"
          >
            <option value="">{isThai ? 'ทุกจังหวัด' : 'All provinces'}</option>
            {provinces.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as PositionStatusFilter)
            }
            className="h-10 rounded-xl border border-border bg-muted/40 px-3 text-sm text-foreground outline-none"
          >
            <option value="">{isThai ? 'ทุกสถานะ' : 'All statuses'}</option>
            <option value="open">{isThai ? 'เปิดรับ' : 'Open'}</option>
            <option value="closed">{isThai ? 'ปิดรับ' : 'Closed'}</option>
          </select>
          <button
            type="submit"
            className="h-10 rounded-xl bg-primary px-4 text-xs font-bold text-primary-foreground transition hover:opacity-90"
          >
            {isThai ? 'ค้นหา' : 'Search'}
          </button>
        </div>
      </form>

      {actionMessage ? (
        <div className="rounded-xl border border-emerald-600/15 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {actionMessage}
        </div>
      ) : null}
      {actionError ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {actionError}
        </div>
      ) : null}

      {error ? (
        <StudentEmptyModule
          title={isThai ? 'โหลดข้อมูลบริษัทไม่สำเร็จ' : 'Could not load company records'}
          description={error}
        />
      ) : loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-72 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : companies.length === 0 ? (
        <StudentEmptyModule
          title={isThai ? 'ไม่พบบริษัทหรือตำแหน่งที่ตรงเงื่อนไข' : 'No matching companies or positions'}
          description={
            isThai
              ? 'ลองเปลี่ยนคำค้นหา จังหวัด หรือสถานะตำแหน่ง'
              : 'Try changing the search term, province, or position status.'
          }
        />
      ) : (
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {companies.map((company) => (
            <StudentPanel key={company.company_id} className="flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground">
                  <Building2 className="size-5" />
                </span>
                {company.province ? (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="size-3.5" />
                    {company.province}
                  </span>
                ) : null}
              </div>
              <h3 className="mt-4 font-display text-lg font-bold text-foreground">
                {company.company_name}
              </h3>
              <p className="mt-1 text-xs font-semibold uppercase tracking-[0.1em] text-primary">
                {company.industry || (isThai ? 'ไม่ระบุอุตสาหกรรม' : 'Industry not specified')}
              </p>
              {company.description ? (
                <p className="mt-3 line-clamp-3 text-sm leading-6 text-muted-foreground">
                  {company.description}
                </p>
              ) : null}

              <div className="mt-5 space-y-3 border-t border-border pt-4">
                {company.positions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {isThai ? 'ไม่มีตำแหน่งในข้อมูลบริษัทนี้' : 'No positions in this company record.'}
                  </p>
                ) : (
                  company.positions.map((position) => {
                    const applied = appliedPositions.includes(position.position_id)
                    const closed = position.status === 'closed'
                    return (
                      <div
                        key={position.position_id}
                        className="rounded-xl border border-border bg-muted/30 p-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {position.position_name}
                            </p>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {position.capacity !== null
                                ? `${isThai ? 'รับ' : 'Capacity'} ${position.capacity}`
                                : position.salary !== null
                                  ? `${position.salary} ${isThai ? 'บาท' : 'THB'}`
                                  : position.status}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={closed || applyingPosition === position.position_id}
                            onClick={() => void handleApply(position.position_id)}
                            className="shrink-0 rounded-lg bg-primary px-3 py-2 text-[11px] font-bold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                          >
                            {applied
                              ? isThai
                                ? 'ส่งแล้ว'
                                : 'Applied'
                              : closed
                                ? isThai
                                  ? 'ปิดรับ'
                                  : 'Closed'
                                : applyingPosition === position.position_id
                                  ? isThai
                                    ? 'กำลังส่ง'
                                    : 'Sending'
                                  : isThai
                                    ? 'สมัคร'
                                    : 'Apply'}
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </StudentPanel>
          ))}
        </section>
      )}
    </div>
  )
}
