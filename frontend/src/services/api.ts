import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

// Access token lives strictly in memory — never in localStorage or sessionStorage.
let inMemoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "/api/v1";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

let isRefreshing = false;
let pendingQueue: Array<{
  resolve: (token: string | null) => void;
  reject: (err: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null): void {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(token);
    }
  });
  pendingQueue = [];
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _retry?: boolean;
    };

    const url = originalRequest?.url || "";
    const isAuthRoute =
      url.includes("/auth/login/") ||
      url.includes("/auth/register/") ||
      url.includes("/auth/token/refresh/") ||
      url.includes("/auth/logout/");

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthRoute
    ) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (newToken) => {
              if (newToken) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
              }
              resolve(apiClient(originalRequest));
            },
            reject,
          });
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const refreshResponse = await axios.post(
          `${API_BASE_URL}/auth/token/refresh/`,
          {},
          { withCredentials: true }
        );
        const newAccess = refreshResponse.data.access as string;
        setAccessToken(newAccess);
        processQueue(null, newAccess);
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        setAccessToken(null);
        processQueue(refreshError, null);
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function extractApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const envelope = err.response?.data?.error;
    if (envelope?.message) {
      const details = envelope.details;
      if (details && typeof details === "object") {
        const firstKey = Object.keys(details)[0];
        if (firstKey) {
          const val = details[firstKey];
          const firstMsg = Array.isArray(val) ? val[0] : val;
          if (typeof firstMsg === "string") {
            return firstMsg;
          }
        }
      }
      return envelope.message;
    }
    if (!err.response) {
      return "Unable to connect to the server. Check your internet connection and try again.";
    }
    if (err.response.status >= 500) {
      return "Unable to process your request right now. Please try again later.";
    }
    if (err.response.status === 429) {
      return "Too many requests. Please wait a moment and try again.";
    }
    if (err.response.status === 403) {
      return "You do not have permission to perform this action.";
    }
    if (err.message) {
      return err.message;
    }
  }
  return "Something went wrong. Please try again.";
}
