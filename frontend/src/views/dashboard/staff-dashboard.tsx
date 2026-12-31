'use client'

import { useCallback, useEffect, useState } from 'react'

import {
  DashboardError,
  DashboardSkeleton,
} from '@/components/dashboard/dashboard-primitives'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'
import { navigationByRole } from '@/components/dashboard/navigation'
import { useLanguage } from '@/lib/language-context'
import {
  getActiveAdvisors,
  changeAdvisor,
  getAdvisorAssignments,
  mentorInvitationsApi,
  getAllCompanies,
  getAllPositions,
  getCurrentAuthMe,
  getEligibleAdvisorStudents,
  getJobFields,
  getMyStaffProfile,
  getRegistrationRequests,
  getStaffApplications,
} from '@/src/services/api'

import { StaffAdvisors } from './staff/staff-advisors'
import { StaffStudentsModule } from './staff/staff-directory-modules'
import { StaffMentorInvitations } from './staff/staff-mentor-invitations'
import { StaffWorkLog } from './staff/staff-work-log'
import { StaffVisits } from './staff/staff-visits'
import { StaffCompanyProposals } from './staff/staff-company-proposals'
import { StaffCompaniesModule, type SaveRecord } from './staff/staff-companies-module'
import { restoreCompany, saveCompany, saveJobField, savePosition } from './staff/staff-companies-save'
import { StaffDashboardOverview } from './staff/staff-dashboard-overview'
import { StaffDocumentsModule } from './staff/staff-documents-module'
import {
  StaffEvaluationModule,
  StaffExaminationModule,
  StaffReportsModule,
  StaffSettingsModule,
} from './staff/staff-operations-modules'
import { StaffProfileModule } from './staff/staff-profile-module'
import { StaffUserManagementModule } from './staff/staff-user-management-module'
import { SHOW_LEGACY_REGISTRATION_QUEUE, type StaffTab, type StaffWorkspaceData } from './staff/staff-types'
import { usePageLoading } from '@/components/feedback/page-loading'

async function capture<T>(
  key: string,
  promise: Promise<T>,
  language: 'en' | 'th'
): Promise<{ value: T | null; error?: string }> {
  try {
    return { value: await promise }
  } catch (error) {
    const detail =
      typeof error === 'object' && error !== null && 'response' in error
        ? (error as { response?: { data?: { detail?: unknown } } }).response?.data
            ?.detail
        : null
    return {
      value: null,
      error:
        typeof detail === 'string'
          ? detail
          : language === 'th'
            ? `ไม่สามารถโหลด${key}ได้ กรุณาลองใหม่`
            : `Unable to load ${key}. Please try again.`,
    }
  }
}

export function StaffDashboardView() {
  const { language } = useLanguage()
  const isThai = language === 'th'
  const [activeTab, setActiveTab] = useState<StaffTab>('dashboard')
  const [data, setData] = useState<StaffWorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  usePageLoading(loading)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [
      profile,
      assignments,
      activeAdvisors,
      eligibleStudents,
      placedStudents,
      applications,
      registrations,
      companies,
      positions,
      jobFields,
      authMe,
    ] = await Promise.all([
      capture('staff profile', getMyStaffProfile(), language),
      capture('advisor assignments', getAdvisorAssignments(), language),
      capture('active advisors', getActiveAdvisors(), language),
      capture('eligible students', getEligibleAdvisorStudents(), language),
      capture('placed students', getEligibleAdvisorStudents(true), language),
      capture('applications', getStaffApplications(), language),
      capture(
        'registration requests',
        SHOW_LEGACY_REGISTRATION_QUEUE ? getRegistrationRequests('pending') : Promise.resolve([]),
        language
      ),
      capture('companies', getAllCompanies(), language),
      capture('positions', getAllPositions(), language),
      capture('job fields', getJobFields(), language),
      capture('identity', getCurrentAuthMe(), language),
    ])

    const errors: StaffWorkspaceData['errors'] = {}
    if (profile.error) errors.profile = profile.error
    if (assignments.error) errors.assignments = assignments.error
    if (activeAdvisors.error) errors.activeAdvisors = activeAdvisors.error
    if (eligibleStudents.error) errors.eligibleStudents = eligibleStudents.error
    if (placedStudents.error) errors.placedStudents = placedStudents.error
    if (applications.error) errors.applications = applications.error
    if (registrations.error) errors.registrations = registrations.error
    if (companies.error) errors.companies = companies.error
    if (positions.error) errors.positions = positions.error
    if (jobFields.error) errors.jobFields = jobFields.error
    if (authMe.error) errors.auth = authMe.error

    const authUser = authMe.value?.user
    setData({
      profile: profile.value,
      assignments: assignments.value,
      activeAdvisors: activeAdvisors.value,
      eligibleStudents: eligibleStudents.value,
      placedStudents: placedStudents.value,
      applications: applications.value,
      registrations: registrations.value,
      companies: companies.value,
      positions: positions.value,
      jobFields: jobFields.value,
      authEmail: authUser?.email ?? '—',
      permissions:
        authUser?.permissions ?? authMe.value?.permissions ?? [],
      errors,
    })
    setLoading(false)
  }, [language])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads staff data on mount; restructure when module 4 rebuilds this screen
    void loadDashboard()
  }, [loadDashboard])

  // After a save only these three lists are read again.
  const reloadCatalog = useCallback(async () => {
    const [companies, positions, jobFields] = await Promise.all([
      capture('companies', getAllCompanies(), language),
      capture('positions', getAllPositions(), language),
      capture('job fields', getJobFields(), language),
    ])
    setData((current) =>
      current && {
        ...current,
        companies: companies.value,
        positions: positions.value,
        jobFields: jobFields.value,
        errors: { ...current.errors, companies: companies.error, positions: positions.error, jobFields: jobFields.error },
      }
    )
  }, [language])

  // An application step changes who holds a place, so both lists are read again.
  const reloadApplications = useCallback(async () => {
    const [applications, positions] = await Promise.all([
      capture('applications', getStaffApplications(), language),
      capture('positions', getAllPositions(), language),
    ])
    setData((current) =>
      current && {
        ...current,
        applications: applications.value,
        positions: positions.value,
        errors: { ...current.errors, applications: applications.error, positions: positions.error },
      }
    )
  }, [language])

  // Only these three lists change with an assignment.
  const reloadAdvisors = useCallback(async () => {
    const [assignments, activeAdvisors, eligibleStudents] = await Promise.all([
      capture('advisor assignments', getAdvisorAssignments(), language),
      capture('active advisors', getActiveAdvisors(), language),
      capture('eligible students', getEligibleAdvisorStudents(), language),
    ])
    setData((current) =>
      current && {
        ...current,
        assignments: assignments.value,
        activeAdvisors: activeAdvisors.value,
        eligibleStudents: eligibleStudents.value,
        errors: {
          ...current.errors,
          assignments: assignments.error,
          activeAdvisors: activeAdvisors.error,
          eligibleStudents: eligibleStudents.error,
        },
      }
    )
  }, [language])

  const andReload = (save: SaveRecord): SaveRecord => async (id, values) => {
    const warning = await save(id, values)
    await reloadCatalog()
    return warning
  }


  let content: React.ReactNode
  if (loading && !data) {
    content = <DashboardSkeleton />
  } else if (error) {
    content = (
      <DashboardError
        title={isThai ? 'เชื่อมต่อข้อมูลไม่สำเร็จ' : 'Data connection failed'}
        description={error}
        onRetry={loadDashboard}
      />
    )
  } else if (data) {
    switch (activeTab) {
      case 'dashboard':
        content = (
          <StaffDashboardOverview
            data={data}
            onNavigate={setActiveTab}
          />
        )
        break
      case 'students':
        content = <StaffStudentsModule data={data} />
        break
      case 'companies':
        content = (
          <StaffCompaniesModule
            companies={data.companies}
            positions={data.positions}
            jobFields={data.jobFields}
            errors={data.errors}
            onRetry={loadDashboard}
            onSaveCompany={andReload(saveCompany)}
            onSavePosition={andReload(savePosition)}
            onSaveJobField={andReload(saveJobField)}
            onRestoreCompany={async (id) => {
              await restoreCompany(id)
              await reloadCatalog()
            }}
          />
        )
        break
      case 'proposals':
        content = (
          <StaffCompanyProposals
            companies={(data.companies ?? []).filter((item) => item.is_active && (item.status ?? 'active') === 'active')}
            jobFields={(data.jobFields ?? []).filter((item) => item.is_active)}
            onCatalogChanged={reloadCatalog}
          />
        )
        break
      case 'work-log':
        content = <StaffWorkLog />
        break
      case 'visits':
        content = <StaffVisits />
        break
      case 'mentors':
        content = <StaffMentorInvitations onEndAssignment={mentorInvitationsApi.endAssignment} />
        break
      case 'advisors':
        content = (
          <StaffAdvisors
            students={data.eligibleStudents ?? []}
            assignments={data.assignments ?? []}
            advisors={data.activeAdvisors ?? []}
            error={data.errors.eligibleStudents ?? data.errors.assignments ?? data.errors.activeAdvisors}
            onChanged={reloadAdvisors}
            onChangeAdvisor={changeAdvisor}
          />
        )
        break
      case 'documents':
        content = <StaffDocumentsModule data={data} />
        break
      case 'examination':
        content = (
          <StaffExaminationModule eligibleStudents={data.placedStudents ?? []} />
        )
        break
      case 'evaluation':
        content = <StaffEvaluationModule />
        break
      case 'reports':
        content = <StaffReportsModule />
        break
      case 'user-management':
        content = (
          <StaffUserManagementModule
            data={data}
            onRefresh={loadDashboard}
            onReloadApplications={reloadApplications}
          />
        )
        break
      case 'settings':
        content = <StaffSettingsModule />
        break
      case 'profile':
        content = <StaffProfileModule data={data} />
        break
      default:
        content = null
    }
  } else {
    content = null
  }

  return (
    <DashboardShell
      role="staff"
      navigation={navigationByRole.staff}
      activeItemId={activeTab}
      onItemChange={(id) => setActiveTab(id as StaffTab)}
      headerMeta={data?.authEmail}
    >
      {content}
    </DashboardShell>
  )
}
