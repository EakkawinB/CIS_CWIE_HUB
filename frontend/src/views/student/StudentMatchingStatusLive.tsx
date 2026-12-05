import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Briefcase, Calendar, CheckCircle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getApiErrorStatus, getMyMatching, type ApplicationResponseDto, type MatchingResponseDto } from '../../services/api';

interface Props {
  onNotify?: (message: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

// Keys the backend can send, plus two UI-only keys so an unexpected value never renders blank.
type StatusKey = ApplicationResponseDto['status'] | 'internship_closed' | 'unknown';

const labels: Record<StatusKey, { th: string; en: string }> = {
  applied: { th: 'ส่งใบสมัครแล้ว', en: 'Applied' },
  interview_scheduled: { th: 'นัดสัมภาษณ์แล้ว', en: 'Interview Scheduled' },
  waiting_result: { th: 'รอผลการพิจารณา', en: 'Waiting for Result' },
  accepted: { th: 'ตอบรับแล้ว', en: 'Accepted' },
  rejected: { th: 'ไม่ผ่านการพิจารณา', en: 'Rejected' },
  internship_closed: { th: 'ปิดการฝึกงานแล้ว', en: 'Internship Closed' },
  unknown: { th: 'ไม่ทราบสถานะ', en: 'Unknown Status' },
};

const resolveStatus = (status: string | null | undefined): StatusKey =>
  status && Object.prototype.hasOwnProperty.call(labels, status)
    ? (status as StatusKey)
    : 'unknown';

const displayDate = (value: string | null, locale: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale);
};

export default function StudentMatchingStatusLive({ onNotify }: Props) {
  const { i18n } = useTranslation();
  const isThai = i18n.language?.startsWith('th');
  const [data, setData] = useState<MatchingResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // silent = background refresh: keep the data already on screen if it fails
  const fetchMatching = useCallback(async (silent: boolean) => {
    if (silent) setRefreshing(true);
    try {
      const response = await getMyMatching();
      setData(response);
      setError(null);
    } catch (requestError) {
      const status = getApiErrorStatus(requestError);
      const message = status === 401
        ? (isThai ? 'กรุณาเข้าสู่ระบบใหม่' : 'Please sign in again.')
        : status === 403
          ? (isThai ? 'บัญชีนี้ไม่มีสิทธิ์ดูสถานะนักศึกษา' : 'This account cannot view student matching status.')
          : status === 404
            ? (isThai ? 'ไม่พบข้อมูลนักศึกษา' : 'Student profile was not found.')
            : (isThai ? 'ไม่สามารถโหลดสถานะการสมัครได้' : 'Unable to load matching status.');
      if (!silent) setError(message);
      onNotify?.(message, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isThai, onNotify]);

  useEffect(() => {
    fetchMatching(false);
  }, [fetchMatching]);

  // Staff can accept/reject while this tab stays open, so refetch when the window
  // regains focus or the tab becomes visible again.
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') fetchMatching(true);
    };
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [fetchMatching]);

  if (loading) return <div className="rounded-2xl border bg-white p-8 text-sm text-slate-500">{isThai ? 'กำลังโหลดสถานะ...' : 'Loading matching status...'}</div>;
  if (error) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>;

  const application = data?.active_application ?? data?.application_history[0] ?? null;
  if (!application && !data?.internship) {
    return <div className="max-w-4xl rounded-2xl border bg-white p-8 text-center shadow-xs"><Briefcase className="mx-auto mb-3 text-slate-300" /><h2 className="font-bold">{isThai ? 'ยังไม่มีใบสมัคร' : 'No application yet'}</h2><p className="mt-1 text-xs text-slate-500">{isThai ? 'เลือกตำแหน่งที่เปิดรับจากหน้า Companies เพื่อเริ่มสมัคร' : 'Choose an open position from Companies to apply.'}</p></div>;
  }

  const internship = data?.internship ?? null;
  const internshipClosed = internship?.status === 'closed';
  // An internship means the application was accepted; a closed internship is no longer active.
  const status: StatusKey = internship
    ? (internshipClosed ? 'internship_closed' : 'accepted')
    : resolveStatus(application?.status);
  const statusLabel = isThai ? labels[status].th : labels[status].en;
  const rejected = application?.status === 'rejected';
  const companyName = application?.company_name?.trim() || (isThai ? 'ไม่ระบุชื่อบริษัท' : 'Company name unavailable');
  const positionName = application?.position_name?.trim() || (isThai ? 'ไม่ระบุตำแหน่งงาน' : 'Position name unavailable');

  return (
    <div className="max-w-4xl space-y-5 rounded-2xl border border-slate-100 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex items-center justify-between gap-2 border-b pb-4"><div><p className="text-[10px] font-bold uppercase text-[#6B122C]">{isThai ? 'สถานะการสมัครฝึกงาน' : 'Application Matching Status'}</p><h2 className="mt-1 text-lg font-bold">{statusLabel}</h2></div><div className="flex items-center gap-2"><button type="button" onClick={() => fetchMatching(true)} disabled={refreshing} className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400 cursor-pointer"><RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />{refreshing ? (isThai ? 'กำลังรีเฟรช...' : 'Refreshing...') : (isThai ? 'รีเฟรช' : 'Refresh')}</button><span className={`rounded-full px-3 py-1 text-[10px] font-bold ${rejected ? 'bg-rose-100 text-rose-700' : status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : status === 'internship_closed' || status === 'unknown' ? 'bg-slate-100 text-slate-600' : 'bg-blue-100 text-blue-700'}`}>{statusLabel}</span></div></div>
      {application && <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold text-slate-400">{isThai ? 'บริษัท / ตำแหน่งงาน' : 'COMPANY / POSITION'}</p><p className="mt-1 text-xs font-semibold">{companyName}</p><p className="mt-0.5 text-xs text-slate-600">{positionName}</p><p className="mt-1 break-all font-mono text-[10px] text-slate-400">{isThai ? 'รหัสตำแหน่ง: ' : 'Position ID: '}{application.position_id}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-[10px] font-bold text-slate-400">{isThai ? 'วันที่สมัคร' : 'APPLIED AT'}</p><p className="mt-1 text-xs font-semibold">{displayDate(application.applied_at, isThai ? 'th-TH' : 'en-US')}</p></div></div>}
      {application?.interview_at && <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-xs"><div className="mb-2 flex items-center gap-2 font-bold text-blue-800"><Calendar className="h-4 w-4" />{isThai ? 'รายละเอียดการสัมภาษณ์' : 'Interview Details'}</div><p>{displayDate(application.interview_at, isThai ? 'th-TH' : 'en-US')}</p><p>{application.interview_channel}</p><p>{application.interview_location ?? '—'}</p>{application.interview_details && <p className="mt-1 text-slate-500">{application.interview_details}</p>}<p className="mt-2 text-slate-500">{isThai ? 'การเข้าร่วม: ' : 'Attendance: '}{application.interview_attended === null ? (isThai ? 'ยังไม่บันทึก' : 'Not recorded') : application.interview_attended ? (isThai ? 'เข้าร่วม' : 'Attended') : (isThai ? 'ไม่เข้าร่วม' : 'Did not attend')}</p></div>}
      {internship && <div className={`rounded-xl border p-4 text-xs ${internshipClosed ? 'border-slate-200 bg-slate-50 text-slate-700' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}><div className="flex items-center gap-2 font-bold"><CheckCircle className="h-4 w-4" />{internshipClosed ? (isThai ? 'ปิดการฝึกงานแล้ว' : 'Internship closed') : (isThai ? 'สร้างสถานะฝึกงานแล้ว' : 'Internship placement created')}</div><p className="mt-1">{isThai ? 'เริ่มฝึกงาน: ' : 'Placed at: '}{displayDate(internship.placed_at, isThai ? 'th-TH' : 'en-US')}</p>{internshipClosed && internship.closed_at && <p className="mt-0.5">{isThai ? 'ปิดเมื่อ: ' : 'Closed at: '}{displayDate(internship.closed_at, isThai ? 'th-TH' : 'en-US')}</p>}</div>}
      {rejected && application?.rejection_reason && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"><div className="flex items-center gap-2 font-bold"><AlertCircle className="h-4 w-4" />{isThai ? 'เหตุผล' : 'Reason'}</div><p className="mt-1">{application.rejection_reason}</p></div>}
      <p className="text-[11px] text-slate-500">{isThai ? 'สถานะมาจาก Backend และนักศึกษาเปลี่ยนสถานะจากหน้านี้ไม่ได้' : 'Status comes from the backend and cannot be changed by the student.'}</p>
    </div>
  );
}
