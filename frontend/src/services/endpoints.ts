import { apiClient } from "./api";
import type {
  AdminUserSummary,
  AssessmentEvent,
  AssessmentEventType,
  AuthResponse,
  HealthResponse,
  PaginatedResponse,
  RoleRecord,
  User,
} from "../types";

export const TERMS_VERSION = import.meta.env.VITE_TERMS_VERSION || "2026-12-v1";
export const PRIVACY_VERSION = import.meta.env.VITE_PRIVACY_VERSION || "2026-12-v1";

export const authService = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>("/auth/login/", {
      email,
      password,
    });
    return data;
  },

  async register(payload: {
    email: string;
    password: string;
    password_confirm: string;
    first_name?: string;
    last_name?: string;
    terms_accepted: boolean;
    privacy_accepted: boolean;
  }): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>("/auth/register/", {
      ...payload,
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
    });
    return data;
  },

  async refresh(): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>("/auth/token/refresh/", {});
    return data;
  },

  async logout(): Promise<void> {
    await apiClient.post("/auth/logout/", {});
  },

  async me(): Promise<User> {
    const { data } = await apiClient.get<User>("/auth/me/");
    return data;
  },

  async updateProfile(payload: Record<string, string | null>): Promise<User> {
    const { data } = await apiClient.patch<User>("/auth/profile/", payload);
    return data;
  },

  async changePassword(payload: {
    current_password: string;
    new_password: string;
    new_password_confirm: string;
  }): Promise<{ detail: string }> {
    const { data } = await apiClient.post("/auth/password/change/", payload);
    return data;
  },

  async forgotPassword(email: string): Promise<{ detail: string }> {
    const { data } = await apiClient.post("/auth/password/forgot/", { email });
    return data;
  },

  async resetPassword(payload: {
    token: string;
    new_password: string;
    new_password_confirm: string;
  }): Promise<{ detail: string }> {
    const { data } = await apiClient.post("/auth/password/reset/", payload);
    return data;
  },

  async verifyEmail(token: string): Promise<{ detail: string }> {
    const { data } = await apiClient.post("/auth/email/verify/", { token });
    return data;
  },

  async resendVerification(): Promise<{ detail: string }> {
    const { data } = await apiClient.post("/auth/email/resend-verification/", {});
    return data;
  },
};

export const systemService = {
  async health(): Promise<HealthResponse> {
    const { data } = await apiClient.get<HealthResponse>("/health/");
    return data;
  },
};

export const eventsService = {
  async list(params?: { attempt_id?: string; event_type?: string }): Promise<PaginatedResponse<AssessmentEvent>> {
    const { data } = await apiClient.get<PaginatedResponse<AssessmentEvent>>(
      "/assessment-events/",
      { params }
    );
    return data;
  },

  async create(payload: {
    client_event_id: string;
    event_type: AssessmentEventType;
    attempt_id?: string | null;
    question_id?: string | null;
    client_timestamp: string;
    sequence_number: number;
    payload: Record<string, unknown>;
  }): Promise<AssessmentEvent> {
    const { data } = await apiClient.post<AssessmentEvent>(
      "/assessment-events/",
      payload
    );
    return data;
  },
};

export const adminService = {
  async listUsers(): Promise<AdminUserSummary[]> {
    const { data } = await apiClient.get<AdminUserSummary[]>("/admin/users/");
    return data;
  },

  async listRoles(): Promise<RoleRecord[]> {
    const { data } = await apiClient.get<RoleRecord[]>("/admin/roles/");
    return data;
  },
};

import type {
  AssessmentDetail,
  AssessmentListItem,
  DashboardStats,
  QuestionDetail,
  QuestionListItem,
  QuestionOption,
  QuestionType,
  QuestionVersion,
  TagDimension,
  TagValue,
} from "../types";

export const dashboardService = {
  async getStats(): Promise<DashboardStats> {
    const { data } = await apiClient.get<DashboardStats>("/assessments/dashboard-stats/");
    return data;
  },
};

export const taxonomyService = {
  async listDimensions(): Promise<TagDimension[]> {
    const { data } = await apiClient.get<PaginatedResponse<TagDimension> | TagDimension[]>(
      "/taxonomy/dimensions/"
    );
    return Array.isArray(data) ? data : data.results;
  },
  async createDimension(payload: {
    code: string;
    name: string;
    description?: string;
    selection_mode: "SINGLE" | "MULTIPLE";
    is_required_for_publish: boolean;
  }): Promise<TagDimension> {
    const { data } = await apiClient.post<TagDimension>("/taxonomy/dimensions/", payload);
    return data;
  },
  async toggleDimension(id: string, is_active: boolean): Promise<TagDimension> {
    const { data } = await apiClient.patch<TagDimension>(`/taxonomy/dimensions/${id}/`, {
      is_active,
    });
    return data;
  },
  async createValue(payload: {
    dimension: string;
    code: string;
    label: string;
    parent?: string | null;
  }): Promise<TagValue> {
    const { data } = await apiClient.post<TagValue>("/taxonomy/values/", payload);
    return data;
  },
};

export const questionsService = {
  async getEditorDashboard(): Promise<import("../types").EditorDashboardSummary> {
    const { data } = await apiClient.get<import("../types").EditorDashboardSummary>(
      "/questions/editor-dashboard/"
    );
    return data;
  },
  async list(params?: {
    status?: string;
    search?: string;
    difficulty?: string;
    question_type?: string;
    tag_value?: string;
    ordering?: string;
    page?: number;
  }): Promise<PaginatedResponse<QuestionListItem>> {
    const { data } = await apiClient.get<PaginatedResponse<QuestionListItem>>(
      "/questions/",
      { params }
    );
    return data;
  },
  async duplicate(id: string): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/questions/${id}/duplicate/`, {});
    return data;
  },
  async uploadAsset(id: string, file: File) {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post(`/questions/${id}/assets/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data as { id: string; original_filename: string; mime_type: string; file_size: number; file_url?: string };
  },
  async getImportHistory() {
    const { data } = await apiClient.get<
      Array<{
        id: string;
        filename: string;
        file_format: string;
        total_rows: number;
        valid_rows: number;
        error_count: number;
        imported_rows?: number;
        status: string;
        created_at: string;
      }>
    >("/questions/import-history/");
    return data;
  },
  async get(id: string): Promise<QuestionDetail> {
    const { data } = await apiClient.get<QuestionDetail>(`/questions/${id}/`);
    return data;
  },
  async versions(id: string): Promise<QuestionVersion[]> {
    const { data } = await apiClient.get<QuestionVersion[]>(`/questions/${id}/versions/`);
    return data;
  },
  async create(payload: {
    question_type: QuestionType;
    stem: string;
    description?: string;
    explanation?: string;
    reference_source?: string;
    difficulty_label?: string;
    options: QuestionOption[];
    tag_value_ids: string[];
  }): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>("/questions/", payload);
    return data;
  },
  async update(
    id: string,
    payload: Partial<{
      question_type: QuestionType;
      stem: string;
      description: string;
      explanation: string;
      reference_source: string;
      difficulty_label: string;
      options: QuestionOption[];
      tag_value_ids: string[];
    }>
  ): Promise<QuestionDetail> {
    const { data } = await apiClient.patch<QuestionDetail>(`/questions/${id}/`, payload);
    return data;
  },
  async submitReview(id: string, comment = ""): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/questions/${id}/submit-review/`, {
      comment,
    });
    return data;
  },
  async approve(id: string, comment = ""): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/questions/${id}/approve/`, {
      comment,
    });
    return data;
  },
  async reject(id: string, comment: string): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/questions/${id}/reject/`, {
      comment,
    });
    return data;
  },
  async retire(id: string, comment = ""): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/questions/${id}/retire/`, {
      comment,
    });
    return data;
  },
  async previewImport(file: File): Promise<{
    total_rows: number;
    valid_rows: number;
    error_count: number;
    errors: Array<{ row: number; errors: string[] }>;
  }> {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post("/questions/import/preview/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async commitImport(file: File): Promise<{ imported_rows: number }> {
    const form = new FormData();
    form.append("file", file);
    const { data } = await apiClient.post("/questions/import/commit/", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async downloadCsv(endpoint: string, filename: string): Promise<void> {
    const res = await apiClient.get(endpoint, { responseType: "blob" });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export const assessmentsService = {
  async list(): Promise<AssessmentListItem[]> {
    const { data } = await apiClient.get<AssessmentListItem[]>("/assessments/");
    return data;
  },
  async get(id: string): Promise<AssessmentDetail> {
    const { data } = await apiClient.get<AssessmentDetail>(`/assessments/${id}/`);
    return data;
  },
  async create(payload: {
    title: string;
    description?: string;
    instructions?: string;
    duration_minutes?: number | null;
    permitted_attempts: number;
    randomize_questions: boolean;
    randomize_options: boolean;
    report_release_mode: "IMMEDIATE" | "MANUAL" | "DELAYED";
    question_version_ids: string[];
  }): Promise<AssessmentDetail> {
    const { data } = await apiClient.post<AssessmentDetail>("/assessments/", payload);
    return data;
  },
  async publish(id: string): Promise<AssessmentDetail> {
    const { data } = await apiClient.post<AssessmentDetail>(`/assessments/${id}/publish/`, {});
    return data;
  },
};

import type {
  AdminAnalyticsSummary,
  AssessmentActivityResponse,
  AttemptOutcomesResponse,
  GlobalSearchResponse,
  NotificationItem,
  NotificationsResponse,
  RecentAttemptsResponse,
} from "../types";

export const analyticsService = {
  async getSummary(): Promise<AdminAnalyticsSummary> {
    const { data } = await apiClient.get<AdminAnalyticsSummary>("/admin/analytics/summary/");
    return data;
  },
  async getAssessmentActivity(range: "7d" | "30d" | "90d" = "30d"): Promise<AssessmentActivityResponse> {
    const { data } = await apiClient.get<AssessmentActivityResponse>(
      "/admin/analytics/assessment-activity/",
      { params: { range } }
    );
    return data;
  },
  async getAttemptOutcomes(): Promise<AttemptOutcomesResponse> {
    const { data } = await apiClient.get<AttemptOutcomesResponse>(
      "/admin/analytics/attempt-outcomes/"
    );
    return data;
  },
  async getRecentAttempts(params?: {
    search?: string;
    status?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }): Promise<RecentAttemptsResponse> {
    const { data } = await apiClient.get<RecentAttemptsResponse>(
      "/admin/attempts/recent/",
      { params }
    );
    return data;
  },
};

export const searchService = {
  async globalSearch(query: string): Promise<GlobalSearchResponse> {
    const { data } = await apiClient.get<GlobalSearchResponse>("/admin/search/", {
      params: { q: query },
    });
    return data;
  },
};

export const notificationsService = {
  async list(): Promise<NotificationsResponse> {
    const { data } = await apiClient.get<NotificationsResponse>("/notifications/");
    return data;
  },
  async markRead(id: string): Promise<NotificationItem> {
    const { data } = await apiClient.post<NotificationItem>(`/notifications/${id}/read/`, {});
    return data;
  },
  async markAllRead(): Promise<{ updated: number; unread_count: number }> {
    const { data } = await apiClient.post<{ updated: number; unread_count: number }>(
      "/notifications/read-all/",
      {}
    );
    return data;
  },
};

import type {
  AssessmentPreview,
  CandidateDetail,
  CandidateListResponse,
} from "../types";

export const candidatesService = {
  async list(params?: {
    search?: string;
    status?: string;
    verified?: string;
    ordering?: string;
    page?: number;
    page_size?: number;
  }): Promise<CandidateListResponse> {
    const { data } = await apiClient.get<CandidateListResponse>("/admin/candidates/", {
      params,
    });
    return data;
  },
  async get(id: string): Promise<CandidateDetail> {
    const { data } = await apiClient.get<CandidateDetail>(`/admin/candidates/${id}/`);
    return data;
  },
  async suspend(id: string, reason: string): Promise<{ id: string; is_suspended: boolean }> {
    const { data } = await apiClient.post(`/admin/candidates/${id}/suspend/`, { reason });
    return data;
  },
  async activate(id: string): Promise<{ id: string; is_suspended: boolean; is_active: boolean }> {
    const { data } = await apiClient.post(`/admin/candidates/${id}/activate/`, {});
    return data;
  },
  async previewAssessment(id: string): Promise<AssessmentPreview> {
    const { data } = await apiClient.get<AssessmentPreview>(`/assessments/${id}/preview/`);
    return data;
  },
};

import type {
  AttemptQuestionsResponse,
  AttemptStateResponse,
  CandidateAttemptSummary,
  CandidateDashboardResponse,
} from "../types";

export const candidatePortalService = {
  async getDashboard(): Promise<CandidateDashboardResponse> {
    const { data } = await apiClient.get<CandidateDashboardResponse>("/candidate/dashboard/");
    return data;
  },
  async getInstructions(assessmentId: string) {
    const { data } = await apiClient.get(
      `/candidate/assessments/${assessmentId}/instructions/`
    );
    return data as {
      assessment_id: string;
      code: string;
      title: string;
      description: string;
      instructions: string;
      version_number: number;
      question_count: number;
      duration_minutes: number | null;
      permitted_attempts: number;
      randomize_questions: boolean;
      randomize_options: boolean;
      eligibility: CandidateDashboardResponse["assessments"][number]["eligibility"];
    };
  },
  async getAttemptHistory(): Promise<{ results: CandidateAttemptSummary[] }> {
    const { data } = await apiClient.get<{ results: CandidateAttemptSummary[] }>(
      "/candidate/attempt-history/"
    );
    return data;
  },
  async getEntitlements(): Promise<{
    count: number;
    results: Array<{
      id: string;
      assessment_id: string;
      assessment_code: string;
      assessment_title: string;
      product_name: string | null;
      source: string;
      status: string;
      permitted_attempts: number;
      used_attempts: number;
      remaining_attempts: number;
      starts_at: string;
      expires_at: string | null;
      created_at: string;
    }>;
  }> {
    const { data } = await apiClient.get("/candidate/entitlements/");
    return data;
  },
  async getReports(): Promise<{
    count: number;
    results: Array<{
      id: string;
      attempt_id: string;
      assessment_code: string;
      assessment_title: string;
      attempt_number: number;
      report_version: number;
      generated_at: string;
      payload: Record<string, unknown>;
    }>;
  }> {
    const { data } = await apiClient.get("/candidate/reports/");
    return data;
  },
  async getPurchases(): Promise<{
    results: Array<{
      id: string;
      product_name?: string;
      amount_total: string;
      currency: string;
      status: string;
      provider?: string;
      provider_payment_id?: string;
      paid_at?: string | null;
      created_at: string;
    }>;
  }> {
    const { data } = await apiClient.get("/commerce/purchases/");
    return Array.isArray(data) ? { results: data } : data;
  },
};

export const attemptsService = {
  async start(assessmentId: string, sessionId: string) {
    const { data } = await apiClient.post<
      CandidateAttemptSummary & { created: boolean; resumed: boolean }
    >("/attempts/start/", {
      assessment_id: assessmentId,
      session_id: sessionId,
    });
    return data;
  },
  async getQuestions(attemptId: string): Promise<AttemptQuestionsResponse> {
    const { data } = await apiClient.get<AttemptQuestionsResponse>(
      `/attempts/${attemptId}/questions/`
    );
    return data;
  },
  async getState(attemptId: string): Promise<AttemptStateResponse> {
    const { data } = await apiClient.get<AttemptStateResponse>(
      `/attempts/${attemptId}/state/`
    );
    return data;
  },
  async saveResponse(
    attemptId: string,
    payload: {
      question_version_id: string;
      selected_option_keys?: string[];
      is_flagged?: boolean;
      expected_revision?: number;
      client_event_id: string;
      client_timestamp: string;
      current_question_index?: number;
    }
  ) {
    const { data } = await apiClient.post<{
      duplicate: boolean;
      response_id: string;
      question_version_id: string;
      selected_option_keys: string[];
      is_flagged: boolean;
      revision: number;
      server_remaining_seconds: number | null;
      saved_at: string;
    }>(`/attempts/${attemptId}/responses/`, payload);
    return data;
  },
  async ingestEvents(
    attemptId: string,
    events: Array<{
      event_type: string;
      client_event_id: string;
      question_id?: string | null;
      client_timestamp: string;
      payload?: Record<string, unknown>;
    }>
  ) {
    const { data } = await apiClient.post(`/attempts/${attemptId}/events/`, { events });
    return data;
  },
  async sync(
    attemptId: string,
    payload: {
      responses: Array<Record<string, unknown>>;
      events: Array<Record<string, unknown>>;
    }
  ) {
    const { data } = await apiClient.post(`/attempts/${attemptId}/sync/`, payload);
    return data;
  },
  async submit(attemptId: string) {
    const { data } = await apiClient.post<{
      attempt_id: string;
      status: string;
      submission_type: string;
      submitted_at?: string;
      timed_out_at?: string;
      already_finalized: boolean;
    }>(`/attempts/${attemptId}/submit/`, {});
    return data;
  },
  async heartbeat(attemptId: string, sessionId: string) {
    const { data } = await apiClient.post<{
      status: string;
      remaining_seconds: number | null;
      server_now: string;
      is_active_tab: boolean;
    }>(`/attempts/${attemptId}/heartbeat/`, { session_id: sessionId });
    return data;
  },
};

import type {
  StaffListResponse,
  StaffMember,
  StaffRoleCode,
  StaffStatisticsResponse,
} from "../types";

export const staffService = {
  async getStatistics(): Promise<StaffStatisticsResponse> {
    const { data } = await apiClient.get<StaffStatisticsResponse>("/admin/staff/statistics/");
    return data;
  },
  async list(params?: {
    search?: string;
    role?: StaffRoleCode | "";
    status?: "active" | "inactive" | "";
    ordering?: string;
    page?: number;
    page_size?: number;
  }): Promise<StaffListResponse> {
    const { data } = await apiClient.get<StaffListResponse>("/admin/staff/", { params });
    return data;
  },
  async get(id: string): Promise<StaffMember> {
    const { data } = await apiClient.get<StaffMember>(`/admin/staff/${id}/`);
    return data;
  },
  async create(payload: {
    first_name: string;
    last_name?: string;
    email: string;
    role: StaffRoleCode;
    is_active: boolean;
    send_invitation: boolean;
    password?: string;
    confirm_password?: string;
  }): Promise<StaffMember> {
    const { data } = await apiClient.post<StaffMember>("/admin/staff/", payload);
    return data;
  },
  async resendInvitation(id: string): Promise<{
    id: string;
    invitation_sent: boolean;
    invitation_status: string;
    detail: string;
  }> {
    const { data } = await apiClient.post(`/admin/staff/${id}/resend-invitation/`, {});
    return data;
  },
  async update(
    id: string,
    payload: Partial<{
      first_name: string;
      last_name: string;
      email: string;
      role: StaffRoleCode;
      is_active: boolean;
    }>
  ): Promise<StaffMember> {
    const { data } = await apiClient.patch<StaffMember>(`/admin/staff/${id}/`, payload);
    return data;
  },
  async deactivate(id: string, reason = ""): Promise<StaffMember> {
    const { data } = await apiClient.post<StaffMember>(`/admin/staff/${id}/deactivate/`, {
      reason,
    });
    return data;
  },
  async reactivate(id: string): Promise<StaffMember> {
    const { data } = await apiClient.post<StaffMember>(`/admin/staff/${id}/reactivate/`, {});
    return data;
  },
  async archive(id: string): Promise<{ id: string; archived: boolean; status: string; detail: string }> {
    const { data } = await apiClient.delete(`/admin/staff/${id}/`);
    return data;
  },
};

import type {
  ReviewerDashboardResponse,
  ReviewerDecisionItem,
  ReviewerQueueItem,
} from "../types";

export const reviewerService = {
  async getDashboard(): Promise<ReviewerDashboardResponse> {
    const { data } = await apiClient.get<ReviewerDashboardResponse>("/reviewer/dashboard/");
    return data;
  },
  async listPending(params?: {
    search?: string;
    difficulty?: string;
    ordering?: string;
    page?: number;
  }): Promise<PaginatedResponse<ReviewerQueueItem>> {
    const { data } = await apiClient.get<PaginatedResponse<ReviewerQueueItem>>(
      "/reviewer/pending-reviews/",
      { params }
    );
    return data;
  },
  async listMyReviews(tab: "ALL" | "APPROVED" | "RETURNED" = "ALL"): Promise<{
    count: number;
    results: ReviewerDecisionItem[];
  }> {
    const { data } = await apiClient.get("/reviewer/my-reviews/", { params: { tab } });
    return data;
  },
  async getQuestion(questionId: string): Promise<QuestionDetail> {
    const { data } = await apiClient.get<QuestionDetail>(`/reviewer/reviews/${questionId}/`);
    return data;
  },
  async addComment(questionId: string, comment: string) {
    const { data } = await apiClient.post(`/reviewer/reviews/${questionId}/comments/`, { comment });
    return data;
  },
  async approve(questionId: string, comment = ""): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/reviewer/reviews/${questionId}/approve/`, { comment });
    return data;
  },
  async returnForRevision(questionId: string, comment: string): Promise<QuestionDetail> {
    const { data } = await apiClient.post<QuestionDetail>(`/reviewer/reviews/${questionId}/return/`, { comment });
    return data;
  },
  async listHistory(params?: {
    decision?: string;
    search?: string;
    page?: number;
  }): Promise<PaginatedResponse<ReviewerDecisionItem>> {
    const { data } = await apiClient.get<PaginatedResponse<ReviewerDecisionItem>>(
      "/reviewer/history/",
      { params }
    );
    return data;
  },
  async getQueue(): Promise<{
    pending: ReviewerQueueItem[];
    recently_approved: ReviewerQueueItem[];
  }> {
    const { data } = await apiClient.get("/reviewer/queue/");
    return data;
  },
};

export interface SupportDashboardResponse {
  counts: {
    total_candidates: number;
    total_requests: number;
    escalated_requests: number;
    payment_issues: number;
    active_entitlements: number;
    in_progress_attempts: number;
  };
  recent_requests: SupportRequestItem[];
  recent_activity: Array<{
    id: string;
    action: string;
    actor_email: string | null;
    entity_type: string;
    entity_id: string;
    reason: string;
    created_at: string;
  }>;
}

export interface SupportCandidateRow {
  id: string;
  candidate_code: string;
  name: string;
  email: string;
  is_active: boolean;
  is_suspended: boolean;
  is_email_verified: boolean;
  active_entitlements: number;
  payment_count: number;
  last_login: string | null;
  created_at: string;
}

export interface SupportPaymentRow {
  id: string;
  candidate_id?: string;
  candidate_email?: string;
  product_name: string;
  amount_total: string;
  currency: string;
  provider: string;
  provider_payment_id: string;
  status: string;
  paid_at?: string | null;
  created_at: string;
  diagnosis: { code: string; label: string; healthy: boolean };
}

export interface SupportAttemptRow {
  id: string;
  candidate_id?: string;
  candidate_email?: string;
  assessment_title: string;
  attempt_number: number;
  status: string;
  current_question_index?: number;
  started_at: string;
  submitted_at: string | null;
  resume_eligible?: boolean;
}

export interface SupportRequestItem {
  id: string;
  candidate_id: string;
  candidate_email: string;
  author_email: string | null;
  category: string;
  note: string;
  escalated_to_admin: boolean;
  created_at: string;
}

export const supportService = {
  async getDashboard(): Promise<SupportDashboardResponse> {
    const { data } = await apiClient.get<SupportDashboardResponse>("/support/dashboard/");
    return data;
  },
  async listCandidates(params?: { search?: string; status?: string; page?: number }): Promise<PaginatedResponse<SupportCandidateRow>> {
    const { data } = await apiClient.get<PaginatedResponse<SupportCandidateRow>>("/support/candidates/", { params });
    return data;
  },
  async getCandidate(id: string) {
    const { data } = await apiClient.get(`/support/candidates/${id}/`);
    return data as {
      id: string;
      candidate_code: string;
      name: string;
      email: string;
      is_active: boolean;
      is_suspended: boolean;
      is_email_verified: boolean;
      created_at: string;
      last_login: string | null;
      payments: SupportPaymentRow[];
      entitlements: Array<{
        id: string;
        assessment_title: string;
        product_name: string | null;
        source: string;
        status: string;
        permitted_attempts: number;
        starts_at: string;
        expires_at: string | null;
      }>;
      attempts: SupportAttemptRow[];
      support_notes: Array<{
        id: string;
        category: string;
        note: string;
        escalated_to_admin: boolean;
        author_email: string | null;
        created_at: string;
      }>;
    };
  },
  async listPayments(params?: { search?: string; status?: string; page?: number }): Promise<PaginatedResponse<SupportPaymentRow>> {
    const { data } = await apiClient.get<PaginatedResponse<SupportPaymentRow>>("/support/payments/", { params });
    return data;
  },
  async listAttempts(params?: { search?: string; status?: string; page?: number }): Promise<PaginatedResponse<SupportAttemptRow>> {
    const { data } = await apiClient.get<PaginatedResponse<SupportAttemptRow>>("/support/attempts/", { params });
    return data;
  },
  async getAttempt(id: string) {
    const { data } = await apiClient.get(`/support/attempts/${id}/`);
    return data as SupportAttemptRow & {
      last_saved_at: string | null;
      saved_response_count: number;
      events: Array<{
        id: string;
        event_type: string;
        sequence_number: number;
        client_timestamp: string;
        server_received_at: string;
      }>;
    };
  },
  async listActivity(params?: { search?: string; event_type?: string; page?: number }) {
    const { data } = await apiClient.get<
      PaginatedResponse<{
        id: string;
        user_email: string;
        attempt_id: string | null;
        event_type: string;
        sequence_number: number;
        client_timestamp: string;
        server_received_at: string;
      }>
    >("/support/activity/", { params });
    return data;
  },
  async listRequests(params?: { escalated?: string; category?: string; page?: number }): Promise<PaginatedResponse<SupportRequestItem>> {
    const { data } = await apiClient.get<PaginatedResponse<SupportRequestItem>>("/support/requests/", { params });
    return data;
  },
  async createRequest(payload: {
    candidate_id: string;
    category: string;
    note: string;
    escalated_to_admin: boolean;
  }): Promise<SupportRequestItem> {
    const { data } = await apiClient.post<SupportRequestItem>("/support/requests/", payload);
    return data;
  },
};
