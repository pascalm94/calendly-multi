import { google, calendar_v3 } from "googleapis";
import { prisma } from "../../lib/prisma";
import { redis } from "../../lib/redis";
import { getAuthenticatedClient } from "../../lib/google";

const MAX_CALENDARS = 3;
const SLOTS_CACHE_TTL = 120; // 2 minutes

// --- Calendar connections ---

export async function getUserCalendars(userId: string) {
  return prisma.calendarConnection.findMany({ where: { userId } });
}

export async function listGoogleCalendars(userId: string) {
  const oauth2Client = await getAuthenticatedClient(userId);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });
  const { data } = await calendar.calendarList.list();
  return (data.items || []).map((cal) => ({
    id: cal.id,
    summary: cal.summary,
    backgroundColor: cal.backgroundColor,
    primary: cal.primary || false,
  }));
}

export async function addCalendar(
  userId: string,
  data: { googleCalendarId: string; calendarName: string; color?: string },
) {
  const count = await prisma.calendarConnection.count({ where: { userId } });
  if (count >= MAX_CALENDARS) {
    throw new Error(`Maximum of ${MAX_CALENDARS} calendars allowed`);
  }
  const calendar = await prisma.calendarConnection.create({
    data: { userId, ...data },
  });
  await invalidateUserSlotsCache(userId);
  return calendar;
}

export async function toggleCalendar(id: string, isActive: boolean, userId: string) {
  const connection = await prisma.calendarConnection.findUniqueOrThrow({ where: { id } });
  if (connection.userId !== userId) {
    const error = new Error("You are not authorized to modify this calendar");
    (error as any).status = 403;
    throw error;
  }
  const calendar = await prisma.calendarConnection.update({
    where: { id },
    data: { isActive },
  });
  await invalidateUserSlotsCache(userId);
  return calendar;
}

export async function deleteCalendar(id: string, userId: string) {
  const connection = await prisma.calendarConnection.findUniqueOrThrow({ where: { id } });
  if (connection.userId !== userId) {
    const error = new Error("You are not authorized to delete this calendar");
    (error as any).status = 403;
    throw error;
  }
  const result = await prisma.calendarConnection.delete({ where: { id } });
  await invalidateUserSlotsCache(userId);
  return result;
}

// --- Availability rules ---

export async function getAvailabilityRules(userId: string) {
  return prisma.availabilityRule.findMany({
    where: { userId },
    orderBy: { dayOfWeek: "asc" },
  });
}

export async function updateMeetingDuration(userId: string, duration: number) {
  return prisma.user.update({ where: { id: userId }, data: { meetingDuration: duration } });
}

export async function upsertAvailabilityRule(
  userId: string,
  data: { dayOfWeek: number; startTime: string; endTime: string; isActive?: boolean },
) {
  return prisma.availabilityRule.upsert({
    where: { userId_dayOfWeek: { userId, dayOfWeek: data.dayOfWeek } },
    create: { userId, ...data },
    update: data,
  });
}

// --- Slot computation ---

export interface TimeSlot {
  start: string; // ISO string
  end: string;   // ISO string
}

/**
 * Convert a "YYYY-MM-DD" + "HH:MM" expressed in a given timezone to a UTC Date.
 * Works by finding the UTC instant that displays as (HH:MM) in the target timezone.
 */
export function zonedToUtc(dateStr: string, timeStr: string, timezone: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hours, minutes] = timeStr.split(":").map(Number);

  // Provisional: treat the local time naively as UTC
  const provisional = new Date(Date.UTC(year, month - 1, day, hours, minutes, 0));

  // Ask Intl what hour/minute this UTC instant shows in the target timezone
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(provisional);

  const shownH = parseInt(parts.find((p) => p.type === "hour")!.value);
  const shownM = parseInt(parts.find((p) => p.type === "minute")!.value);

  // Correction: shift provisional so the timezone shows the desired (hours, minutes)
  let diffMin = (hours * 60 + minutes) - (shownH * 60 + shownM);
  // Handle midnight wrap-around (e.g. 23:00 shown vs 00:00 target)
  if (diffMin > 720) diffMin -= 1440;
  if (diffMin < -720) diffMin += 1440;

  return new Date(provisional.getTime() + diffMin * 60_000);
}

export async function fetchGoogleEvents(
  userId: string,
  timeMin: Date,
  timeMax: Date,
): Promise<calendar_v3.Schema$Event[]> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { calendars: { where: { isActive: true } } },
  });

  if (!user.googleAccessToken || user.calendars.length === 0) return [];

  const oauth2Client = await getAuthenticatedClient(userId);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  // Parallelize Google Calendar API calls
  const results = await Promise.all(
    user.calendars.map(async (conn) => {
      try {
        const { data } = await calendar.events.list({
          calendarId: conn.googleCalendarId,
          timeMin: timeMin.toISOString(),
          timeMax: timeMax.toISOString(),
          singleEvents: true,
          orderBy: "startTime",
        });
        return data.items || [];
      } catch (error) {
        console.error(`Error fetching events for calendar ${conn.googleCalendarId}:`, error);
        return [];
      }
    }),
  );

  return results.flat();
}

// --- Redis cache helpers ---

async function invalidateUserSlotsCache(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { username: true } });
  if (!user) return;
  const pattern = `slots:${user.username}:*`;
  const keys = await redis.keys(pattern);
  if (keys.length > 0) {
    await redis.del(...keys);
  }
}

export async function invalidateSlotsCacheForUser(userId: string) {
  await invalidateUserSlotsCache(userId);
}

export async function getAvailableSlots(
  username: string,
  date: string,
): Promise<{ user: { name: string; username: string; timezone: string; meetingDuration: number }; slots: TimeSlot[] } | null> {
  // Check Redis cache first
  const cacheKey = `slots:${username}:${date}`;
  const cached = await redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const user = await prisma.user.findUnique({
    where: { username },
    include: { availabilityRules: { where: { isActive: true } }, calendars: { where: { isActive: true } } },
  });

  if (!user) return null;

  const durationMinutes = user.meetingDuration;
  const userInfo = { name: user.name, username: user.username, timezone: user.timezone, meetingDuration: durationMinutes };

  // Use noon UTC to get the day-of-week safely regardless of server timezone
  const dayOfWeek = new Date(date + "T12:00:00Z").getDay(); // 0=Sun, 6=Sat

  // Find availability rule for this day
  const rule = user.availabilityRules.find((r) => r.dayOfWeek === dayOfWeek);
  if (!rule) {
    const result = { user: userInfo, slots: [] };
    await redis.set(cacheKey, JSON.stringify(result), "EX", SLOTS_CACHE_TTL);
    return result;
  }

  // Build the window from the rule, interpreting times in the user's timezone
  const dayStart = zonedToUtc(date, rule.startTime, user.timezone);
  const dayEnd = zonedToUtc(date, rule.endTime, user.timezone);

  // Fetch busy events from Google Calendar
  let busySlots: { start: Date; end: Date }[] = [];
  if (user.calendars.length > 0 && user.googleAccessToken) {
    try {
      const events = await fetchGoogleEvents(user.id, dayStart, dayEnd);
      busySlots = events
        .filter((e) => e.start?.dateTime && e.end?.dateTime)
        .map((e) => ({
          start: new Date(e.start!.dateTime!),
          end: new Date(e.end!.dateTime!),
        }));
    } catch (error) {
      console.error("Error fetching Google events for slot calc:", error);
    }
  }

  // Also fetch existing bookings for this user on this day
  const existingBookings = await prisma.booking.findMany({
    where: {
      userId: user.id,
      status: "CONFIRMED",
      startTime: { gte: dayStart },
      endTime: { lte: dayEnd },
    },
  });
  for (const b of existingBookings) {
    busySlots.push({ start: b.startTime, end: b.endTime });
  }

  // Sort busy slots
  busySlots.sort((a, b) => a.start.getTime() - b.start.getTime());

  // Generate slots starting at the top of each hour within the availability window
  const slots: TimeSlot[] = [];
  const slotDurationMs = durationMinutes * 60 * 1000;
  const hourMs = 60 * 60 * 1000;

  // Round cursor up to the next whole hour at or after dayStart
  const firstSlot = new Date(dayStart);
  if (firstSlot.getMinutes() !== 0 || firstSlot.getSeconds() !== 0) {
    firstSlot.setHours(firstSlot.getHours() + 1, 0, 0, 0);
  } else {
    firstSlot.setSeconds(0, 0);
  }

  let cursor = firstSlot.getTime();

  while (cursor + slotDurationMs <= dayEnd.getTime()) {
    const slotStart = cursor;
    const slotEnd = cursor + slotDurationMs;

    const isBusy = busySlots.some(
      (busy) => slotStart < busy.end.getTime() && slotEnd > busy.start.getTime(),
    );

    if (!isBusy) {
      slots.push({
        start: new Date(slotStart).toISOString(),
        end: new Date(slotEnd).toISOString(),
      });
    }

    cursor += hourMs;
  }

  const result = { user: userInfo, slots };
  await redis.set(cacheKey, JSON.stringify(result), "EX", SLOTS_CACHE_TTL);
  return result;
}
