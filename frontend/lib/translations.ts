export type Language = 'en' | 'th'

export const translations = {
  en: {
    authBoundary: {
      loading: 'Checking your access…',
      redirecting: 'Redirecting to login…',
      accessDenied: 'You do not have permission to open this area.',
      unauthorizedTitle: 'Access denied',
      unauthorizedDescription: 'Your current role does not have access to this resource.',
      backToDashboard: 'Back to dashboard',
      backToHome: 'Back to home',
      administratorHelp: 'If you believe this is an error, contact your administrator.',
      loadingExperience: 'Loading your CWIE workspace…',
      cooperativeEducationPlatform: 'Cooperative Education Platform',
      sso: {
        completing: 'Completing ICIT SSO sign in...',
        wait: 'Verifying your KMUTNB account, please wait.',
        failedTitle: 'ICIT SSO sign in failed',
        backToLogin: 'Back to sign in',
        errors: {
          noAccount: 'This KMUTNB account is not registered in CIS CWIE Hub yet. Please contact the department staff.',
          accessDenied: 'The sign in was cancelled or ICIT SSO denied the request.',
          notConfigured: 'ICIT SSO is not configured yet. Please contact the system administrator.',
          unavailable: 'ICIT SSO is unavailable right now. Please try again later.',
          invalidState: 'The sign in session expired or could not be verified. Please start again.',
          invalidResponse: 'ICIT SSO returned an incomplete response. Please try again.',
          unknown: 'An unexpected error occurred during ICIT SSO sign in.',
        },
      },
    },

    // Navigation
    nav: {
      announcements: 'Announcements',
      eligibility: 'Eligibility',
      workflow: 'Workflow',
      faq: 'FAQ',
      login: 'Login',
      register: 'Register',
      language: 'TH | EN',
      guest: 'Guest',
      contact: 'Contact',
    },

    // Hero
    hero: {
      signIn: 'Sign in',
      startTitle: 'How students get started',
      startSteps: [
        { title: 'Request an account', detail: 'Student ID and transcript, GPAX 2.25 or higher.' },
        { title: 'Staff review the request', detail: 'The account opens once it is approved.' },
        { title: 'Sign in', detail: 'University email with a one-time password, or ICIT SSO.' },
        { title: 'Choose a company and apply', detail: 'One active application at a time.' },
      ],
      title: 'CIS CWIE Hub',
      subtitle: 'Cooperative and Work-Integrated Education Management System',
      description: 'Where students, advisors, workplace mentors and department staff follow a cooperative education placement.',
    },

    // Announcements
    announcements: {
      title: 'Latest Announcements',
      empty: 'There are no announcements right now.',
    },

    // Upcoming Events
    events: {
      title: 'Upcoming CWIE Events',
      empty: 'There are no upcoming events right now.',
    },

    // Eligibility Checker
    eligibility: {
      title: 'Check Your CWIE Eligibility',
      description:
        'Get a quick indication before you sign in. Official verification happens securely inside your workspace.',
      minRequirements: 'Minimum requirements',
      enterInfo:
        'Enter your latest academic information to see whether you meet the baseline CWIE criteria.',
      gpa: 'Cumulative GPA',
      credits: 'Completed credits',
      gpaPlaceholder: 'e.g. 3.25',
      creditsPlaceholder: 'e.g. 84',
      verify: 'Verify Eligibility',
      congratulations: 'Congratulations!',
      congratulationsDesc: 'You meet the minimum CWIE requirements.',
      gpaPass: 'GPA requirement passed',
      creditPass: 'Credit requirement passed',
      continueLogin: 'Continue to Login',
      notMeet: "Don't worry!",
      notMeetDesc: 'You have not met the requirements yet.',
      gap: 'Gap',
      missing: 'Missing',
      keepWorking: 'Keep working hard. You will be ready soon.',
      demoOnly: 'This checker is for demonstration only and does not create an application.',
      officialTitle: 'Official criteria',
      officialNote:
        'Registration requires GPAX 2.25 or higher and a transcript (PDF, JPG or PNG, up to 5 MB). Staff review every request before the account is activated.',
    },

    // Partner Companies
    companies: {
      eyebrow: 'Industry Partners',
      title: 'Trusted by Leading Companies',
      description:
        'Building strong pathways from university learning to meaningful professional experience.',
    },

    // Features
    features: {
      title: 'Why CIS CWIE Hub',
      description: 'What you can do in the system today.',
      paperless: 'Application documents',
      paperlessDesc: 'Keep your transcript and resume with your account instead of passing paper copies around.',
      matching: 'Apply for a placement',
      matchingDesc: 'Browse companies with open positions and submit your application online.',
      monitoring: 'Weekly diary and timesheet',
      monitoringDesc: 'Students submit them online; advisors review diaries and mentors review timesheets.',
      evaluation: 'Mentor evaluation',
      evaluationDesc: 'Workplace mentors record the internship evaluation in the system.',
      multiLanguage: 'Thai and English',
      multiLanguageDesc: 'Switch language at any time.',
    },

    // Workflow
    workflow: {
      title: 'The CWIE process',
      description: 'Nine stages, from your profile to the final evaluation.',
      steps: [
        'Complete Profile',
        'Resume Submission',
        'Student–Company Matching',
        'Upload Documents',
        'Company Confirmation',
        'Internship',
        'Progress Monitoring',
        'Evaluation',
        'Completion',
      ],
    },

    // Statistics
    statistics: {
      students: 'Students',
      advisors: 'Advisors',
      companies: 'Companies',
    },

    // FAQ
    faq: {
      title: 'Frequently Asked Questions',
      q1: 'How do I login?',
      a1: 'Select Sign in, then use your KMUTNB university email with a one-time password, or ICIT SSO.',
      q3: 'How does OTP work?',
      a3: 'Enter your university email and we will send a time-limited one-time password. Enter that code to access your workspace securely.',
      q4: 'What documents are required?',
      a4: 'Requirements vary by stage, but typically include your resume, academic record, application, agreement, and internship reports.',
      q5: 'How can I contact staff?',
      a5: 'Use the department email or telephone number at the bottom of this page.',
    },

    // CTA
    cta: {
      title: 'Ready to Start Your Cooperative Education Journey?',
      subtitle: 'Manage your CWIE experience in one trusted platform.',
      loginNow: 'Login Now',
    },

    // Footer
    footer: {
      about: 'Department of Computer and Information Science',
      university: "King Mongkut's University of Technology North Bangkok",
      quickLinks: 'Quick Links',
      footerContact: 'Contact',
      address: 'Department of Computer and Information Science, Faculty of Applied Science, King Mongkut\'s University of Technology North Bangkok, Bang Sue, Bangkok 10800',
      email: 'cis@kmutnb.ac.th',
      phone: '02-555-2000 ext. 4601, 4602',
      copyright: '© 2026 CIS KMUTNB. All rights reserved.',
      privacyPolicy: 'Privacy Policy',
      help: 'Help',
    },

    // Login Page - Left Section
    loginPage: {
      title: 'Sign in to your CWIE workspace',
      description: 'For students, advisors, workplace mentors and department staff.',
      benefit1: 'Submit and review documents online',
      benefit2: 'Weekly diaries and timesheets in one place',
      benefit3: 'Sign in with a one-time password or ICIT SSO',
      criteria: 'Registration: GPAX 2.25 minimum · Transcript required',
      footer: 'Department of Computer and Information Science · KMUTNB',
    },

    // Login Card
    login: {
      backHome: 'Back to Home',
      signIn: 'Sign in to CIS CWIE Hub',
      accessWorkspace: 'Access your cooperative education workspace',
      universityEmail: 'University Email',
      emailPlaceholder: 'student@mail.kmutnb.ac.th',
      sendOTP: 'Send One-Time Password',
      otpSent: 'A 6-digit code was sent to',
      oneTimePassword: 'One-Time Password',
      otpPlaceholder: '000000',
      verifySignIn: 'Verify & Sign In',
      differentEmail: 'Use a different email',
      orContinueWith: 'OR CONTINUE WITH',
      continueGoogle: 'Continue with Google',
      loginSSO: 'Login with ICIT SSO',
      connecting: 'Connecting...',
      accessRestricted:
        'Access is restricted to authorized KMUTNB users only. Only approved university email domains are accepted.',

      // KMUTNB ICIT SSO handoff page (/login/sso)
      sso: {
        completing: 'Completing ICIT SSO sign in...',
        wait: 'Verifying your KMUTNB account, please wait.',
        failedTitle: 'ICIT SSO sign in failed',
        backToLogin: 'Back to sign in',
        errors: {
          registrationPending: 'Your registration request is waiting for approval',
          registrationRequired: 'Register and wait for approval before you can sign in',
          noAccount:
            'This KMUTNB account is not registered in CIS CWIE Hub yet. Please contact the department staff.',
          accessDenied: 'The sign in was cancelled or ICIT SSO denied the request.',
          notConfigured:
            'ICIT SSO is not configured yet. Please contact the system administrator.',
          unavailable: 'ICIT SSO is unavailable right now. Please try again later.',
          invalidState:
            'The sign in session expired or could not be verified. Please start again.',
          invalidResponse:
            'ICIT SSO returned an incomplete response. Please try again.',
          unknown: 'An unexpected error occurred during ICIT SSO sign in.',
        },
      },

      // Error Messages
      errors: {
        fetchFailed: 'Failed to fetch',
        networkError: 'Network error. Please check your connection.',
        invalidEmail: 'Please enter a valid email address',
        invalidOTP: 'Please enter a valid 6-digit OTP',
        otpExpired: 'OTP has expired. Please request a new one.',
        otpInvalid: 'OTP is incorrect or expired',
        accessDenied: 'You do not have permission to access this system',
        userNotFound: 'Email not found in the system',
        rateLimited: 'Too many requests. Please try again later.',
        otpLocked: 'Too many incorrect OTP attempts. This account is temporarily locked. Please try again later.',
        unknownError: 'An unexpected error occurred',
        otpSendFailed: 'Failed to send OTP. Please try again.',
        otpVerifyFailed: 'Failed to verify OTP. Please try again.',
        emailRequired: 'Email address is required',
        otpRequired: 'OTP code is required',
        registrationPending: 'Your registration request is waiting for approval',
        registrationRequired: 'Register and wait for approval before you can sign in',
        requestTimeout: 'Request timed out. Please try again.',
        ssoNotConfigured:
          'ICIT SSO is not configured yet. Please contact the system administrator.',
        ssoUnavailable: 'ICIT SSO is unavailable right now. Please try again later.',
      },

      // Success Messages
      success: {
        otpSent: 'OTP sent successfully! Check your email.',
        otpVerified: 'OTP verified successfully!',
        loginSuccess: 'Sign in successful!',
        operationSuccess: 'Operation successful!',
      },
    },

    // Registration request (Wave 2)
    register: {
      tabLogin: 'Sign in',
      tabRegister: 'Register',
      title: 'Request a CWIE account',
      subtitle: 'Staff review your request and activate your account.',
      criteria: 'Minimum GPAX 2.25',
      studentCode: 'Student ID',
      studentCodePlaceholder: 'e.g. 65010001',
      fullName: 'Full name',
      fullNamePlaceholder: 'e.g. Somchai Jaidee',
      email: 'University email',
      emailPlaceholder: 'student@mail.kmutnb.ac.th',
      gpax: 'GPAX',
      gpaxPlaceholder: 'e.g. 2.75',
      transcript: 'Transcript',
      transcriptHint: 'PDF, JPG or PNG, up to 5 MB.',
      transcriptChoose: 'Choose file',
      transcriptNone: 'No file selected',
      submit: 'Submit request',
      submitting: 'Submitting...',
      successTitle: 'Request submitted',
      successDesc: 'Your request was submitted. Please wait for staff to review it.',
      backToLogin: 'Back to sign in',
      errors: {
        required: 'Please fill in every required field.',
        studentCode: 'Student ID must be 8-13 digits.',
        email: 'Please enter a valid email address.',
        gpaxInvalid: 'GPAX must be a number between 0.00 and 4.00.',
        gpaxTooLow: 'GPAX is below the 2.25 minimum requirement.',
        fileType: 'Transcript must be a PDF, JPG or PNG file.',
        fileTooLarge: 'Transcript must be 5 MB or smaller.',
        studentNotFound: 'This student ID was not found in the university records.',
        duplicate: 'A request for this student or email already exists.',
        invalidFile: 'The uploaded file was rejected. Please check the file and try again.',
        network: 'Network error. Please check your connection and try again.',
        unknown: 'Could not submit the request. Please try again.',
      },
    },

    // OTP Verification Modal
    otpModal: {
      title: 'Verify Your Email',
      description: 'We\'ve sent a 6-digit verification code to your email.',
      enterCode: 'Enter verification code',
      verify: 'Verify',
      verifying: 'Verifying...',
      didntGet: 'Didn\'t get it?',
      resendIn: 'Resend in',
      resendCode: 'Resend code',
      backToLogin: 'Back to Login',
      sending: 'Sending...',
      emailVerified: 'Email verified successfully!',
      newCodeSent: 'New code sent to your email',
      close: 'Close',
      showEmail: 'Show email',
      hideEmail: 'Hide email',
    },

    // Site Header
    siteHeader: {
      cooperative: 'Cooperative Education',
    },

    // Announcements Data
    announcementsList: [
      {
        tag: 'Application',
        title: 'Internship Application Round',
        date: 'Aug 12, 2026',
        desc: 'Round 2 applications for Term 2/2026 are now open for eligible students.',
      },
      {
        tag: 'Deadline',
        title: 'Document Submission Deadline',
        date: 'Aug 20, 2026',
        desc: 'Submit CWIE agreement and insurance forms before the closing date.',
      },
      {
        tag: 'Workshop',
        title: 'Resume Workshop',
        date: 'Aug 25, 2026',
        desc: 'Learn how to build a standout resume with our career advisors.',
      },
      {
        tag: 'Schedule',
        title: 'Interview Schedule Released',
        date: 'Sep 01, 2026',
        desc: 'Company interview slots have been published in your dashboard.',
      },
      {
        tag: 'Recruitment',
        title: 'Company Recruitment Fair',
        date: 'Sep 08, 2026',
        desc: 'Meet 15+ partner companies recruiting CWIE students this term.',
      },
    ],

    // Events Data
    eventsList: [
      {
        day: '25',
        month: 'AUG',
        title: 'Resume Workshop',
        time: '13:00 – 16:00',
        place: 'CIS Lab 4, Floor 6',
        label: 'Career Prep',
      },
      {
        day: '03',
        month: 'SEP',
        title: 'CIS Career Fair 2026',
        time: '09:00 – 16:30',
        place: 'Navamindra Hall',
        label: 'Networking',
      },
      {
        day: '12',
        month: 'SEP',
        title: 'Mock Interview Day',
        time: '10:00 – 15:00',
        place: 'CIS Meeting Room',
        label: 'Practice',
      },
    ],
  },

  th: {
    authBoundary: {
      loading: 'กำลังตรวจสอบสิทธิ์การเข้าใช้งาน…',
      redirecting: 'กำลังพาไปยังหน้าเข้าสู่ระบบ…',
      accessDenied: 'บทบาทปัจจุบันของคุณไม่มีสิทธิ์เข้าใช้งานส่วนนี้',
      unauthorizedTitle: 'ไม่มีสิทธิ์เข้าใช้งาน',
      unauthorizedDescription: 'บทบาทปัจจุบันของคุณไม่มีสิทธิ์เข้าถึงทรัพยากรนี้',
      backToDashboard: 'กลับไปหน้าควบคุม',
      backToHome: 'กลับไปหน้าแรก',
      administratorHelp: 'หากคุณเชื่อว่าเป็นข้อผิดพลาด โปรดติดต่อผู้ดูแลระบบ',
      loadingExperience: 'กำลังโหลดพื้นที่ทำงาน CWIE…',
      cooperativeEducationPlatform: 'ระบบจัดการสหกิจศึกษา',
      sso: {
        completing: 'กำลังเข้าสู่ระบบด้วย ICIT SSO...',
        wait: 'กำลังตรวจสอบบัญชี KMUTNB ของคุณ กรุณารอสักครู่',
        failedTitle: 'เข้าสู่ระบบด้วย ICIT SSO ไม่สำเร็จ',
        backToLogin: 'กลับไปเข้าสู่ระบบ',
        errors: {
          noAccount: 'บัญชี KMUTNB นี้ยังไม่ลงทะเบียนใน CIS CWIE Hub กรุณาติดต่อเจ้าหน้าที่ภาควิชา',
          accessDenied: 'การเข้าถึงถูกยกเลิก หรือ ICIT SSO ไม่อนุมัติคำขอ',
          notConfigured: 'ยังไม่ได้ตั้งค่า ICIT SSO กรุณาติดต่อผู้ดูแลระบบ',
          unavailable: 'ICIT SSO ไม่พร้อมใช้งานในขณะนี้ กรุณาลองใหม่ภายหลัง',
          invalidState: 'เซสชันการเข้าสู่ระบบหมดอายุหรือตรวจสอบไม่ผ่าน กรุณาเริ่มต้นใหม่',
          invalidResponse: 'ICIT SSO ส่งข้อมูลกลับมาไม่ครบ กรุณาลองใหม่อีกครั้ง',
          unknown: 'เกิดข้อผิดพลาดที่ไม่คาดคิดระหว่างเข้าสู่ระบบด้วย ICIT SSO',
        },
      },
    },

    // Navigation
    nav: {
      announcements: 'ประกาศ',
      eligibility: 'คุณสมบัติ',
      workflow: 'ขั้นตอน',
      faq: 'คำถามที่พบบ่อย',
      login: 'เข้าสู่ระบบ',
      register: 'สมัครใช้งาน',
      language: 'TH | EN',
      guest: 'ผู้เยี่ยมชม',
      contact: 'ติดต่อ',
    },

    // Hero
    hero: {
      signIn: 'เข้าสู่ระบบ',
      startTitle: 'นักศึกษาเริ่มใช้งานอย่างไร',
      startSteps: [
        { title: 'ส่งคำขอสมัครใช้งาน', detail: 'ใช้รหัสนักศึกษาและ Transcript โดยมี GPAX ตั้งแต่ 2.25' },
        { title: 'เจ้าหน้าที่ตรวจสอบคำขอ', detail: 'บัญชีจะเปิดใช้งานเมื่อได้รับอนุมัติ' },
        { title: 'เข้าสู่ระบบ', detail: 'ใช้อีเมลมหาวิทยาลัยรับรหัสใช้ครั้งเดียว หรือ ICIT SSO' },
        { title: 'เลือกบริษัทและสมัคร', detail: 'สมัครได้ครั้งละหนึ่งแห่ง' },
      ],
      title: 'CIS CWIE Hub',
      subtitle: 'ระบบจัดการสหกิจศึกษาและการศึกษาเชิงบูรณาการกับการทำงาน',
      description: 'ที่ที่นักศึกษา อาจารย์ที่ปรึกษา พี่เลี้ยง และเจ้าหน้าที่ภาควิชา ใช้ติดตามการฝึกสหกิจร่วมกัน',
    },

    // Announcements
    announcements: {
      title: 'ประกาศล่าสุด',
      empty: 'ขณะนี้ยังไม่มีประกาศ',
    },

    // Upcoming Events
    events: {
      title: 'กิจกรรม CWIE ที่กำลังจะมาถึง',
      empty: 'ขณะนี้ยังไม่มีกิจกรรมที่กำลังจะมาถึง',
    },

    // Eligibility Checker
    eligibility: {
      title: 'ตรวจสอบคุณสมบัติสหกิจศึกษา',
      description: 'ลองตรวจเบื้องต้นก่อนสมัคร ผลอย่างเป็นทางการมาจากการตรวจคำขอโดยเจ้าหน้าที่',
      minRequirements: 'ข้อกำหนดขั้นต่ำ',
      enterInfo: 'กรอกผลการเรียนล่าสุดเพื่อดูว่าผ่านเกณฑ์ขั้นต่ำหรือไม่',
      gpa: 'เกรดเฉลี่ยสะสม',
      credits: 'หน่วยกิตที่เรียนแล้ว',
      gpaPlaceholder: 'เช่น 3.25',
      creditsPlaceholder: 'เช่น 84',
      verify: 'ตรวจสอบคุณสมบัติ',
      congratulations: 'ยินดีด้วย!',
      congratulationsDesc: 'คุณผ่านเกณฑ์ขั้นต่ำของสหกิจศึกษา',
      gpaPass: 'ผ่านเกณฑ์เกรดเฉลี่ย',
      creditPass: 'ผ่านเกณฑ์หน่วยกิต',
      continueLogin: 'ไปหน้าเข้าสู่ระบบ',
      notMeet: 'ยังไม่ผ่านเกณฑ์',
      notMeetDesc: 'ดูส่วนที่ยังขาดด้านล่าง',
      gap: 'ยังขาด',
      missing: 'ยังขาด',
      keepWorking: 'ตรวจสอบอีกครั้งได้เมื่อผลการเรียนเปลี่ยน',
      demoOnly: 'ตัวตรวจสอบนี้ใช้เพื่อการสาธิตเท่านั้นและไม่เชื่อมต่อกับฐานข้อมูลของมหาวิทยาลัย',
      officialTitle: 'เกณฑ์ทางการ',
      officialNote:
        'การสมัครใช้งานต้องมี GPAX ไม่ต่ำกว่า 2.25 และแนบ Transcript (PDF, JPG หรือ PNG ไม่เกิน 5 MB) เจ้าหน้าที่จะตรวจสอบทุกคำขอก่อนเปิดบัญชี',
    },

    // Partner Companies
    companies: {
      eyebrow: 'คู่ค้าอุตสาหกรรม',
      title: 'เชื่อถือโดยบริษัทชั้นนำ',
      description:
        'สร้างเส้นทางที่มั่นคงจากการเรียนรู้ที่มหาวิทยาลัยไปสู่ประสบการณ์ทางวิชาชีพที่มีความหมาย',
    },

    // Features
    features: {
      title: 'ระบบนี้ทำอะไรได้',
      description: 'สิ่งที่ใช้งานได้ในระบบตอนนี้',
      paperless: 'เอกสารประกอบการสมัคร',
      paperlessDesc: 'เก็บ Transcript และ Resume ไว้กับบัญชีของคุณ ไม่ต้องส่งสำเนากระดาษ',
      matching: 'สมัครตำแหน่งฝึกงาน',
      matchingDesc: 'ดูบริษัทที่เปิดรับและส่งใบสมัครออนไลน์',
      monitoring: 'บันทึกประจำสัปดาห์และใบลงเวลา',
      monitoringDesc: 'นักศึกษาส่งออนไลน์ อาจารย์ตรวจบันทึก พี่เลี้ยงตรวจใบลงเวลา',
      evaluation: 'การประเมินโดยพี่เลี้ยง',
      evaluationDesc: 'พี่เลี้ยงบันทึกผลประเมินการฝึกงานในระบบ',
      multiLanguage: 'ภาษาไทยและอังกฤษ',
      multiLanguageDesc: 'สลับภาษาได้ตลอดเวลา',
    },

    // Workflow
    workflow: {
      title: 'ขั้นตอนสหกิจศึกษา',
      description: 'เก้าขั้นตอน ตั้งแต่จัดทำประวัติจนถึงประเมินผล',
      steps: [
        'จัดทำประวัติส่วนตัว',
        'ส่ง Resume',
        'จับคู่นักศึกษากับบริษัท',
        'อัปโหลดเอกสาร',
        'บริษัทยืนยันรับ',
        'ฝึกงาน',
        'ติดตามความก้าวหน้า',
        'ประเมินผล',
        'เสร็จสิ้นสหกิจศึกษา',
      ],
    },

    // Statistics
    statistics: {
      students: 'นักศึกษา',
      advisors: 'อาจารย์ที่ปรึกษา',
      companies: 'สถานประกอบการ',
    },

    // FAQ
    faq: {
      title: 'คำถามที่พบบ่อย',
      q1: 'เข้าสู่ระบบอย่างไร',
      a1: 'เลือก “เข้าสู่ระบบ” แล้วใช้อีเมลมหาวิทยาลัย (KMUTNB) รับรหัสใช้ครั้งเดียว หรือเข้าผ่าน ICIT SSO',
      q3: 'รหัส OTP ใช้อย่างไร',
      a3: 'กรอกอีเมลมหาวิทยาลัย ระบบจะส่งรหัสใช้ครั้งเดียวซึ่งมีเวลาจำกัดไปให้ แล้วนำรหัสนั้นมากรอกเพื่อเข้าสู่ระบบ',
      q4: 'ต้องใช้เอกสารอะไรบ้าง',
      a4: 'ขึ้นกับแต่ละขั้นตอน โดยทั่วไปมี Resume ใบแสดงผลการเรียน ใบสมัคร หนังสือข้อตกลง และรายงานการฝึกงาน',
      q5: 'ติดต่อเจ้าหน้าที่ได้อย่างไร',
      a5: 'ติดต่อภาควิชาทางอีเมลหรือโทรศัพท์ตามที่ระบุด้านล่างของหน้านี้',
    },

    // CTA
    cta: {
      title: 'พร้อมเริ่มสหกิจศึกษาแล้วหรือยัง',
      subtitle: 'สมัครใช้งานหรือเข้าสู่ระบบเพื่อดำเนินการต่อ',
      loginNow: 'เข้าสู่ระบบ',
    },

    // Footer
    footer: {
      about: 'ภาควิชาวิทยาการคอมพิวเตอร์และสารสนเทศ',
      university: 'มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ',
      quickLinks: 'ลิงก์ด่วน',
      footerContact: 'ติดต่อ',
      address: 'ภาควิชาวิทยาการคอมพิวเตอร์และสารสนเทศ คณะวิทยาศาสตร์ประยุกต์ มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าพระนครเหนือ บางซื่อ กรุงเทพมหานคร 10800',
      email: 'cis@kmutnb.ac.th',
      phone: '02-555-2000 ต่อ 4601, 4602',
      copyright: '© 2026 CIS KMUTNB สงวนลิขสิทธิ์',
      privacyPolicy: 'นโยบายความเป็นส่วนตัว',
      help: 'ช่วยเหลือ',
    },

    // Login Page - Left Section
    loginPage: {
      title: 'เข้าสู่ระบบสหกิจศึกษา',
      description: 'สำหรับนักศึกษา อาจารย์ที่ปรึกษา พี่เลี้ยง และเจ้าหน้าที่ภาควิชา',
      benefit1: 'ส่งและตรวจเอกสารออนไลน์',
      benefit2: 'บันทึกประจำสัปดาห์และใบลงเวลาอยู่ที่เดียวกัน',
      benefit3: 'เข้าสู่ระบบด้วยรหัสใช้ครั้งเดียวหรือ ICIT SSO',
      criteria: 'สมัครใช้งาน: GPAX ขั้นต่ำ 2.25 · ต้องแนบ Transcript',
      footer: 'ภาควิชาวิทยาการคอมพิวเตอร์และสารสนเทศ · KMUTNB',
    },

    // Login Card
    login: {
      backHome: 'กลับไปหน้าแรก',
      signIn: 'เข้าสู่ระบบ CIS CWIE Hub',
      accessWorkspace: 'เข้าถึงพื้นที่ทำงานสหกิจศึกษาของคุณ',
      universityEmail: 'อีเมลมหาวิทยาลัย',
      emailPlaceholder: 'student@mail.kmutnb.ac.th',
      sendOTP: 'ส่งรหัสใช้ครั้งเดียว',
      otpSent: 'รหัส 6 หลักถูกส่งไปยัง',
      oneTimePassword: 'รหัสใช้ครั้งเดียว',
      otpPlaceholder: '000000',
      verifySignIn: 'ตรวจสอบและเข้าสู่ระบบ',
      differentEmail: 'ใช้อีเมลอื่น',
      orContinueWith: 'หรือดำเนินการต่อด้วย',
      continueGoogle: 'ดำเนินการต่อด้วย Google',
      loginSSO: 'เข้าสู่ระบบด้วย ICIT SSO',
      connecting: 'กำลังเชื่อมต่อ...',
      accessRestricted: 'ใช้ได้เฉพาะผู้ใช้ KMUTNB ที่ได้รับอนุญาต และอีเมลจากโดเมนของมหาวิทยาลัยที่กำหนดเท่านั้น',

      // หน้าเชื่อมต่อ KMUTNB ICIT SSO (/login/sso)
      sso: {
        completing: 'กำลังเข้าสู่ระบบด้วย ICIT SSO...',
        wait: 'กำลังตรวจสอบบัญชี KMUTNB ของคุณ กรุณารอสักครู่',
        failedTitle: 'เข้าสู่ระบบด้วย ICIT SSO ไม่สำเร็จ',
        backToLogin: 'กลับไปเข้าสู่ระบบ',
        errors: {
          registrationPending: 'คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ',
          registrationRequired: 'ต้องลงทะเบียนและได้รับอนุมัติก่อนจึงจะเข้าสู่ระบบได้',
          noAccount:
            'บัญชี KMUTNB นี้ยังไม่ลงทะเบียนใน CIS CWIE Hub กรุณาติดต่อเจ้าหน้าที่ภาควิชา',
          accessDenied: 'การเข้าสู่ระบบถูกยกเลิก หรือ ICIT SSO ไม่อนุมัติคำขอ',
          notConfigured:
            'ยังไม่ได้ตั้งค่า ICIT SSO กรุณาติดต่อผู้ดูแลระบบ',
          unavailable: 'ICIT SSO ไม่พร้อมใช้งานในขณะนี้ กรุณาลองใหม่ภายหลัง',
          invalidState:
            'เซสชันการเข้าสู่ระบบหมดอายุหรือตรวจสอบไม่ผ่าน กรุณาเริ่มต้นใหม่',
          invalidResponse:
            'ICIT SSO ส่งข้อมูลกลับมาไม่ครบถ้วน กรุณาลองใหม่อีกครั้ง',
          unknown: 'เกิดข้อผิดพลาดที่ไม่คาดคิดระหว่างเข้าสู่ระบบด้วย ICIT SSO',
        },
      },

      // Error Messages
      errors: {
        fetchFailed: 'ไม่สามารถเชื่อมต่อได้',
        networkError: 'ข้อผิดพลาดเครือข่าย โปรดตรวจสอบการเชื่อมต่อของคุณ',
        invalidEmail: 'โปรดป้อนที่อยู่อีเมลที่ถูกต้อง',
        invalidOTP: 'โปรดป้อน OTP 6 หลักที่ถูกต้อง',
        otpExpired: 'OTP หมดอายุแล้ว โปรดขอรหัสใหม่',
        otpInvalid: 'OTP ไม่ถูกต้องหรือหมดอายุแล้ว',
        accessDenied: 'ไม่มีสิทธิ์เข้าใช้งานระบบ',
        userNotFound: 'ไม่พบอีเมลในระบบ',
        rateLimited: 'คำขอมากเกินไป กรุณาลองใหม่ภายหลัง',
        otpLocked: 'คุณป้อนรหัส OTP ผิดหลายครั้ง บัญชีนี้ถูกล็อกชั่วคราว กรุณาลองอีกครั้งภายหลัง',
        unknownError: 'เกิดข้อผิดพลาดที่ไม่คาดหวัง',
        otpSendFailed: 'ไม่สามารถส่ง OTP ได้ โปรดลองอีกครั้ง',
        otpVerifyFailed: 'ไม่สามารถตรวจสอบ OTP ได้ โปรดลองอีกครั้ง',
        emailRequired: 'จำเป็นต้องระบุที่อยู่อีเมล',
        otpRequired: 'จำเป็นต้องระบุรหัส OTP',
        registrationPending: 'คำขอลงทะเบียนของคุณอยู่ระหว่างรออนุมัติ',
        registrationRequired: 'ต้องลงทะเบียนและได้รับอนุมัติก่อนจึงจะเข้าสู่ระบบได้',
        requestTimeout: 'หมดเวลาการเชื่อมต่อ กรุณาลองใหม่อีกครั้ง',
        ssoNotConfigured:
          'ยังไม่ได้ตั้งค่า ICIT SSO กรุณาติดต่อผู้ดูแลระบบ',
        ssoUnavailable: 'ICIT SSO ไม่พร้อมใช้งานในขณะนี้ กรุณาลองใหม่ภายหลัง',
      },

      // Success Messages
      success: {
        otpSent: 'ส่ง OTP สำเร็จแล้ว! ตรวจสอบอีเมลของคุณ',
        otpVerified: 'ตรวจสอบ OTP สำเร็จแล้ว!',
        loginSuccess: 'เข้าสู่ระบบสำเร็จแล้ว!',
        operationSuccess: 'ดำเนินการสำเร็จแล้ว!',
      },
    },

    // Registration request (Wave 2)
    register: {
      tabLogin: 'เข้าสู่ระบบ',
      tabRegister: 'สมัครใช้งาน',
      title: 'ส่งคำขอสมัครใช้งาน CWIE',
      subtitle: 'เจ้าหน้าที่จะตรวจสอบคำขอและเปิดบัญชีให้คุณ',
      criteria: 'GPAX ขั้นต่ำ 2.25',
      studentCode: 'รหัสนักศึกษา',
      studentCodePlaceholder: 'เช่น 65010001',
      fullName: 'ชื่อ-นามสกุล',
      fullNamePlaceholder: 'เช่น สมชาย ใจดี',
      email: 'อีเมลมหาวิทยาลัย',
      emailPlaceholder: 'student@mail.kmutnb.ac.th',
      gpax: 'GPAX',
      gpaxPlaceholder: 'เช่น 2.75',
      transcript: 'Transcript',
      transcriptHint: 'ไฟล์ PDF, JPG หรือ PNG ขนาดไม่เกิน 5 MB',
      transcriptChoose: 'เลือกไฟล์',
      transcriptNone: 'ยังไม่ได้เลือกไฟล์',
      submit: 'ส่งคำขอ',
      submitting: 'กำลังส่งคำขอ...',
      successTitle: 'ส่งคำขอแล้ว',
      successDesc: 'ส่งคำขอแล้ว รอเจ้าหน้าที่ตรวจสอบ',
      backToLogin: 'กลับไปเข้าสู่ระบบ',
      errors: {
        required: 'กรุณากรอกข้อมูลให้ครบทุกช่องที่จำเป็น',
        studentCode: 'รหัสนักศึกษาต้องเป็นตัวเลข 8-13 หลัก',
        email: 'กรุณากรอกอีเมลให้ถูกต้อง',
        gpaxInvalid: 'GPAX ต้องเป็นตัวเลขระหว่าง 0.00 ถึง 4.00',
        gpaxTooLow: 'GPAX ต่ำกว่าเกณฑ์ขั้นต่ำ 2.25',
        fileType: 'ไฟล์ Transcript ต้องเป็น PDF, JPG หรือ PNG',
        fileTooLarge: 'ไฟล์ Transcript ต้องมีขนาดไม่เกิน 5 MB',
        studentNotFound: 'ไม่พบรหัสนักศึกษานี้ในข้อมูลของมหาวิทยาลัย',
        duplicate: 'มีคำขอของรหัสนักศึกษาหรืออีเมลนี้อยู่แล้ว',
        invalidFile: 'ไฟล์ที่อัปโหลดไม่ถูกต้อง กรุณาตรวจสอบไฟล์แล้วลองใหม่',
        network: 'เชื่อมต่อเครือข่ายไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่',
        unknown: 'ส่งคำขอไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
      },
    },

    // OTP Verification Modal
    otpModal: {
      title: 'ตรวจสอบอีเมลของคุณ',
      description: 'เราส่งรหัสยืนยัน 6 หลักไปยังอีเมลของคุณแล้ว',
      enterCode: 'ป้อนรหัสยืนยัน',
      verify: 'ตรวจสอบ',
      verifying: 'กำลังตรวจสอบ...',
      didntGet: 'ไม่ได้รับหรือ',
      resendIn: 'ส่งอีกครั้งใน',
      resendCode: 'ส่งรหัสอีกครั้ง',
      backToLogin: 'กลับไปสู่การเข้าสู่ระบบ',
      sending: 'กำลังส่ง...',
      emailVerified: 'ตรวจสอบอีเมลสำเร็จแล้ว!',
      newCodeSent: 'ส่งรหัสใหม่ไปยังอีเมลของคุณ',
      close: 'ปิด',
      showEmail: 'แสดงอีเมล',
      hideEmail: 'ซ่อนอีเมล',
    },

    // Site Header
    siteHeader: {
      cooperative: 'สหกิจศึกษา',
    },

    // Announcements Data
    announcementsList: [
      {
        tag: 'สมัคร',
        title: 'รอบการสมัครฝึกงาน',
        date: 'ส.ค. 12, 2026',
        desc: 'การสมัครรอบที่ 2 สำหรับเทอม 2/2026 เปิดให้สมัครแล้วสำหรับนักศึกษาที่ผ่านเกณฑ์',
      },
      {
        tag: 'กำหนดเวลา',
        title: 'กำหนดส่งเอกสาร',
        date: 'ส.ค. 20, 2026',
        desc: 'ส่งแบบฟอร์มข้อตกลง CWIE และแบบประกันภัยก่อนวันปิดรับสมัคร',
      },
      {
        tag: 'การอบรม',
        title: 'อบรมเขียน Resume',
        date: 'ส.ค. 25, 2026',
        desc: 'เรียนรู้วิธีเขียน Resume ให้โดดเด่นจากที่ปรึกษาด้านอาชีพของเรา',
      },
      {
        tag: 'กำหนดเวลา',
        title: 'เผยแพร่กำหนดการสัมภาษณ์',
        date: 'ก.ย. 01, 2026',
        desc: 'สล็อตสัมภาษณ์ของบริษัทได้รับการเผยแพร่ในแดชบอร์ดของคุณ',
      },
      {
        tag: 'การสรรหา',
        title: 'งานรับสมัครของบริษัท',
        date: 'ก.ย. 08, 2026',
        desc: 'พบกับบริษัทคู่ค้า 15+ บริษัทที่สรรหานักศึกษา CWIE เทอมนี้',
      },
    ],

    // Events Data
    eventsList: [
      {
        day: '25',
        month: 'ส.ค.',
        title: 'อบรมเขียน Resume',
        time: '13:00 – 16:00',
        place: 'CIS Lab 4, ชั้น 6',
        label: 'เตรียมอาชีพ',
      },
      {
        day: '03',
        month: 'ก.ย.',
        title: 'งานนัดพบอาชีพ CIS 2026',
        time: '09:00 – 16:30',
        place: 'หอประชุม Navamindra',
        label: 'เครือข่าย',
      },
      {
        day: '12',
        month: 'ก.ย.',
        title: 'วันสัมภาษณ์จำลอง',
        time: '10:00 – 15:00',
        place: 'ห้องประชุม CIS',
        label: 'ฝึกซ้อม',
      },
    ],
  },
}

export function getTranslation(language: Language) {
  return translations[language]
}
