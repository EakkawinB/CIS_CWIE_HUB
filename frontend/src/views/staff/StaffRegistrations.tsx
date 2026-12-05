import React, { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, RefreshCw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  approveRegistrationRequest,
  getApiErrorStatus,
  getRegistrationRequests,
  rejectRegistrationRequest,
  type RegistrationRequestDto,
  type RegistrationStatus,
} from '../../services/api';

interface Props {
  onNotify?: (message: string, type: 'success' | 'info' | 'warning' | 'error') => void;
}

const filters: RegistrationStatus[] = ['pending', 'approved', 'rejected'];

const displayDate = (value: string | null | undefined, locale: string) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale);
};

export default function StaffRegistrations({ onNotify }: Props) {
  const { i18n } = useTranslation();
  const isThai = i18n.language?.startsWith('th');
  const locale = isThai ? 'th-TH' : 'en-US';

  const [status, setStatus] = useState<RegistrationStatus>('pending');
  const [items, setItems] = useState<RegistrationRequestDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const response = await getRegistrationRequests(status);
      setItems(response);
      setError(null);
    } catch (requestError) {
      const code = getApiErrorStatus(requestError);
      const message = code === 401
        ? (isThai ? 'กรุณาเข้าสู่ระบบใหม่' : 'Please sign in again.')
        : code === 403
          ? (isThai ? 'เฉพาะเจ้าหน้าที่เท่านั้นที่ดูคำขอสมัครใช้งานได้' : 'Staff access is required to view registration requests.')
          : code === 404
            ? (isThai ? 'ไม่พบข้อมูลคำขอสมัครใช้งาน' : 'No registration request data was found.')
            : (isThai ? 'โหลดคำขอสมัครใช้งานไม่สำเร็จ' : 'Unable to load registration requests.');
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isThai, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (requestId: string, action: () => Promise<unknown>, success: string) => {
    setBusyId(requestId);
    try {
      await action();
      await load(true);
      onNotify?.(success, 'success');
    } catch (requestError) {
      const code = getApiErrorStatus(requestError);
      const message = code === 401
        ? (isThai ? 'กรุณาเข้าสู่ระบบใหม่' : 'Please sign in again.')
        : code === 403
          ? (isThai ? 'บัญชีนี้ไม่มีสิทธิ์ดำเนินการคำขอสมัครใช้งาน' : 'This account cannot process registration requests.')
          : code === 404
            ? (isThai ? 'ไม่พบคำขอนี้' : 'Request not found.')
            : code === 409
              ? (isThai ? 'คำขอนี้ถูกดำเนินการไปแล้ว' : 'This request was already processed.')
              : code === 422
                ? (isThai ? 'ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบหมายเหตุอีกครั้ง' : 'Invalid request data. Please check the note.')
                : (isThai ? 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่' : 'Action failed. Please try again.');
      onNotify?.(message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = (requestId: string) => {
    const trimmed = note.trim();
    if (!trimmed) {
      onNotify?.(isThai ? 'กรุณากรอกหมายเหตุก่อนปฏิเสธคำขอ' : 'Please enter a note before rejecting.', 'warning');
      return;
    }
    setRejectingId(null);
    setNote('');
    void runAction(
      requestId,
      () => rejectRegistrationRequest(requestId, trimmed),
      isThai ? 'ปฏิเสธคำขอเรียบร้อยแล้ว' : 'Registration request rejected.'
    );
  };

  const statusLabel = (value: RegistrationStatus) =>
    value === 'pending'
      ? (isThai ? 'รอตรวจสอบ' : 'Pending')
      : value === 'approved'
        ? (isThai ? 'อนุมัติแล้ว' : 'Approved')
        : (isThai ? 'ปฏิเสธแล้ว' : 'Rejected');

  return (
    <div className="space-y-5 animate-in fade-in duration-150 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {filters.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${status === value ? 'bg-blue-600 text-white shadow-xs' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              {statusLabel(value)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          {refreshing ? (isThai ? 'กำลังรีเฟรช...' : 'Refreshing...') : (isThai ? 'รีเฟรช' : 'Refresh')}
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center text-sm text-slate-500">{isThai ? 'กำลังโหลดคำขอสมัครใช้งาน...' : 'Loading registration requests...'}</div>
      ) : error ? (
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
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-100 bg-white p-10 text-center text-sm text-slate-500">
          {status === 'pending'
            ? (isThai ? 'ยังไม่มีคำขอสมัครใช้งานรอตรวจสอบ' : 'No registration requests awaiting review.')
            : (isThai ? 'ไม่พบคำขอในสถานะนี้' : 'No requests with this status.')}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="p-4">{isThai ? 'รหัสนักศึกษา' : 'Student ID'}</th>
                <th className="p-4">{isThai ? 'ชื่อ-นามสกุล' : 'Full name'}</th>
                <th className="p-4">{isThai ? 'อีเมล' : 'Email'}</th>
                <th className="p-4">GPAX</th>
                <th className="p-4">{isThai ? 'วันที่ยื่น' : 'Submitted'}</th>
                <th className="p-4">{isThai ? 'Transcript' : 'Transcript'}</th>
                <th className="p-4 text-right">{isThai ? 'จัดการ' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {items.map((item) => {
                const busy = busyId === item.request_id;
                return (
                  <tr key={item.request_id} className="hover:bg-slate-50/50">
                    <td className="p-4 font-mono text-[11px] text-slate-600">{item.student_code || '—'}</td>
                    <td className="p-4 font-semibold text-slate-900">{item.full_name || (isThai ? 'ไม่ระบุชื่อ' : 'Name unavailable')}</td>
                    <td className="p-4 text-slate-600">{item.email || '—'}</td>
                    <td className="p-4 font-semibold text-[#6B122C]">{item.declared_gpax ?? '—'}</td>
                    <td className="p-4 text-[11px] text-slate-500">{displayDate(item.created_at, locale)}</td>
                    <td className="p-4">
                      {item.transcript_url ? (
                        <a
                          href={item.transcript_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                        >
                          {isThai ? 'เปิดดู' : 'Open'}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">{isThai ? 'ไม่มีไฟล์' : 'No file'}</span>
                      )}
                    </td>
                    <td className="p-4">
                      {status === 'pending' ? (
                        <div className="flex flex-col items-end gap-2">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void runAction(item.request_id, () => approveRegistrationRequest(item.request_id), isThai ? 'อนุมัติคำขอเรียบร้อยแล้ว' : 'Registration request approved.')}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <Check className="h-3 w-3" />
                              {isThai ? 'อนุมัติ' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => { setRejectingId(rejectingId === item.request_id ? null : item.request_id); setNote(''); }}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                            >
                              <X className="h-3 w-3" />
                              {isThai ? 'ปฏิเสธ' : 'Reject'}
                            </button>
                          </div>
                          {rejectingId === item.request_id && (
                            <div className="w-64 space-y-2 rounded-xl border border-rose-100 bg-rose-50/60 p-3 text-left">
                              <label className="block text-[11px] font-bold text-rose-800">
                                {isThai ? 'หมายเหตุ (จำเป็น)' : 'Note (required)'}
                                <textarea
                                  rows={2}
                                  value={note}
                                  onChange={(e) => setNote(e.target.value)}
                                  placeholder={isThai ? 'ระบุเหตุผลที่ผู้สมัครควรทราบ' : 'Explain the reason to the applicant'}
                                  className="mt-1 w-full rounded-lg border border-rose-200 bg-white p-2 text-xs font-normal text-slate-700 outline-none focus:ring-2 focus:ring-rose-300"
                                />
                              </label>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => confirmReject(item.request_id)}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
                                >
                                  {isThai ? 'ยืนยัน' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => { setRejectingId(null); setNote(''); }}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600"
                                >
                                  {isThai ? 'ยกเลิก' : 'Cancel'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="text-right">
                          <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                            {statusLabel(status)}
                          </span>
                          {(item.review_note ?? item.note) && <p className="mt-1 max-w-[220px] text-[10px] text-slate-500">{item.review_note ?? item.note}</p>}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
