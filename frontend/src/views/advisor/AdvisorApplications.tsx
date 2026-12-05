import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  acceptApplication,
  getAdvisorApplications,
  getApiErrorDetail,
  getApiErrorStatus,
  getMyPermissions,
  rejectApplicationAsAdvisor,
  type AdvisorApplicationDto,
} from '../../services/api';

interface Props {
  onNotify?: (message: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

const DECIDE_PERMISSION = 'application.decide';

const statusLabels: Record<string, { th: string; en: string }> = {
  applied: { th: 'ส่งใบสมัครแล้ว', en: 'Applied' },
  interview_scheduled: { th: 'นัดสัมภาษณ์แล้ว', en: 'Interview scheduled' },
  waiting_result: { th: 'รอผลการพิจารณา', en: 'Waiting for result' },
  accepted: { th: 'ตอบรับแล้ว', en: 'Accepted' },
  rejected: { th: 'ไม่ผ่านการพิจารณา', en: 'Rejected' },
};

const displayDate = (value: string | null | undefined, locale: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale);
};

export default function AdvisorApplications({ onNotify }: Props) {
  const { i18n } = useTranslation();
  const isThai = i18n.language?.startsWith('th');
  const locale = isThai ? 'th-TH' : 'en-US';

  const [items, setItems] = useState<AdvisorApplicationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [canDecide, setCanDecide] = useState(true);
  const [permissionChecked, setPermissionChecked] = useState(false);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const response = await getAdvisorApplications();
      setItems(response);
      setError(null);
    } catch (requestError) {
      const status = getApiErrorStatus(requestError);
      const detail = getApiErrorDetail(requestError) ?? '';
      const notYourStudent = status === 403 && detail.toLowerCase().includes('not your assigned student');
      const message = status === 401
        ? (isThai ? 'กรุณาเข้าสู่ระบบใหม่' : 'Please sign in again.')
        : notYourStudent
          ? (isThai ? 'ใบสมัครนี้ไม่ใช่ของนักศึกษาในที่ปรึกษาของคุณ' : 'This application belongs to a student who is not assigned to you.')
          : status === 403
            ? (isThai ? 'บัญชีนี้ไม่มีสิทธิ์ดูใบสมัครของนักศึกษา' : 'This account cannot view student applications.')
            : status === 404
              ? (isThai ? 'ไม่พบข้อมูลใบสมัครของนักศึกษาในที่ปรึกษา' : 'No application data was found for your assigned students.')
              : (isThai ? 'โหลดรายการใบสมัครไม่สำเร็จ' : 'Unable to load applications.');
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isThai]);

  useEffect(() => {
    void load();
  }, [load]);

  // Gate the buttons with the permission from /auth/me when the backend sends one.
  useEffect(() => {
    let active = true;
    getMyPermissions()
      .then((permissions) => {
        if (!active) return;
        if (permissions) setCanDecide(permissions.includes(DECIDE_PERMISSION));
        setPermissionChecked(true);
      })
      .catch(() => {
        // No permission list available: keep the buttons and rely on the backend 403.
        if (active) setPermissionChecked(true);
      });
    return () => { active = false; };
  }, []);

  const runDecision = async (applicationId: string, action: () => Promise<unknown>, success: string) => {
    setBusyId(applicationId);
    try {
      await action();
      await load(true);
      onNotify?.(success, 'success');
    } catch (requestError) {
      const status = getApiErrorStatus(requestError);
      const detail = getApiErrorDetail(requestError) ?? '';
      const notYourStudent = status === 403 && detail.toLowerCase().includes('not your assigned student');
      const message = notYourStudent
        ? (isThai ? 'ใบสมัครนี้ไม่ใช่ของนักศึกษาในที่ปรึกษาของคุณ จึงไม่สามารถอนุมัติหรือปฏิเสธได้' : 'This application belongs to a student who is not assigned to you, so it cannot be decided here.')
        : status === 401
          ? (isThai ? 'กรุณาเข้าสู่ระบบใหม่' : 'Please sign in again.')
          : status === 403
            ? (isThai ? 'บัญชีนี้ไม่มีสิทธิ์อนุมัติหรือปฏิเสธใบสมัคร' : 'This account cannot decide applications.')
            : status === 404
              ? (isThai ? 'ไม่พบใบสมัครนี้' : 'Application not found.')
              : status === 409
                ? (isThai ? 'ใบสมัครนี้ถูกดำเนินการไปแล้ว' : 'This application was already decided.')
                : status === 422
                  ? (isThai ? 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบเหตุผลอีกครั้ง' : 'Invalid request data. Please check the reason.')
                  : (isThai ? 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่' : 'Action failed. Please try again.');
      onNotify?.(message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = (applicationId: string) => {
    const trimmed = reason.trim();
    if (!trimmed) {
      onNotify?.(isThai ? 'กรุณากรอกเหตุผลก่อนปฏิเสธใบสมัคร' : 'Please enter a reason before rejecting.', 'warning');
      return;
    }
    setRejectingId(null);
    setReason('');
    void runDecision(
      applicationId,
      () => rejectApplicationAsAdvisor(applicationId, trimmed),
      isThai ? 'ปฏิเสธใบสมัครเรียบร้อยแล้ว' : 'Application rejected.'
    );
  };

  if (loading) {
    return <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">{isThai ? 'กำลังโหลดใบสมัคร...' : 'Loading applications...'}</div>;
  }

  if (error) {
    return (
      <div className="space-y-3">
        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-6 text-sm text-rose-700">{error}</div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {isThai ? 'ลองใหม่' : 'Try again'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in duration-150 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">{isThai ? 'อนุมัติใบสมัครของนักศึกษาในที่ปรึกษา' : 'Applications from your assigned students'}</h3>
          <p className="text-[11px] text-slate-500">{isThai ? `ทั้งหมด ${items.length} ใบสมัคร` : `${items.length} application(s)`}</p>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? (isThai ? 'กำลังรีเฟรช...' : 'Refreshing...') : (isThai ? 'รีเฟรช' : 'Refresh')}
        </button>
      </div>

      {permissionChecked && !canDecide && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{isThai ? 'บัญชีนี้ไม่มีสิทธิ์อนุมัติหรือปฏิเสธใบสมัคร จึงแสดงเฉพาะรายการ' : 'This account does not have the application.decide permission, so the list is read-only.'}</p>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-10 text-center text-sm text-slate-500">
          {isThai ? 'ยังไม่มีใบสมัครรออนุมัติของนักศึกษาในที่ปรึกษา' : 'No applications awaiting approval from your assigned students.'}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {items.map((item) => {
            const busy = busyId === item.application_id;
            const label = statusLabels[item.status];
            const statusText = label ? (isThai ? label.th : label.en) : item.status;
            const deciding = ['applied', 'interview_scheduled', 'waiting_result'].includes(item.status);
            return (
              <article key={item.application_id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{item.student_name || (isThai ? 'ไม่ระบุชื่อนักศึกษา' : 'Student name unavailable')}</h4>
                    <p className="font-mono text-[11px] text-slate-400">{item.student_code || '—'}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold ${item.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : item.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'}`}>
                    {statusText}
                  </span>
                </div>

                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{isThai ? 'บริษัท' : 'Company'}</dt>
                    <dd className="mt-0.5 font-semibold text-[#6B122C]">{item.company_name || (isThai ? 'ไม่ระบุบริษัท' : 'Company unavailable')}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{isThai ? 'ตำแหน่งงาน' : 'Position'}</dt>
                    <dd className="mt-0.5 font-semibold text-slate-700">{item.position_name || (isThai ? 'ไม่ระบุตำแหน่งงาน' : 'Position unavailable')}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-[10px] font-bold uppercase text-slate-400">{isThai ? 'วันที่สมัคร' : 'Applied at'}</dt>
                    <dd className="mt-0.5 text-slate-600">{displayDate(item.applied_at, locale)}</dd>
                  </div>
                </dl>

                {deciding && canDecide && rejectingId !== item.application_id && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runDecision(item.application_id, () => acceptApplication(item.application_id), isThai ? 'อนุมัติใบสมัครเรียบร้อยแล้ว' : 'Application approved.')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {isThai ? 'อนุมัติ' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => { setRejectingId(item.application_id); setReason(''); }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" />
                      {isThai ? 'ปฏิเสธ' : 'Reject'}
                    </button>
                  </div>
                )}

                {deciding && canDecide && rejectingId === item.application_id && (
                  <div className="mt-4 space-y-2 rounded-xl border border-rose-100 bg-rose-50/60 p-3">
                    <label className="block text-[11px] font-bold text-rose-800">
                      {isThai ? 'เหตุผลการปฏิเสธ (จำเป็น)' : 'Reason for rejection (required)'}
                      <textarea
                        rows={3}
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        placeholder={isThai ? 'ระบุเหตุผลที่นักศึกษาควรทราบ' : 'Explain the reason for the student'}
                        className="mt-1 w-full rounded-lg border border-rose-200 bg-white p-2 text-xs font-normal text-slate-700 outline-none focus:ring-2 focus:ring-rose-300"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => confirmReject(item.application_id)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                      >
                        {isThai ? 'ยืนยันการปฏิเสธ' : 'Confirm rejection'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => { setRejectingId(null); setReason(''); }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        {isThai ? 'ยกเลิก' : 'Cancel'}
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
