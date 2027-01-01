from app.database import Base

from app.models.user import User
from app.models.user_role import UserRole
from app.models.user_session import UserSession
from app.models.academic_year import AcademicYear
from app.models.student import Student
from app.models.teacher import Teacher
from app.models.staff import Staff
from app.models.mentor import Mentor
from app.models.company import Company
from app.models.document import Document
from app.models.otp import OTPCode
from app.models.advisor import Advisor
from app.models.job_field import JobField
from app.models.position import Position
from app.models.company_proposal import CompanyProposal
from app.models.document_type import DocumentType
from app.models.student_document import StudentDocument
from app.models.advisor_student_assignment import AdvisorStudentAssignment
from app.models.advisor_assignment import AdvisorStudentAssignment
AdvisorAssignment = AdvisorStudentAssignment

from app.models.internship import Internship
from app.models.weekly_period import WeeklyPeriod
from app.models.mentor_invitation import MentorInvitation
from app.models.mentor_assignment import MentorAssignment
from app.models.application import StudentApplication
from app.models.registration import RegistrationRequest
from app.models.student_registration import StudentRegistration
from app.models.timesheet import Timesheet
from app.models.evaluation import Evaluation
from app.models.audit_log import AuditLog
from app.models.weekly_diary import WeeklyDiary
from app.models.coop_visit import CoopVisit, CoopVisitFile
from app.models.examination import Examination
from app.models.exam import ExamCommittee, ExamDocument, ExaminationRound, ExamSession, ExamSlot, Room
from app.models.final_evaluation import (
    AdvisorFinalEvaluation, AdvisorScore, CommitteeEvaluation, CommitteeScore, MentorFinalEvaluation, MentorScore,
)
from app.models.grading import EvaluationCriterion, GradeThreshold, GradingScheme
from app.models.announcement import Announcement
from app.models.system_setting import SystemSetting
from app.models.backup_snapshot import BackupSnapshot
from app.models.cwie_setting import CwieSetting

__all__ = ["Student", "AdvisorStudentAssignment"]