# CIS CWIE Hub

**CIS CWIE Hub** is a web-based application designed to manage the Cooperative and Work-Integrated Education (CWIE) process of the Department of Computer and Information Science.

The system provides an end-to-end CWIE management platform covering company management, student-company matching, document management, supervision, examination management, evaluation, reporting, and system administration.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Technology Requirements](#technology-requirements)
3. [Quick Start](#quick-start)
4. [OTP Email Testing](#otp-email-testing)
5. [Automated Startup](#automated-startup-windows)
6. [Project Scope](#project-scope)
   - [Student](#1-student)
   - [Advisor](#2-advisor)
   - [Mentor](#3-mentor)
   - [Staff](#4-staff)
   - [Admin](#5-admin)
7. [Company Management](#company-management)
8. [Student Management](#student-management)
9. [Examination Management](#examination-management)
10. [Evaluation Management](#evaluation-management)
11. [Reports](#reports)
12. [System Navigation](#system-navigation)
13. [Production Configuration](#production-configuration)

---

## Project Overview

CIS CWIE Hub centralizes and streamlines the CWIE process through a role-based management platform.

The system supports five user roles:

| Role | Primary Responsibilities |
|---|---|
| Student | Internship applications, documents, weekly diaries, timesheets, and examinations. |
| Advisor | Student supervision, document reviews, cooperative visits, and academic evaluation. |
| Mentor | Workplace supervision, timesheet approval, and internship performance evaluation. |
| Staff | CWIE operations, student management, company management, examinations, and reporting. |
| Admin | System administration, user accounts, access control, security monitoring, and system-wide management. |

### Role Separation

- **Student:** Participates in the CWIE process.
- **Advisor:** Supervises students from the academic perspective.
- **Mentor:** Supervises students from the workplace perspective.
- **Staff:** Manages CWIE administrative operations.
- **Admin:** Manages the application, user permissions, and system-level operations.

---

## Technology Requirements

### Prerequisites

- Node.js v18+ (Frontend)
- Python v3.9+ (Backend)
- Redis (OTP storage)
- PostgreSQL / Supabase (Database)
- Docker Desktop (Mailpit - optional but recommended)

### Quick Start

For detailed installation and configuration instructions, see [SETUP_GUIDE.md](./SETUP_GUIDE.md).

#### 1. Start Mailpit

```powershell
.\run-mailpit.ps1
```

Alternatively:

```powershell
.\run-mailpit.ps1 -StartDockerDesktop
```

#### 2. Start Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --reload-dir app --reload-delay 1 --forwarded-allow-ips ""
```

#### 3. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

#### 4. Start Redis

```bash
redis-server
```

#### 5. Access the Application

Frontend: http://localhost:3000

---

## OTP Email Testing

The application supports local OTP email testing through Mailpit.

When `backend/.env` contains:

```env
EMAIL_TRANSPORT=smtp
```

OTP emails are delivered to the local Mailpit inbox.

| Service | Address |
|---|---|
| SMTP | 127.0.0.1:1025 |
| Mailpit Web UI | http://localhost:8025 |

Start Mailpit:

```powershell
.\run-mailpit.ps1
```

If Docker Desktop is not running:

```powershell
.\run-mailpit.ps1 -StartDockerDesktop
```

### Production Email Delivery

To send real emails using Resend:

```env
EMAIL_TRANSPORT=resend
RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=your_verified_sender
```

---

## Automated Startup (Windows)

The project includes an automated startup script:

```powershell
.\run-dev.ps1
```

The script starts:

- Mailpit
- Redis (local or Docker)
- Backend API
- Frontend development server

### Mailpit Management

```powershell
# Start Mailpit
.\run-mailpit.ps1

# Check status without making changes
.\run-mailpit.ps1 -Status

# Start Docker Desktop and Mailpit
.\run-mailpit.ps1 -StartDockerDesktop
```

---

# Project Scope

## 1. Student

Students can manage their internship activities throughout the CWIE process.

### Dashboard
- View internship position information.
- View internship start and end dates.
- View the CWIE process timeline.
- View upcoming required documents.
- Track document submission status.
- View examination information.

### Company Management
- Search available companies.
- View company information and internship positions.
- Submit internship applications (one company per student).
- Track application and matching status.
- View interview locations.
- Accept or reject internship offers.

### Document Management
- View document status.
- Download document templates.

### Weekly Diary
- Record weekly work details.
- Record problems and obstacles.
- Track submitted document status.

### Timesheet
- Upload timesheet documents.
- Submit documents requiring mentor signatures.
- Track approval status.

### Examination
- View examination schedules.
- View examination room information.
- View examiner information.
- Upload presentation documents.
- Check in for examinations.

### Profile
- Edit personal information.
- Upload resumes.

---

## 2. Advisor

Advisers supervise assigned students and manage academic supervision activities.

### Dashboard
- View assigned students.
- View pending documents.
- View supervision schedules.
- View examination evaluation tasks.
- View urgent tasks.

### Student Management
- View assigned students.
- View student details:
  - Company information.
  - Internship position.
  - Internship period.

### Document Management
- Review student documents.
- View document status by student.

### Weekly Diary Review
- Review weekly diaries.
- Add comments and feedback.
- Approve weekly diaries.

### Cooperative Visit
- Schedule student supervision visits.
- Manage visit calendars.
- Confirm supervision completion.

### Examination
- Review examination documents.
- Evaluate student presentations.
- Provide feedback and comments.

### Profile
- Edit profile information.

---

## 3. Mentor

Mentors supervise students during their workplace internship.

### Dashboard
- View assigned students.
- View documents waiting for approval.
- View evaluation tasks.
- View urgent tasks.

### Student Management
- View assigned students.
- View student information:
  - Internship position.
  - Internship period.

### Timesheet Review
- Review student timesheets.
- Add comments.
- Sign timesheet documents.

### Evaluation
- Evaluate student internship performance.
- Provide feedback and comments.

### Profile
- Edit profile information.

---

## 4. Staff

Staff manage CWIE administrative operations and coordinate the overall internship process.

### Dashboard
Staff can view:

- Total CWIE students in the current academic year.
- Total registered companies.
- Number of students who received internship placements.
- Student document submission statistics.
- Adviser supervision statistics.
- Student internship position statistics.
- Student pass/fail statistics.

### Company Management
- View all registered companies.
- Add company information.
- Add internship positions.
- Search companies.

### Student Management
- View all students.
- Separate students by academic program:
  - Regular Program.
  - Special Program.
  - International Program.
- View student details.
- Search students.

### Student Status
- View students with internship placements.
- View students without internship placements.
- Search students by status.

### Adviser Management
- View all advisers.
- Search advisers.
- Match students with advisers.

### Cooperative Visit Management
- View adviser supervision information.
- Track completed and incomplete visits.
- Search supervision records.

### Mentor Management
- View all mentors.
- Group mentors by company.
- View assigned students.

### Document Management

**Student Documents**
- Manage student resume documents.

**Adviser Documents**
- Manage weekly diary documents.
- Track document approval status.

**Mentor Documents**
- Manage timesheet documents.
- Track document approval status.

---

## 5. Admin

Admin is responsible for system-wide administration, user account management, access control, and application security.

Unlike Staff, who manage CWIE operations, Admin focuses on maintaining the system and controlling how users access its functionality.

### Dashboard
- View system-wide administrative information.
- Monitor user account statistics.
- Monitor account and system activity.
- View important administrative alerts.

### User Management
- View all registered user accounts.
- Create and manage user accounts.
- Update user account information.
- Activate or deactivate user accounts.
- Manage account status.
- Search and filter user accounts.

### Role and Permission Management
- Manage the five system roles:
  - Student
  - Advisor
  - Mentor
  - Staff
  - Admin
- Manage role-based access control (RBAC).
- Configure permissions for system modules and actions.
- Review role and permission assignments.
- Restrict unauthorized access to protected resources.

### Security and Audit Management
- View system audit logs.
- Monitor important user activities.
- Track administrative actions.
- Review account and access-related events.
- Support security monitoring and investigation.

### System Configuration
- Manage system-wide settings.
- Manage application-level configuration.
- Monitor essential system services.
- Manage system-wide announcements and notifications.

### System Backup and Recovery
- Manage database backup operations.
- Monitor backup status.
- Support database recovery and restoration procedures.

### Profile
- View and edit personal account information.

---

## Company Management

The system supports company information and internship position management.

Staff can:
- Create and manage company profiles.
- Add and manage internship positions.
- Search and view registered companies.

Students can:
- Search available companies.
- View company information.
- Explore available internship positions.
- Submit internship applications.

---

## Student Management

The system provides student information and internship status management.

Staff can:
- View student records.
- Search student information.
- Filter students by academic program.
- Monitor internship placement status.
- Match students with advisers.

---

## Examination Management

Staff can manage the complete examination process.

- Define examination scoring criteria.
- Create examination schedules.
- Manage examination rooms.
- Assign students to examination rooms.
- Assign examiners.
- Manage presentation schedules.

---

## Evaluation Management

The system supports three evaluation components.

### Advisor Evaluation
- Calculate scores from examiners.
- Display pass/fail status by evaluation topic.

### Mentor Evaluation
- Display internship evaluation scores.
- Manage workplace performance evaluation results.

### Final Evaluation
- Calculate final scores from advisers and mentors.
- Display final student evaluation results.
- Determine student pass/fail status.

---

## Reports

The system provides reporting and document export functionality.

- Export documents as PDF.
- Generate CWIE reports.
- Support administrative reporting and performance monitoring.

---

## System Navigation

The system provides shared navigation and account functionality.

- Language switching (Thai / English).
- Account status display.
- Notification system.
- User profile management.

---

## Production Configuration

Before deploying the application, review the following security settings.

### API Documentation

Disable API documentation endpoints in production:

```env
DOCS_ENABLED=false
```

This disables:

- `/docs`
- `/redoc`
- `/openapi.json`

### Forwarded IP Configuration

Configure trusted reverse proxy IP addresses or CIDRs:

```env
FORWARDED_ALLOW_IPS=
```

An empty value means no forwarded IP addresses are trusted.

Never use `*` unless the reverse proxy is configured to overwrite client-supplied forwarded headers.

### Application Secret

Use a strong secret key with at least 32 characters:

```env
SECRET_KEY=your_secure_random_secret_key
```

Do not use placeholder values in production.

### Email Transport

Use Resend for production email delivery:

```env
EMAIL_TRANSPORT=resend
RESEND_API_KEY=your_resend_api_key
RESEND_FROM_EMAIL=your_verified_sender
```

### Security Checklist

- [ ] Configure production environment variables.
- [ ] Use a strong application secret key.
- [ ] Disable API documentation endpoints.
- [ ] Configure trusted reverse proxy IP addresses.
- [ ] Configure production email delivery.
- [ ] Verify database connectivity and access permissions.
- [ ] Ensure Redis is properly configured.
- [ ] Protect administrative endpoints with appropriate RBAC permissions.
- [ ] Never commit `.env` files or API keys to version control.

---

**CIS CWIE Hub**  
Department of Computer and Information Science  
Faculty of Applied Science  
King Mongkut's University of Technology North Bangkok (KMUTNB)