"""Import every model here so Alembic autogenerate sees the full metadata."""

from app.models.activity_template import ActivityTemplate
from app.models.app_setting import AppSetting
from app.models.assessment import Assessment, AssessmentType, Document, ProcessingStatus
from app.models.audit import AuditCategory, AuditLog
from app.models.evaluation import Evaluation, EvaluationSource, EvaluationStatus, GoalRating
from app.models.extraction import (
    ExtractionFinding,
    ExtractionMethod,
    ExtractionStatus,
    ExtractionVersion,
    FindingOrigin,
)
from app.models.goal import (
    Goal,
    GoalDomain,
    GoalEmbedding,
    GoalSkill,
    GoalStatus,
    GoalUsage,
    GoalVersion,
)
from app.models.iep import Iep, IepFinding, IepGoal, IepGoalSource, IepStatus
from app.models.ilaw import AlignmentSource, AlignmentStatus, IlawAlignment, IlawEntry
from app.models.learner import GradeLevel, Learner, LearnerAssignment, LearnerStatus, Sex
from app.models.matching import (
    GoalRecommendation,
    MatchingRun,
    NeedEmbedding,
    RecommendationSource,
    RecommendationStatus,
)
from app.models.notification import Notification, NotificationKind
from app.models.ocr import OcrJob, OcrJobStatus, OcrPage, OcrPageSource, OcrPageStatus
from app.models.progress import EvidenceType, GradingPeriod, ProgressRecord, ProgressUnit
from app.models.school_year import SchoolYear
from app.models.user import Role, User, UserStatus

__all__ = [
    "ActivityTemplate",
    "AppSetting",
    "AlignmentSource",
    "AlignmentStatus",
    "Assessment",
    "AuditCategory",
    "AuditLog",
    "AssessmentType",
    "Document",
    "Evaluation",
    "EvaluationSource",
    "EvaluationStatus",
    "ExtractionFinding",
    "ExtractionMethod",
    "ExtractionStatus",
    "ExtractionVersion",
    "FindingOrigin",
    "Goal",
    "GoalRating",
    "GoalDomain",
    "GoalEmbedding",
    "GoalRecommendation",
    "MatchingRun",
    "NeedEmbedding",
    "Notification",
    "NotificationKind",
    "RecommendationSource",
    "RecommendationStatus",
    "GoalSkill",
    "GoalStatus",
    "GoalUsage",
    "GoalVersion",
    "GradeLevel",
    "Iep",
    "IepFinding",
    "IepGoal",
    "IepGoalSource",
    "IepStatus",
    "IlawAlignment",
    "IlawEntry",
    "EvidenceType",
    "GradingPeriod",
    "ProcessingStatus",
    "ProgressRecord",
    "ProgressUnit",
    "Learner",
    "LearnerAssignment",
    "LearnerStatus",
    "OcrJob",
    "OcrJobStatus",
    "OcrPage",
    "OcrPageSource",
    "OcrPageStatus",
    "Role",
    "SchoolYear",
    "Sex",
    "User",
    "UserStatus",
]
