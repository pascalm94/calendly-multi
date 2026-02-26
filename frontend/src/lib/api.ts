import axios from "axios";
import { useAuthStore } from "../stores/authStore";
import type {
  User,
  CalendarConnection,
  Booking,
  AvailabilityRule,
  TimeSlot,
  ApiResponse,
} from "../types";

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null) {
  failedQueue.forEach((p) => {
    if (error) {
      p.reject(error);
    } else {
      p.resolve(token!);
    }
  });
  failedQueue = [];
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data } = await axios.post<ApiResponse<{ accessToken: string }>>(
          "/api/auth/refresh",
          {},
          { withCredentials: true }
        );
        const newToken = data.data.accessToken;
        useAuthStore.getState().setAccessToken(newToken);
        processQueue(null, newToken);
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        useAuthStore.getState().clearAuth();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  getMe: () => api.get<ApiResponse<User>>("/auth/me").then((r) => r.data.data),
  logout: () => api.post("/auth/logout"),
  exchange: (code: string) =>
    axios
      .post<ApiResponse<{ accessToken: string }>>(
        "/api/auth/exchange",
        { code },
        { withCredentials: true }
      )
      .then((r) => r.data.data),
  updateUsername: (username: string) =>
    api.patch<ApiResponse<User>>("/auth/me", { username }).then((r) => r.data.data),
};

export const calendarApi = {
  list: () =>
    api
      .get<ApiResponse<CalendarConnection[]>>("/calendars")
      .then((r) => r.data.data),
  listGoogle: () =>
    api
      .get<ApiResponse<{ id: string | null; summary: string | null; backgroundColor: string | null; primary: boolean }[]>>("/calendars/google")
      .then((r) => r.data.data),
  add: (googleCalendarId: string, calendarName: string, color?: string) =>
    api
      .post<ApiResponse<CalendarConnection>>("/calendars", { googleCalendarId, calendarName, color })
      .then((r) => r.data.data),
  toggle: (id: string, isActive: boolean) =>
    api
      .patch<ApiResponse<CalendarConnection>>(`/calendars/${id}/toggle`, { isActive })
      .then((r) => r.data.data),
  disconnect: (id: string) => api.delete(`/calendars/${id}`),
};

export const availabilityApi = {
  get: () =>
    api
      .get<ApiResponse<AvailabilityRule[]>>("/calendars/availability")
      .then((r) => r.data.data),
  save: (rules: Omit<AvailabilityRule, "id" | "userId">[], duration?: number) =>
    api
      .put<ApiResponse<AvailabilityRule[]>>("/calendars/availability", { rules, duration })
      .then((r) => r.data.data),
  getSlots: (username: string, date: string) =>
    api
      .get<ApiResponse<{ user: { name: string; username: string; timezone: string }; slots: TimeSlot[] }>>(
        `/bookings/slots/${username}`,
        { params: { date } }
      )
      .then((r) => r.data.data.slots),
  getPublicDays: (username: string) =>
    api
      .get<ApiResponse<{ days: number[]; meetingDuration: number; name: string; avatarUrl: string | null }>>(`/bookings/availability/${username}`)
      .then((r) => r.data.data),
  getMonthFullDates: (username: string, month: string) =>
    api
      .get<ApiResponse<string[]>>(`/bookings/month-full/${username}`, { params: { month } })
      .then((r) => r.data.data),
};

export const bookingApi = {
  listUpcoming: () =>
    api
      .get<ApiResponse<Booking[]>>("/bookings", {
        params: { upcoming: true },
      })
      .then((r) => r.data.data),
  cancel: (id: string) =>
    api.patch<ApiResponse<Booking>>(`/bookings/${id}/cancel`).then((r) => r.data.data),
  create: (data: {
    username: string;
    guestName: string;
    guestEmail: string;
    startTime: string;
    duration: number;
    notes?: string;
    timezone: string;
  }) =>
    api
      .post<ApiResponse<Booking>>("/bookings", data)
      .then((r) => r.data.data),
};

export default api;
