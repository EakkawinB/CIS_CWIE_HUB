/**
 * Landing page text from docs/ui-guide.md, with the replacements recorded in
 * CLAUDE.md (R13) where the guide contradicted a decision.
 */
const th = {
  nav: {
    roles: 'บทบาท',
    steps: 'ขั้นตอน',
    positions: 'ตำแหน่งงาน',
    companies: 'สถานประกอบการ',
    eligibility: 'คุณสมบัติ',
    faq: 'คำถามที่พบบ่อย',
    signIn: 'เข้าสู่ระบบ',
    register: 'ลงทะเบียน',
    dashboard: 'เข้าสู่ Dashboard',
    menu: 'เมนู',
    close: 'ปิดเมนู',
    light: 'ใช้ธีมสว่าง',
    dark: 'ใช้ธีมมืด',
  },
  hero: {
    eyebrow: 'สหกิจศึกษา · คณะวิทยาศาสตร์ประยุกต์',
    title: 'ทุกขั้นตอนสหกิจ อยู่ในที่เดียว',
    body: 'สมัครตำแหน่ง ส่งเอกสาร เขียน diary และติดตามการสอบ สำหรับนักศึกษา อาจารย์ พี่เลี้ยง และเจ้าหน้าที่ภาควิชา',
    rotatingLead: 'ที่เดียวสำหรับ',
    words: ['สมัครตำแหน่ง', 'ส่งเอกสาร', 'เขียน Diary', 'ติดตามผลสอบ'],
    wordsSentence: 'สมัครตำแหน่ง ส่งเอกสาร เขียน Diary และติดตามผลสอบ',
  },
  roles: {
    title: 'ใช้งานได้ทุก role',
    lead: 'เข้าระบบครั้งเดียว เห็นงานของตัวเองทันที',
    items: [
      { title: 'นักศึกษา', body: 'สมัครงาน ส่งเอกสาร เขียน diary บนมือถือได้' },
      { title: 'อาจารย์ที่ปรึกษา', body: 'ดูรายชื่อนักศึกษาและคิวตรวจ diary' },
      { title: 'พี่เลี้ยงจากบริษัท', body: 'ตรวจ timesheet และประเมินผลนักศึกษาที่ดูแล' },
      { title: 'เจ้าหน้าที่ภาควิชา', body: 'อนุมัติคำขอ จัดตารางสอบ ติดตามทุกขั้น' },
    ],
  },
  steps: {
    title: 'ขั้นตอนสหกิจ',
    items: [
      { title: 'ลงทะเบียน แล้วเจ้าหน้าที่ภาควิชาอนุมัติ', body: 'กรอก GPAX หน่วยกิตสะสม และแนบ transcript' },
      { title: 'สมัครตำแหน่งงาน', body: 'เลือกได้หลายตำแหน่งตามรอบที่เปิด' },
      { title: 'บริษัทตอบรับ และส่งเอกสาร', body: 'หนังสือส่งตัว และแบบฟอร์มของบริษัท' },
      { title: 'ฝึกงาน และเขียน diary', body: 'อาจารย์ที่ปรึกษาตรวจทุกสัปดาห์' },
      { title: 'นิเทศ และสอบ', body: 'ดูตารางสอบที่ภาควิชาจัดให้' },
      { title: 'ส่งรายงาน ปิดรอบ', body: 'อาจารย์และพี่เลี้ยงประเมิน แล้วเจ้าหน้าที่ภาควิชาประกาศผล' },
    ],
  },
  positions: {
    title: 'ตำแหน่งที่เปิดรับ',
    lead: 'ตัวอย่างตำแหน่ง login แล้วดูทั้งหมดและสมัครได้',
    closes: 'ปิดรับ',
    noDeadline: 'ไม่กำหนดวันปิดรับ',
    empty: 'ยังไม่มีตำแหน่งที่เปิดรับในขณะนี้',
  },
  companies: {
    title: 'สถานประกอบการที่ร่วมโครงการ',
    empty: 'ยังไม่มีสถานประกอบการที่จะแสดง',
  },
  eligibility: {
    title: 'เช็กคุณสมบัติเบื้องต้น',
    lead: 'คำนวณในเครื่องของคุณ ระบบไม่เก็บค่าที่กรอก',
    gpax: 'GPAX',
    credits: 'หน่วยกิตสะสม',
    pass: 'ผ่านเกณฑ์เบื้องต้น',
    fail: 'ยังไม่ผ่านเกณฑ์เบื้องต้น',
    gpaxRule: (value: string) => `GPAX ≥ ${value}`,
    creditsRule: (value: number) => `หน่วยกิต ≥ ${value}`,
    and: ' และ',
    unsetBoth: 'เกณฑ์นี้ยังไม่ประกาศ',
    unsetGpax: 'เกณฑ์ GPAX ยังไม่ประกาศ',
    unsetCredits: 'เกณฑ์หน่วยกิตยังไม่ประกาศ',
  },
  faq: {
    title: 'คำถามที่พบบ่อย',
    items: [
      { q: 'ใครใช้ระบบนี้ได้บ้าง', a: 'นักศึกษา อาจารย์ พี่เลี้ยงจากบริษัท และเจ้าหน้าที่ภาควิชา แต่ละคนเห็นเมนูตาม role' },
      { q: 'ต้องตั้งรหัสผ่านไหม', a: 'ไม่ต้อง เข้าด้วย SSO ICIT หรือรหัส OTP ทางอีเมล' },
      { q: 'ลงทะเบียนแล้วใช้ได้เลยไหม', a: 'เข้าสู่ระบบด้วยอีเมลมหาวิทยาลัย กรอกฟอร์ม แล้วรอเจ้าหน้าที่ภาควิชาอนุมัติ' },
    ],
  },
  cta: {
    title: 'พร้อมเริ่มสหกิจแล้วหรือยัง',
    lead: 'นักศึกษาใหม่เข้าสู่ระบบด้วยอีเมลมหาวิทยาลัยเพื่อลงทะเบียน',
  },
  loadError: 'โหลดข้อมูลไม่สำเร็จ',
  retry: 'ลองใหม่',
  loading: 'กำลังโหลด',
}

const en: typeof th = {
  nav: {
    roles: 'Roles',
    steps: 'Steps',
    positions: 'Positions',
    companies: 'Companies',
    eligibility: 'Eligibility',
    faq: 'FAQ',
    signIn: 'Sign in',
    register: 'Register',
    dashboard: 'Go to Dashboard',
    menu: 'Menu',
    close: 'Close menu',
    light: 'Use light theme',
    dark: 'Use dark theme',
  },
  hero: {
    eyebrow: 'Cooperative education · Faculty of Applied Science',
    title: 'Every co-op step in one place',
    body: 'Apply for positions, submit documents, write your diary and track exams, for students, advisors, mentors and department staff',
    rotatingLead: 'One place for',
    words: ['applying', 'documents', 'your diary', 'exam results'],
    wordsSentence: 'applying, documents, your diary and exam results',
  },
  roles: {
    title: 'Built for every role',
    lead: 'Sign in once and see your own work',
    items: [
      { title: 'Students', body: 'Apply, submit documents and write your diary, even on mobile' },
      { title: 'Advisors', body: 'See your students and their diaries to review' },
      { title: 'Company mentors', body: 'Review timesheets and assess your students' },
      { title: 'Department staff', body: 'Approve requests, schedule exams, track every step' },
    ],
  },
  steps: {
    title: 'Co-op steps',
    items: [
      { title: 'Register, then department staff approve', body: 'Enter GPAX and credits earned, and attach your transcript' },
      { title: 'Apply for positions', body: 'Pick several positions in an open round' },
      { title: 'Offer and documents', body: 'Referral letter and company forms' },
      { title: 'Work and write your diary', body: 'Your advisor reviews it weekly' },
      { title: 'Supervision and exam', body: 'See the exam timetable your department sets' },
      { title: 'Final report', body: 'Advisor and mentor assess, then department staff publish results' },
    ],
  },
  positions: {
    title: 'Open positions',
    lead: 'A few examples. Sign in to see all and apply',
    closes: 'Closes',
    noDeadline: 'No closing date',
    empty: 'No open positions right now',
  },
  companies: {
    title: 'Partner companies',
    empty: 'No partner companies to show yet',
  },
  eligibility: {
    title: 'Check if you qualify',
    lead: 'Checked on your device. Nothing you enter is saved',
    gpax: 'GPAX',
    credits: 'Credits earned',
    pass: 'You meet the basic rules',
    fail: 'You do not meet the basic rules yet',
    gpaxRule: (value: string) => `GPAX ≥ ${value}`,
    creditsRule: (value: number) => `credits ≥ ${value}`,
    and: ' and ',
    unsetBoth: 'This rule has not been announced yet',
    unsetGpax: 'The GPAX rule has not been announced yet',
    unsetCredits: 'The credits rule has not been announced yet',
  },
  faq: {
    title: 'FAQ',
    items: [
      { q: 'Who can use the system?', a: 'Students, advisors, company mentors and department staff. Each sees the menu for their role' },
      { q: 'Do I need a password?', a: 'No. Sign in with ICIT SSO or an email OTP' },
      { q: 'Can I use it right after registering?', a: 'Sign in with your university email, fill in the form, then wait for department staff approval' },
    ],
  },
  cta: {
    title: 'Ready to start your co-op?',
    lead: 'New students sign in with their university email to register',
  },
  loadError: 'Could not load this data',
  retry: 'Try again',
  loading: 'Loading',
}

export const landingCopy = { th, en }
export type LandingCopy = typeof th
