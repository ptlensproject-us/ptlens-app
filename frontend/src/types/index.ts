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
