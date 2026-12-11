export type EnumLanguage = 'en' | 'th'

export type EnumFormatter<T extends string = string> = {
  values: Readonly<Record<T, Record<EnumLanguage, string>>>
  fallback?: (value: string) => string
}

export type EnumRegistry = Record<string, EnumFormatter>

const identityFallback = (value: string) => value

export const enumFormatters: EnumRegistry = {
  announcementPriority: {
    values: {
      normal: { en: 'Normal', th: 'ปกติ' },
      important: { en: 'Important', th: 'สำคัญ' },
      critical: { en: 'Critical', th: 'เร่งด่วน' },
    },
    fallback: identityFallback,
  },
  announcementTarget: {
    values: {
      all: { en: 'All groups', th: 'ทุกกลุ่ม' },
      student: { en: 'Students', th: 'นักศึกษา' },
      advisor: { en: 'Advisors', th: 'อาจารย์ที่ปรึกษา' },
      mentor: { en: 'Mentors', th: 'พี่เลี้ยง' },
      staff: { en: 'Staff', th: 'เจ้าหน้าที่' },
    },
    fallback: identityFallback,
  },
  adminUserStatus: {
    values: {
      active: { en: 'Active', th: 'ใช้งานอยู่' },
      pending: { en: 'Pending', th: 'รอเปิดใช้งาน' },
      suspended: { en: 'Suspended', th: 'ถูกระงับ' },
    },
    fallback: identityFallback,
  },
  adminRole: {
    values: {
      admin: { en: 'Administrator', th: 'ผู้ดูแลระบบ' },
      staff: { en: 'Staff', th: 'เจ้าหน้าที่' },
      advisor: { en: 'Advisor', th: 'อาจารย์ที่ปรึกษา' },
      mentor: { en: 'Mentor', th: 'พี่เลี้ยง' },
      student: { en: 'Student', th: 'นักศึกษา' },
    },
    fallback: identityFallback,
  },
  auditStatus: {
    values: {
      success: { en: 'Success', th: 'สำเร็จ' },
      failure: { en: 'Failure', th: 'ไม่สำเร็จ' },
    },
    fallback: identityFallback,
  },
  backupStatus: {
    values: {
      completed: { en: 'Completed', th: 'สำเร็จแล้ว' },
      failed: { en: 'Failed', th: 'ไม่สำเร็จ' },
      pending: { en: 'Pending', th: 'กำลังดำเนินการ' },
      running: { en: 'Running', th: 'กำลังทำงาน' },
    },
    fallback: identityFallback,
  },
  backupArtifact: {
    values: {
      manifest: { en: 'Manifest', th: 'รายการไฟล์' },
      schema: { en: 'Schema', th: 'โครงสร้างฐานข้อมูล' },
      data: { en: 'Data', th: 'ข้อมูล' },
    },
    fallback: identityFallback,
  },
  apiConnection: {
    values: {
      connected: { en: 'Connected', th: 'เชื่อมต่อแล้ว' },
      unavailable: { en: 'Unavailable', th: 'ใช้งานไม่ได้' },
    },
    fallback: identityFallback,
  },
  positionStatus: {
    values: {
      all: { en: 'All statuses', th: 'ทุกสถานะ' },
      open: { en: 'Open', th: 'เปิดรับ' },
      closed: { en: 'Closed', th: 'ปิดรับ' },
    },
    fallback: identityFallback,
  },
  internshipStatus: {
    values: {
      pending: { en: 'Pending', th: 'รอดำเนินการ' },
      applied: { en: 'Applied', th: 'ยื่นใบสมัคร' },
      interview_scheduled: { en: 'Interview scheduled', th: 'นัดสัมภาษณ์แล้ว' },
      waiting_result: { en: 'Waiting for result', th: 'รอผล' },
      accepted: { en: 'Accepted', th: 'ตอบรับแล้ว' },
      placed: { en: 'Placed', th: 'เข้าฝึกงานแล้ว' },
      closed: { en: 'Closed', th: 'ปิด' },
    },
    fallback: identityFallback,
  },
  applicationStatus: {
    values: {
      applied: { en: 'Applied', th: 'ยื่นใบสมัคร' },
      interview_scheduled: { en: 'Interview scheduled', th: 'นัดสัมภาษณ์แล้ว' },
      waiting_result: { en: 'Waiting for result', th: 'รอผล' },
      accepted: { en: 'Accepted', th: 'ตอบรับแล้ว' },
      rejected: { en: 'Rejected', th: 'ปฏิเสธแล้ว' },
    },
    fallback: identityFallback,
  },
  timesheetStatus: {
    values: {
      pending: { en: 'Pending review', th: 'รอตรวจ' },
      approved: { en: 'Approved', th: 'อนุมัติแล้ว' },
      rejected: { en: 'Revision requested', th: 'ส่งแก้ไข' },
    },
    fallback: identityFallback,
  },
  weeklyDiaryStatus: {
    values: {
      pending: { en: 'Pending review', th: 'รอตรวจ' },
      approved: { en: 'Approved', th: 'อนุมัติแล้ว' },
      rejected: { en: 'Revision requested', th: 'ส่งแก้ไข' },
    },
    fallback: identityFallback,
  },
  examinationStatus: {
    values: {
      scheduled: { en: 'Scheduled', th: 'กำหนดแล้ว' },
      completed: { en: 'Completed', th: 'เสร็จสิ้นแล้ว' },
      cancelled: { en: 'Cancelled', th: 'ยกเลิกแล้ว' },
    },
    fallback: identityFallback,
  },
  documentStatus: {
    values: {
      pending: { en: 'Pending', th: 'รอตรวจ' },
      approved: { en: 'Approved', th: 'อนุมัติแล้ว' },
      rejected: { en: 'Rejected', th: 'ไม่ผ่าน' },
      uploaded: { en: 'Uploaded', th: 'อัปโหลดแล้ว' },
      verified: { en: 'Verified', th: 'ยืนยันแล้ว' },
      active: { en: 'Active', th: 'ใช้งานอยู่' },
      submitted: { en: 'Submitted', th: 'ส่งแล้ว' },
    },
    fallback: identityFallback,
  },
  documentType: {
    values: {
      resume: { en: 'Resume', th: 'Resume' },
      transcript: { en: 'Transcript', th: 'Transcript' },
    },
    fallback: identityFallback,
  },
}

export function formatEnumValue(
  registry: EnumRegistry,
  enumName: string,
  value: string,
  language: EnumLanguage
): string {
  const formatter = registry[enumName]
  if (!formatter) return value

  const localized = formatter.values[value]?.[language]
  if (localized) return localized

  return formatter.fallback?.(value) ?? value
}

export function createEnumFormatter<T extends string>(
  enumName: keyof EnumRegistry,
  registry: EnumRegistry = enumFormatters
): (value: T, language: EnumLanguage) => string {
  return (value, language) =>
    formatEnumValue(registry, String(enumName), value, language)
}
