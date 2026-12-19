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
