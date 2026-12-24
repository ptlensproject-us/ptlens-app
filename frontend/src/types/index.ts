export type RoleCode =
  | "ADMINISTRATOR"
  | "CONTENT_EDITOR"
  | "REVIEWER"
  | "SUPPORT"
  | "CANDIDATE";

export interface UserProfile {
  first_name: string;
  last_name: string;
  display_name: string;
  phone_number: string;
  timezone: string;
  locale: string;
  updated_at: string;
}

export interface CandidateProfile {
  target_exam_name: string;
  target_exam_date: string | null;
  cohort_label: string;
  preferred_study_timezone: string;
  onboarding_completed: boolean;
}

export interface User {
  id: string;
  email: string;
  is_active: boolean;
  is_email_verified: boolean;
  email_verified_at: string | null;
  is_suspended: boolean;
  last_login: string | null;
  created_at: string;
  updated_at: string;
  profile: UserProfile | null;
  candidate_profile: CandidateProfile | null;
  roles: RoleCode[];
  permissions: string[];
}

export interface AuthResponse {
  access: string;
  user: User;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: Record<string, string[] | string>;
  };
}

export type AssessmentEventType =
  | "QUESTION_VIEWED"
  | "ANSWER_SELECTED"
  | "ANSWER_CHANGED"
  | "QUESTION_FLAGGED"
  | "QUESTION_UNFLAGGED"
  | "QUESTION_REVISITED";

export interface AssessmentEvent {
  id: string;
  user: string;
  user_email: string;
  attempt_id: string | null;
  event_type: AssessmentEventType;
  question_id: string | null;
  payload: Record<string, unknown>;
  client_event_id: string;
  client_timestamp: string;
  server_received_at: string;
  sequence_number: number;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  service: string;
  version: string;
  timestamp: string;
  checks: {
    database: string;
    cache: string;
  };
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface RoleRecord {
  id: string;
  code: RoleCode;
  name: string;
  description: string;
  is_system: boolean;
  permissions: string[];
}

export interface AdminUserSummary {
  id: string;
  email: string;
  is_active: boolean;
  is_email_verified: boolean;
  is_suspended: boolean;
  roles: RoleCode[];
  created_at: string;
  last_login: string | null;
}

// --- Phase 2: Taxonomy, Question Bank, Assessments & Dashboard ---

export type QuestionStatus = "DRAFT" | "REVIEW" | "APPROVED" | "RETIRED";
export type QuestionType = "MCQ_SINGLE" | "MCQ_MULTI" | "TRUE_FALSE";
export type AssessmentStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface TagValue {
  id: string;
  dimension: string;
  dimension_code: string;
  code: string;
  label: string;
  description: string;
  parent: string | null;
  parent_label: string | null;
  is_active: boolean;
  display_order: number;
}

export interface TagDimension {
  id: string;
  code: string;
  name: string;
  description: string;
  selection_mode: "SINGLE" | "MULTIPLE";
  is_required_for_publish: boolean;
  is_active: boolean;
  display_order: number;
  value_count: number;
  values: TagValue[];
}

export interface QuestionOption {
  id?: string;
  option_key: string;
  option_text: string;
  is_correct: boolean;
  display_order?: number;
}

export interface QuestionTagMapping {
  id: string;
  tag_value: string;
  dimension_id: string;
  dimension_code: string;
  dimension_name: string;
  code: string;
  label: string;
}

export interface QuestionReviewComment {
  id: string;
  version_number: number;
  author_email: string | null;
  action: string;
  comment: string;
  created_at: string;
}

export interface QuestionVersion {
  id: string;
  version_number: number;
  stem: string;
  description: string;
  explanation: string;
  reference_source: string;
  difficulty_label: string;
  status: QuestionStatus;
  is_locked: boolean;
  options: QuestionOption[];
  tags: QuestionTagMapping[];
  created_by_email: string | null;
  reviewed_by_email: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface QuestionListItem {
  id: string;
  question_code: string;
  question_type: QuestionType;
  status: QuestionStatus;
  latest_version_number: number;
  current_version_id: string | null;
  current_version_number: number;
  published_version_id: string | null;
  published_version_number: number | null;
  stem_preview: string;
  difficulty_label: string;
  tags: Array<{ id: string; dimension_code: string; label: string }>;
  updated_by_email: string | null;
  updated_at: string;
}

export interface QuestionDetail {
  id: string;
  question_code: string;
  question_type: QuestionType;
  status: QuestionStatus;
  latest_version_number: number;
  current_version: QuestionVersion | null;
  published_version: QuestionVersion | null;
  review_comments: QuestionReviewComment[];
  created_at: string;
  updated_at: string;
}

export interface AssessmentItem {
  id: string;
  question: string;
  question_code: string;
  question_version: string;
  version_number: number;
  version_status: QuestionStatus;
  stem: string;
  display_order: number;
}

export interface AssessmentVersion {
  id: string;
  version_number: number;
  title: string;
  description: string;
  instructions: string;
  question_count: number;
  duration_minutes: number | null;
  permitted_attempts: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  report_release_mode: "IMMEDIATE" | "MANUAL" | "DELAYED";
  status: AssessmentStatus;
  is_locked: boolean;
  published_at: string | null;
  published_by_email: string | null;
  items: AssessmentItem[];
}

export interface AssessmentListItem {
  id: string;
  code: string;
  title: string;
  description: string;
  status: AssessmentStatus;
  latest_version_number: number;
  published_version_number: number | null;
  question_count: number;
  duration_minutes: number | null;
  updated_at: string;
}

export interface AssessmentDetail {
  id: string;
  code: string;
  title: string;
  description: string;
  instructions: string;
  status: AssessmentStatus;
  latest_version_number: number;
  current_version: AssessmentVersion | null;
  published_version: AssessmentVersion | null;
}

export interface AuditLogEntry {
  id: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  reason: string;
  created_at: string;
}

export interface DashboardStats {
  total_candidates: number;
  questions: {
    total: number;
    draft: number;
    review: number;
    approved: number;
    retired: number;
  };
  assessments: {
    total: number;
    published: number;
  };
  recent_activity: AuditLogEntry[];
}

// --- Admin Dashboard Analytics, Search & Notifications ---

export interface MetricSnapshot {
  available: boolean;
  value: number | null;
  growth_pct: number | null;
  comparison_period: string;
  source: string | null;
  note?: string;
  reason?: string;
  total_assessments?: number;
  breakdown?: {
    draft: number;
    review: number;
    approved: number;
    retired: number;
  };
}

export interface AdminAnalyticsSummary {
  generated_at: string;
  metrics: {
    registered_candidates: MetricSnapshot;
    total_questions: MetricSnapshot;
    published_assessments: MetricSnapshot;
    total_attempts: MetricSnapshot;
    completed_attempts: MetricSnapshot;
  };
}

export interface AssessmentActivityPoint {
  date: string;
  attempts: number;
  completions: number | null;
}

export interface AssessmentActivityResponse {
  range: "7d" | "30d" | "90d";
  series: AssessmentActivityPoint[];
  has_activity: boolean;
  completions_available: boolean;
  source: string;
}

export interface AttemptOutcomeItem {
  label: string;
  percentage: number;
  color: string;
}

export interface AttemptOutcomesResponse {
  available: boolean;
  reason?: string;
  total_completed: number | null;
  distribution: AttemptOutcomeItem[];
}

export interface RecentAttemptRow {
  attempt_id: string;
  candidate_id: string;
  candidate_name: string;
  candidate_email: string;
  assessment_title: string;
  score: number | null;
  status: string;
  event_count: number;
  started_at: string | null;
  completed_at: string | null;
  last_event_at: string | null;
}

export interface RecentAttemptsResponse {
  count: number;
  page: number;
  page_size: number;
  module_status: string;
  results: RecentAttemptRow[];
}

export interface GlobalSearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export interface GlobalSearchResponse {
  query: string;
  categories: {
    candidates: GlobalSearchResultItem[];
    assessments: GlobalSearchResultItem[];
    questions: GlobalSearchResultItem[];
    attempts: GlobalSearchResultItem[];
  };
}

export interface NotificationItem {
  id: string;
  category: "SYSTEM" | "CANDIDATE" | "ASSESSMENT" | "QUESTION" | "SECURITY";
  title: string;
  message: string;
  link: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationsResponse {
  unread_count: number;
  results: NotificationItem[];
}

export interface CandidateListItem {
  id: string;
  email: string;
  display_name: string;
  is_active: boolean;
  is_email_verified: boolean;
  is_suspended: boolean;
  suspension_reason: string;
  roles: RoleCode[];
  cohort_label: string;
  onboarding_completed: boolean;
  consent_count: number;
  created_at: string;
  last_login: string | null;
}

export interface CandidateListResponse {
  count: number;
  page: number;
  page_size: number;
  results: CandidateListItem[];
}

export interface CandidateConsentRecord {
  id: string;
  consent_type: string;
  version: string;
  accepted_at: string;
  ip_address: string | null;
}

export interface CandidateDetail {
  id: string;
  email: string;
  is_active: boolean;
  is_email_verified: boolean;
  email_verified_at: string | null;
  is_suspended: boolean;
  suspended_at: string | null;
  suspension_reason: string;
  roles: RoleCode[];
  created_at: string;
  last_login: string | null;
  profile: {
    first_name: string;
    last_name: string;
    display_name: string;
    phone_number: string;
    timezone: string;
    locale: string;
  };
  candidate_profile: {
    target_exam_name: string;
    target_exam_date: string | null;
    cohort_label: string;
    preferred_study_timezone: string;
    onboarding_completed: boolean;
  };
  consents: CandidateConsentRecord[];
  audit_history: AuditLogEntry[];
}

export interface AssessmentPreviewItem {
  display_order: number;
  question_code: string;
  version_number: number;
  question_type: QuestionType;
  stem: string;
  options: Array<{ option_key: string; option_text: string }>;
}

export interface AssessmentPreview {
  assessment_id: string;
  code: string;
  version_number: number;
  status: AssessmentStatus;
  is_locked: boolean;
  title: string;
  description: string;
  instructions: string;
  duration_minutes: number | null;
  permitted_attempts: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  question_count: number;
  ready_to_publish: boolean;
  warnings: string[];
  items: AssessmentPreviewItem[];
}

// --- Phase 3: Candidate Experience, Attempt Delivery & Telemetry ---

export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "TIMED_OUT" | "VOIDED";

export interface AssessmentEligibility {
  eligible: boolean;
  action?: "START" | "RESUME";
  resume_attempt_id?: string | null;
  reason?: string;
  code?: string;
  attempts_used?: number;
  permitted_attempts?: number;
}

export interface CandidateAssessmentCard {
  assessment_id: string;
  code: string;
  title: string;
  description: string;
  question_count: number;
  duration_minutes: number | null;
  permitted_attempts: number;
  access_start: string | null;
  access_end: string | null;
  eligibility: AssessmentEligibility;
}

export interface CandidateAttemptSummary {
  attempt_id: string;
  assessment_id: string;
  assessment_code: string;
  assessment_title: string;
  assessment_version_number: number;
  attempt_number: number;
  status: AttemptStatus;
  started_at: string;
  duration_minutes: number | null;
  deadline_at: string | null;
  server_now: string;
  remaining_seconds: number | null;
  submitted_at: string | null;
  timed_out_at: string | null;
  submission_type: string;
  current_question_index: number;
  total_questions: number;
  report_available: boolean;
  resume_eligible?: boolean;
}

export interface CandidateDashboardResponse {
  summary: {
    available_assessments: number;
    in_progress_attempts: number;
    completed_attempts: number;
    reports_available: number;
  };
  assessments: CandidateAssessmentCard[];
  recent_attempts: CandidateAttemptSummary[];
}

export interface AttemptQuestion {
  index: number;
  display_order: number;
  question_version_id: string;
  question_code: string;
  question_type: QuestionType;
  stem: string;
  options: Array<{ option_key: string; option_text: string }>;
  assets: Array<{ id: string; filename: string; mime_type: string }>;
}

export interface AttemptQuestionsResponse {
  attempt_id: string;
  status: AttemptStatus;
  remaining_seconds: number | null;
  server_now: string;
  questions: AttemptQuestion[];
}

export interface SavedResponseState {
  selected_option_keys: string[];
  is_flagged: boolean;
  revision: number;
  saved_at: string;
}

export interface AttemptStateResponse extends CandidateAttemptSummary {
  responses: Record<string, SavedResponseState>;
}

// --- Admin Team & Role Management ---

export type StaffRoleCode = "CONTENT_EDITOR" | "REVIEWER" | "SUPPORT";

export interface StaffMember {
  id: string;
  staff_id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: StaffRoleCode;
  role_name: string;
  roles: RoleCode[];
  status: "ACTIVE" | "INACTIVE";
  is_active: boolean;
  is_suspended: boolean;
  suspended_at: string | null;
  suspension_reason: string;
  is_email_verified: boolean;
  password_setup_pending: boolean;
  created_at: string;
  updated_at: string;
  last_login: string | null;
  invitation_sent?: boolean;
  invitation_status?: "SENT" | "FAILED" | "DEFERRED_INACTIVE" | "NOT_APPLICABLE";
}

export interface StaffRoleDistributionItem {
  role: StaffRoleCode;
  name: string;
  count: number;
  active_count: number;
}

export interface StaffStatisticsResponse {
  total_staff: number;
  active_staff: number;
  inactive_staff: number;
  role_distribution: StaffRoleDistributionItem[];
}

export interface StaffListResponse {
  count: number;
  page: number;
  page_size: number;
  results: StaffMember[];
}

// --- Content Editor Dashboard ---

export interface EditorDashboardSummary {
  counts: {
    total_questions: number;
    draft_questions: number;
    in_review_questions: number;
    approved_questions: number;
    retired_questions: number;
    returned_for_revision: number;
  };
  content_progress: Array<{
    status: QuestionStatus;
    label: string;
    count: number;
  }>;
  recent_questions: Array<{
    id: string;
    question_code: string;
    stem_preview: string;
    subject: string;
    difficulty_label: string;
    status: QuestionStatus;
    version_number: number;
    updated_at: string;
  }>;
  work_queue: Array<{
    id: string;
    question_code: string;
    type: "RETURNED" | "MISSING_TAGS" | "DRAFT";
    title: string;
    detail: string;
    status: QuestionStatus;
    updated_at: string;
  }>;
  recent_activity: Array<{
    id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    actor_email: string | null;
    question_code: string;
    reason: string;
    created_at: string;
  }>;
}

// --- Reviewer Dashboard & Workflow ---

export interface ReviewerQueueItem {
  id: string;
  question_code: string;
  question_type: QuestionType;
  stem_preview: string;
  subject: string;
  difficulty_label: string;
  version_number: number;
  status: QuestionStatus;
  submitted_by: string;
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  updated_at: string;
}

export interface ReviewerDecisionItem {
  id: string;
  question_id: string;
  question_code: string;
  version_number: number;
  action: string;
  comment: string;
  reviewer_email: string | null;
  question_status?: QuestionStatus;
  created_at: string;
}

export interface ReviewerDashboardResponse {
  counts: {
    pending_reviews: number;
    approved_total: number;
    returned_for_revision: number;
    my_decisions: number;
    my_approved: number;
    my_returned: number;
  };
  status_distribution: Array<{
    status: string;
    label: string;
    count: number;
  }>;
  recently_submitted: ReviewerQueueItem[];
  recent_decisions: ReviewerDecisionItem[];
}
