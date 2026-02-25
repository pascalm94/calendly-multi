export interface User {
  id: string;
  email: string;
  name: string;
  username: string;
  avatarUrl?: string;
  timezone: string;
  meetingDuration: number;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarConnection {
  id: string;
  userId: string;
  googleCalendarId: string;
  calendarName: string;
  color?: string;
  isActive: boolean;
  createdAt: string;
}

export interface AvailabilityRule {
  id: string;
  userId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface Booking {
  id: string;
  userId: string;
  guestName: string;
  guestEmail: string;
  startTime: string;
  endTime: string;
  duration: number;
  meetLink?: string;
  googleEventId?: string;
  notes?: string;
  status: BookingStatus;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

export type BookingStatus = "CONFIRMED" | "CANCELLED" | "COMPLETED";

export interface TimeSlot {
  start: string;
  end: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface ApiError {
  message: string;
  statusCode: number;
}
