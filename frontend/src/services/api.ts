import axios from 'axios';

import { csrfHeaders, notifySessionExpired } from '@/lib/api';
import type {
  CompanyBrowse,
  PositionStatusFilter,
} from '../types/company';

// Same base URL as lib/api.ts (it must be the same host: the session cookie is per host): configurable base URL, local fallback for development.
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// The session is an HttpOnly cookie the browser sends by itself; writes echo the
// readable CSRF cookie (same rules as lib/api.ts, R23 item 12). No token is stored here.
api.defaults.withCredentials = true;

api.interceptors.request.use((config) => {
  Object.assign(config.headers, csrfHeaders(config.method ?? 'get'));
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) notifySessionExpired();
    return Promise.reject(error);
  },
);

export default api;

export interface BrowseCompaniesParams {
  search?: string;
  province?: string;
  position_status?: PositionStatusFilter;
}

export async function browseCompanies(
  params: BrowseCompaniesParams = {}
): Promise<CompanyBrowse[]> {
  const response = await api.get<CompanyBrowse[]>(
    '/companies/browse',
    {
      params: {
        ...(params.search
          ? { search: params.search }
          : {}),

        ...(params.province
          ? { province: params.province }
          : {}),

        ...(params.position_status
          ? { position_status: params.position_status }
          : {}),
      },
    }
  );

  return response.data;
}

export interface StudentProfileResponseDto {
  id: number;
  user_id: string | null;
  student_id: string | null;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  major: string | null;
  year: number | null;
  gpax: number | null;
  company_id: string | null;
  is_active: boolean | null;
}

// Documents before the placement (R12, R38).
export type DocumentKind = 'upload' | 'template';

export interface DocumentTypeDto {
  document_type_id: string;
  name: string;
  description: string | null;
  kind: DocumentKind;
  is_required: boolean;
  is_active: boolean;
  template_name: string | null;
}

export interface StudentDocumentDto {
  document_id: string;
  status: 'submitted' | 'approved' | 'rejected';
  uploaded_at: string;
  review_comment: string | null;
  reviewed_at: string | null;
}

export interface MyDocumentItemDto extends Omit<DocumentTypeDto, 'is_active'> {
  document: StudentDocumentDto | null;
}

export interface StaffDocumentDto extends StudentDocumentDto {
  student_code: string;
  student_name: string;
  type_name: string;
  can_undo: boolean;
}

export interface MyDocumentsDto {
  items: MyDocumentItemDto[];
  missing_required: number;
}

export type DocumentTypeChanges = Partial<Pick<DocumentTypeDto, 'name' | 'is_required' | 'is_active'>> & {
  description?: string;
};

type FileLink = { download_url: string };
const typePath = (id: string) => `/staffs/document-types/${encodeURIComponent(id)}`;
const reviewPath = (id: string) => `/staffs/student-documents/${encodeURIComponent(id)}`;
const fileForm = (file: File, fields: Record<string, string> = {}) => {
  const form = new FormData();
  Object.entries(fields).forEach(([name, value]) => form.append(name, value));
  form.append('file', file);
  return form;
};
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const documentsApi = {
  types: async () => (await api.get<DocumentTypeDto[]>('/staffs/document-types')).data,
  createType: async (body: DocumentTypeChanges & { name: string; kind: DocumentKind }) =>
    (await api.post<DocumentTypeDto>('/staffs/document-types', body)).data,
  updateType: async (id: string, body: DocumentTypeChanges) =>
    (await api.patch<DocumentTypeDto>(typePath(id), body)).data,
  setTemplate: async (id: string, file: File) =>
    (await api.post<DocumentTypeDto>(`${typePath(id)}/template`, fileForm(file), multipart)).data,
  removeTemplate: async (id: string) => (await api.delete<DocumentTypeDto>(`${typePath(id)}/template`)).data,
  review: async (status: StudentDocumentDto['status']) =>
    (await api.get<StaffDocumentDto[]>('/staffs/student-documents', { params: { status } })).data,
  reviewFile: async (id: string) => (await api.get<FileLink>(`${reviewPath(id)}/download`)).data,
  approve: async (id: string, uploadedAt: string) =>
    (await api.post<StaffDocumentDto>(`${reviewPath(id)}/approve`, { uploaded_at: uploadedAt })).data,
  sendBack: async (id: string, uploadedAt: string, reason: string) =>
    (await api.post<StaffDocumentDto>(`${reviewPath(id)}/reject`, { uploaded_at: uploadedAt, reason })).data,
  mine: async () => (await api.get<MyDocumentsDto>('/me/documents')).data,
  send: async (typeId: string, file: File) =>
    (await api.post<MyDocumentItemDto>(`/me/documents/${encodeURIComponent(typeId)}`, fileForm(file), multipart)).data,
  myFile: async (id: string) => (await api.get<FileLink>(`/me/documents/${encodeURIComponent(id)}/download`)).data,
  myTemplate: async (typeId: string) =>
    (await api.get<FileLink>(`/me/document-types/${encodeURIComponent(typeId)}/template`)).data,
  applicationResume: async (applicationId: string) =>
    (await api.get<FileLink>(`/staffs/applications/${encodeURIComponent(applicationId)}/resume`)).data,
};

export async function getMyStudentProfile(): Promise<StudentProfileResponseDto> {
  const response = await api.get<StudentProfileResponseDto>('/students/me');
  return response.data;
}

export interface ResumeResponseDto {
  id: number;
  document_type: string;
  status: string;
  uploaded_at: string | null;
}

export interface ResumeDownloadResponseDto {
  download_url: string;
  expires_in_seconds: number;
}

export async function getMyResume(): Promise<ResumeResponseDto | null> {
  try {
    const response = await api.get<ResumeResponseDto>('/documents/resume/me');
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      return null;
    }
    throw error;
  }
}

export async function uploadMyResume(file: File): Promise<ResumeResponseDto> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post<ResumeResponseDto>(
    '/documents/resume/upload',
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return response.data;
}

export async function getMyResumeDownload(): Promise<ResumeDownloadResponseDto> {
  const response = await api.get<ResumeDownloadResponseDto>(
    '/documents/resume/me/download'
  );
  return response.data;
}

export async function getStudentResumeForStaff(
  studentCode: string
): Promise<ResumeResponseDto> {
  const response = await api.get<ResumeResponseDto>(
    `/documents/resume/students/${encodeURIComponent(studentCode)}`
  );
  return response.data;
}

export async function getStudentResumeDownloadForStaff(
  studentCode: string
): Promise<ResumeDownloadResponseDto> {
  const response = await api.get<ResumeDownloadResponseDto>(
    `/documents/resume/students/${encodeURIComponent(studentCode)}/download`
  );
  return response.data;
}

export type ApplicationStatus =
  | 'pending_review'
  | 'interview_passed'
  | 'interview_rejected'
  | 'placement_offered'
  | 'placement_rejected'
  | 'confirmed'
  | 'declined'
  | 'withdrawn';

export interface ApplicationResponseDto {
  application_id: string;
  student_id: number;
  position_id: string;
  company_name?: string | null;
  position_name?: string | null;
  status: ApplicationStatus;
  /** 'position_full' when the system closed it. */
  closed_reason: string | null;
  interview_at: string | null;
  interview_location: string | null;
  start_date: string | null;
  end_date: string | null;
  applied_at: string;
  created_at: string;
  updated_at: string;
}

export interface InternshipResponseDto {
  internship_id: string;
  application_id: string;
  student_id: number;
  position_id: string;
  status: 'placed' | 'closed';
  start_date: string | null;
  end_date: string | null;
  placed_at: string;
  closed_at: string | null;
  closed_by_staff_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MatchingResponseDto {
  active_applications: ApplicationResponseDto[];
  internship: InternshipResponseDto | null;
  application_history: ApplicationResponseDto[];
  /** False until confirming is open: the button follows the server. */
  confirm_enabled?: boolean;
  /** R38: false while the department has made no document required. */
  documents_set_up?: boolean;
  missing_documents?: string[];
}

export interface StaffApplicationListResponseDto {
  items: StaffApplicationResponseDto[];
  page: number;
  page_size: number;
  total: number;
}

export interface StaffApplicationResponseDto extends ApplicationResponseDto {
  student_name: string | null;
  student_code: string | null;
  company_name: string | null;
  position_name: string | null;
  rejection_reason: string | null;
  has_resume?: boolean;
  /** After an action: false when the student could not be e-mailed. */
  email_sent: boolean | null;
}

/** `resume`: the one on the profile, a file for this application only, or none (R12). */
export async function submitApplication(
  positionId: string,
  resume: File | 'profile' | null = null
): Promise<ApplicationResponseDto> {
  const response =
    resume instanceof File
      ? await api.post<ApplicationResponseDto>(
          '/applications/with-resume',
          fileForm(resume, { position_id: positionId }),
          multipart
        )
      : await api.post<ApplicationResponseDto>('/applications', {
          position_id: positionId,
          use_profile_resume: resume === 'profile',
        });
  return response.data;
}

export async function declineApplication(applicationId: string): Promise<ApplicationResponseDto> {
  const response = await api.post<ApplicationResponseDto>(
    `/applications/${encodeURIComponent(applicationId)}/decline`
  );
  return response.data;
}

export async function withdrawApplication(applicationId: string): Promise<ApplicationResponseDto> {
  const response = await api.post<ApplicationResponseDto>(
    `/applications/${encodeURIComponent(applicationId)}/withdraw`
  );
  return response.data;
}

export async function confirmPlacement(applicationId: string): Promise<ApplicationResponseDto> {
  const response = await api.post<ApplicationResponseDto>(
    `/applications/${encodeURIComponent(applicationId)}/confirm`
  );
  return response.data;
}

export async function getMyMatching(): Promise<MatchingResponseDto> {
  const response = await api.get<MatchingResponseDto>('/matching/me');
  return response.data;
}

/** Every application: the staff screen groups them by position, so no page may be missing. */
export async function getStaffApplications(): Promise<StaffApplicationListResponseDto> {
  const items: StaffApplicationResponseDto[] = [];
  let page = 0;
  let data: StaffApplicationListResponseDto;
  do {
    page += 1;
    ({ data } = await api.get<StaffApplicationListResponseDto>('/staffs/applications', {
      params: { page, page_size: 100 },
    }));
    items.push(...(data.items ?? []));
  } while (data.items?.length && items.length < data.total);
  return { ...data, items };
}

const staffAction = async (applicationId: string, action: string, body?: object) => {
  const response = await api.post<StaffApplicationResponseDto>(
    `/staffs/applications/${encodeURIComponent(applicationId)}/${action}`,
    body
  );
  return response.data;
};

export async function scheduleApplicationInterview(
  applicationId: string,
  data: { interview_at: string; interview_location: string }
): Promise<StaffApplicationResponseDto> {
  const response = await api.patch<StaffApplicationResponseDto>(
    `/staffs/applications/${encodeURIComponent(applicationId)}/interview`,
    data
  );
  return response.data;
}

export const recordInterviewResult = (applicationId: string, passed: boolean) =>
  staffAction(applicationId, 'interview-result', { passed });

export const offerPlacement = (applicationId: string) => staffAction(applicationId, 'offer');

/** The reason is for taking back an offer, which the server requires. */
export const recordNotChosen = (applicationId: string, reason?: string) =>
  staffAction(applicationId, 'not-chosen', reason ? { reason } : undefined);

export const stepBackApplication = (applicationId: string, reason: string) =>
  staffAction(applicationId, 'step-back', { reason });

/** One student's dates, while the offer waits for their confirmation. */
export async function setPlacementDates(
  applicationId: string,
  data: { start_date: string; end_date: string }
): Promise<StaffApplicationResponseDto> {
  const response = await api.patch<StaffApplicationResponseDto>(
    `/staffs/applications/${encodeURIComponent(applicationId)}/dates`,
    data
  );
  return response.data;
}

export const cancelPlacement = (applicationId: string, reason: string) =>
  staffAction(applicationId, 'cancel-placement', { reason });

export function getApiErrorStatus(error: unknown): number | null {
  return axios.isAxiosError(error) ? error.response?.status ?? null : null;
}

export interface EligibleAdvisorStudentDto {
  student_id: number;
  student_code: string | null;
  student_name: string;
  internship_id: string;
  company_name: string;
  position_name: string;
  internship_status: string;
  start_date: string | null;
  end_date: string | null;
}

export interface ActiveAdvisorDto {
  advisor_id: string;
  advisor_name: string;
  department: string | null;
  /** Students of the current year this advisor has now. */
  student_count: number;
  /** Null means Staff set no quota. */
  quota: number | null;
}

export interface AdvisorAssignmentDto {
  assignment_id: string;
  student_id: number;
  student_code: string | null;
  student_name: string;
  advisor_id: string;
  advisor_name: string;
  company_name: string;
  position_name: string;
  /** Null when the placement was cancelled: the advisor stays with the student. */
  internship_status: string | null;
  start_date: string | null;
  end_date: string | null;
  assigned_at: string;
}

export interface AdvisorStudentDto {
  student_id: number;
  student_code: string | null;
  student_name: string;
  email: string;
  company_name: string;
  position_name: string;
  internship_status: string;
  start_date: string | null;
  end_date: string | null;
}

export interface StudentAdvisorDto {
  advisor_id: string | null;
  advisor_name: string | null;
}

export async function getEligibleAdvisorStudents(
  includeAssigned = false
): Promise<EligibleAdvisorStudentDto[]> {
  const response = await api.get<EligibleAdvisorStudentDto[]>(
    '/staffs/advisor-assignments/eligible-students',
    { params: includeAssigned ? { include_assigned: true } : undefined }
  );
  return response.data;
}

export async function getActiveAdvisors(): Promise<ActiveAdvisorDto[]> {
  const response = await api.get<ActiveAdvisorDto[]>(
    '/staffs/advisor-assignments/active-advisors'
  );
  return response.data;
}

export async function getAdvisorAssignments(): Promise<AdvisorAssignmentDto[]> {
  const response = await api.get<AdvisorAssignmentDto[]>(
    '/staffs/advisor-assignments'
  );
  return response.data;
}

/** All of them or none. Over the quota answers 409 `over_quota` until confirmed. */
export async function assignAdvisor(
  studentIds: number[],
  advisorId: string,
  overQuotaConfirmed = false
): Promise<void> {
  await api.post('/staffs/advisor-assignments/bulk', {
    student_ids: studentIds,
    advisor_id: advisorId,
    over_quota_confirmed: overQuotaConfirmed,
  });
}

export async function changeAdvisor(
  assignmentId: string,
  advisorId: string,
  reason: string,
  overQuotaConfirmed = false
): Promise<void> {
  await api.post(`/staffs/advisor-assignments/${assignmentId}/change`, {
    advisor_id: advisorId,
    reason,
    over_quota_confirmed: overQuotaConfirmed,
  });
}

export const advisorQuotaApi = {
  get: async () =>
    (await api.get<{ advisor_student_quota: number | null }>('/staffs/advisor-assignments/settings')).data,
  save: async (advisor_student_quota: number | null) => {
    await api.put('/staffs/advisor-assignments/settings', { advisor_student_quota });
  },
};

export type InvitationStatus = 'pending_review' | 'sent' | 'accepted' | 'expired' | 'cancelled';

export interface InvitationRowDto {
  invitation_id: string;
  mentor_name: string;
  email: string;
  job_title: string;
  student_name: string;
  student_code: string | null;
  company_name: string;
  status: InvitationStatus;
  expires_at: string | null;
  resend_requested_at: string | null;
  /** The assignment this invitation created, while it is still active. */
  assignment_id: string | null;
  email_sent: boolean | null;
}

export const mentorInvitationsApi = {
  list: async () => (await api.get<InvitationRowDto[]>('/staffs/mentor-invitations')).data,
  send: async (id: string) =>
    (await api.post<InvitationRowDto>(`/staffs/mentor-invitations/${id}/send`)).data,
  cancel: async (id: string) => {
    await api.post(`/staffs/mentor-invitations/${id}/cancel`);
  },
  endAssignment: async (assignmentId: string, reason: string) => {
    await api.post(`/staffs/mentor-assignments/${assignmentId}/end`, { reason });
  },
};

export interface MentorDetailsDto {
  first_name: string;
  last_name: string;
  job_title: string;
  email: string;
}

export interface StudentMentorDto {
  /** False until the student has a confirmed placement. */
  eligible: boolean;
  mentor: { name: string; job_title: string | null; email: string } | null;
  invitation: (MentorDetailsDto & { status: InvitationStatus; expires_at: string | null }) | null;
}

export const studentMentorApi = {
  get: async () => (await api.get<StudentMentorDto>('/students/me/mentor')).data,
  submit: async (details: MentorDetailsDto) =>
    (await api.post<StudentMentorDto>('/students/me/mentor', details)).data,
};

export interface InvitationViewDto {
  state: 'open' | 'expired' | 'used' | 'invalid';
  mentor_name: string | null;
  email: string | null;
  student_name: string | null;
  student_code: string | null;
  company_name: string | null;
  start_date: string | null;
  end_date: string | null;
  advisor_name: string | null;
}

/** The emailed link's calls: no sign-in, and the token only ever in the body. */
export const invitationLinkApi = {
  view: async (token: string) =>
    (await api.post<InvitationViewDto>('/public/mentor-invitations/view', { token })).data,
  accept: async (token: string) => {
    await api.post('/public/mentor-invitations/accept', { token });
  },
  askForNewLink: async (token: string) => {
    await api.post('/public/mentor-invitations/new-link', { token });
  },
};

export async function getMyAdvisorStudents(): Promise<AdvisorStudentDto[]> {
  const response = await api.get<AdvisorStudentDto[]>('/advisors/me/students');
  return response.data;
}

export async function getMyAdvisor(): Promise<StudentAdvisorDto> {
  const response = await api.get<StudentAdvisorDto>('/students/me/advisor');
  return response.data;
}


// ---------------------------------------------------------------------------
// Adviser approval (Wave 2)
// ---------------------------------------------------------------------------

export interface AdvisorApplicationDto {
  application_id: string;
  status: string;
  applied_at: string | null;
  student_name?: string | null;
  student_code?: string | null;
  company_name?: string | null;
  position_name?: string | null;
}

export async function getAdvisorApplications(): Promise<AdvisorApplicationDto[]> {
  const response = await api.get<AdvisorApplicationDto[]>('/advisors/applications');
  return Array.isArray(response.data) ? response.data : [];
}

export interface AuthMeResponseDto {
  user?: {
    email?: string | null;
    role?: string | null;
    profile_id?: string | number | null;
    permissions?: string[] | null;
  } | null;
  permissions?: string[] | null;
}

/** Returns the authenticated user and permissions from the live identity endpoint. */
export async function getCurrentAuthMe(): Promise<AuthMeResponseDto> {
  const response = await api.get<AuthMeResponseDto>('/auth/me');
  return response.data;
}

/** Returns the permission list, or null when the backend does not send one. */
export async function getMyPermissions(): Promise<string[] | null> {
  const response = await api.get<AuthMeResponseDto>('/auth/me');
  const permissions = response.data?.user?.permissions ?? response.data?.permissions;
  return Array.isArray(permissions) ? permissions : null;
}

/** A refusal the backend explains: `{ code, message }`, the message in Thai. */
export function getApiRefusal(error: unknown): { code: string; message: string } | null {
  if (!axios.isAxiosError(error)) return null;
  const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
  if (!detail || typeof detail !== 'object') return null;
  const { code, message } = detail as { code?: unknown; message?: unknown };
  return typeof code === 'string' && typeof message === 'string' ? { code, message } : null;
}

/** Backend `detail` string for an error, when there is one. */
export function getApiErrorDetail(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null;
  const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
  return typeof detail === 'string' ? detail : null;
}

// ---------------------------------------------------------------------------
// Registration requests (staff review)
// ---------------------------------------------------------------------------

export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface RegistrationRequestDto {
  request_id: string;
  student_code?: string | null;
  full_name?: string | null;
  email?: string | null;
  declared_gpax?: number | string | null;
  transcript_url?: string | null;
  status?: string | null;
  // Backend field name (RegistrationRequestResponse.review_note).
  review_note?: string | null;
  // Legacy alias: older responses used `note`.
  note?: string | null;
  created_at?: string | null;
}

export async function getRegistrationRequests(
  status: RegistrationStatus
): Promise<RegistrationRequestDto[]> {
  const response = await api.get<RegistrationRequestDto[]>('/staffs/registrations', {
    params: { status },
  });
  return Array.isArray(response.data) ? response.data : [];
}

export async function approveRegistrationRequest(requestId: string): Promise<unknown> {
  const response = await api.post(
    `/staffs/registrations/${encodeURIComponent(requestId)}/approve`
  );
  return response.data;
}

export async function rejectRegistrationRequest(
  requestId: string,
  note: string
): Promise<unknown> {
  const response = await api.post(
    `/staffs/registrations/${encodeURIComponent(requestId)}/reject`,
    { note }
  );
  return response.data;
}

// ---------------------------------------------------------------------------
// Role dashboards
// ---------------------------------------------------------------------------

export interface AdvisorProfileResponseDto {
  advisor_id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  department: string | null;
  phone: string | null;
}

export interface MentorProfileResponseDto {
  mentor_id: string;
  user_id: string;
  academic_year_id?: string | null;
  first_name: string;
  last_name: string;
  phone: string | null;
}

export interface StaffProfileResponseDto {
  staff_id: string;
  user_id?: string | null;
  first_name: string;
  last_name: string;
  department: string | null;
  phone: string | null;
}

export interface StatisticsOverviewDto {
  total_students: number;
  total_advisors: number;
  total_companies: number;
  completion_rate: number;
}

export interface CompanyResponseDto {
  company_id: string;
  company_name: string;
  industry: string | null;
  description: string | null;
  logo_url: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  province: string | null;
  website: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  status?: 'active' | 'paused' | 'blocked';
  status_reason?: string | null;
  show_on_landing?: boolean;
}

export interface JobFieldDto {
  job_field_id: string;
  name: string;
  is_active: boolean;
}

export interface PositionResponseDto {
  position_id: string;
  company_id: string;
  position_name: string;
  description: string | null;
  requirements: string[] | null;
  salary: number | string | null;
  project_topic: string | null;
  capacity: number | null;
  start_date: string | null;
  end_date: string | null;
  status: string;
  job_field_id?: string | null;
  required_skills?: string | null;
  application_deadline?: string | null;
  /** Places already taken: offers plus confirmed internships (R7). */
  taken?: number;
}

export async function getMyAdvisorProfile(): Promise<AdvisorProfileResponseDto> {
  const response = await api.get<AdvisorProfileResponseDto>('/advisors/me');
  return response.data;
}

export async function getMyMentorProfile(): Promise<MentorProfileResponseDto> {
  const response = await api.get<MentorProfileResponseDto>('/mentors/me');
  return response.data;
}

export async function getMyStaffProfile(): Promise<StaffProfileResponseDto> {
  const response = await api.get<StaffProfileResponseDto>('/staffs/me');
  return response.data;
}

export async function getStatisticsOverview(): Promise<StatisticsOverviewDto> {
  const response = await api.get<StatisticsOverviewDto>('/statistics/overview');
  return response.data;
}

export async function getAllCompanies(): Promise<CompanyResponseDto[]> {
  const response = await api.get<CompanyResponseDto[]>('/companies');
  return response.data;
}

export async function getJobFields(): Promise<JobFieldDto[]> {
  const response = await api.get<JobFieldDto[]>('/job-fields');
  return response.data;
}

export interface CompanyProposalDto {
  proposal_id: string;
  company_name: string;
  address: string;
  province: string;
  website: string | null;
  position_name: string;
  job_field_id: string | null;
  job_field_name: string | null;
  job_description: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  start_date: string;
  end_date: string;
  has_attachment: boolean;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  review_note: string | null;
  created_at: string;
}

export type StaffProposalDto = CompanyProposalDto & { student_code: string; student_name: string };

const proposalPath = (id: string) => `/${encodeURIComponent(id)}`;

export const myProposalsApi = {
  list: async () => (await api.get<CompanyProposalDto[]>('/me/company-proposals')).data,
  jobFields: async () => (await api.get<JobFieldDto[]>('/me/company-proposals/job-fields')).data,
  send: async (form: FormData) =>
    (await api.post<CompanyProposalDto>('/me/company-proposals', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })).data,
  cancel: async (id: string) =>
    (await api.post<CompanyProposalDto>(`/me/company-proposals${proposalPath(id)}/cancel`)).data,
  attachment: async (id: string) =>
    (await api.get<{ url: string }>(`/me/company-proposals${proposalPath(id)}/attachment`)).data,
};

export const staffProposalsApi = {
  list: async () => (await api.get<StaffProposalDto[]>('/staffs/company-proposals')).data,
  approve: async (id: string, body: { company_id: string | null; job_field_id: string | null }) =>
    (await api.post<StaffProposalDto>(`/staffs/company-proposals${proposalPath(id)}/approve`, body)).data,
  reject: async (id: string, reason: string) =>
    (await api.post<StaffProposalDto>(`/staffs/company-proposals${proposalPath(id)}/reject`, { reason })).data,
  attachment: async (id: string) =>
    (await api.get<{ url: string }>(`/staffs/company-proposals${proposalPath(id)}/attachment`)).data,
};

export async function getAllPositions(): Promise<PositionResponseDto[]> {
  const response = await api.get<PositionResponseDto[]>('/positions');
  return response.data;
}
