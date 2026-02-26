import { Request, Response } from "express";
import { z } from "zod";
import { AuthRequest } from "../../middleware/auth";
import * as bookingService from "./booking.service";
import { prisma } from "../../lib/prisma";
import { zonedToUtc, fetchGoogleEvents } from "../calendar/calendar.service";

const createBookingSchema = z.object({
  username: z.string().min(1),
  guestName: z.string().min(1).max(100),
  guestEmail: z.string().email(),
  startTime: z.string().datetime(),
  duration: z.number().int().min(15).max(120).default(30),
  timezone: z.string().min(1),
  notes: z.string().max(500).optional(),
});

export async function getBookings(req: AuthRequest, res: Response) {
  const bookings = await bookingService.getUserBookings(req.userId!);
  res.json({ data: bookings });
}

export async function createBooking(req: Request, res: Response) {
  const parsed = createBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten().fieldErrors });
    return;
  }

  const user = await prisma.user.findUnique({ where: { username: parsed.data.username } });
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  const startTime = new Date(parsed.data.startTime);
  const endTime = new Date(startTime.getTime() + parsed.data.duration * 60 * 1000);

  try {
    const booking = await bookingService.createBooking({
      userId: user.id,
      guestName: parsed.data.guestName,
      guestEmail: parsed.data.guestEmail,
      startTime,
      endTime,
      duration: parsed.data.duration,
      timezone: parsed.data.timezone,
      notes: parsed.data.notes,
    });
    res.status(201).json({ data: booking });
  } catch (error) {
    if (error instanceof Error && error.message.includes("no longer available")) {
      res.status(409).json({ message: error.message });
      return;
    }
    throw error;
  }
}

export async function cancelBooking(req: AuthRequest, res: Response) {
  const id = req.params.id as string;
  try {
    const booking = await bookingService.cancelBooking(id, req.userId!);
    res.json({ data: booking });
  } catch (error) {
    if (error instanceof Error && (error as any).status === 403) {
      res.status(403).json({ message: error.message });
      return;
    }
    throw error;
  }
}

export async function getAvailableSlots(req: Request, res: Response) {
  const username = req.params.username as string;
  const date = req.query.date as string;

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ message: "Date parameter required in YYYY-MM-DD format" });
    return;
  }

  const result = await bookingService.getAvailableSlots(username, date);
  if (!result) {
    res.status(404).json({ message: "User not found" });
    return;
  }
  res.json({ data: result });
}

export async function getAvailabilityDays(req: Request, res: Response) {
  const username = req.params.username as string;
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }
  const rules = await prisma.availabilityRule.findMany({
    where: { userId: user.id, isActive: true },
    select: { dayOfWeek: true },
  });
  res.json({ data: { days: rules.map((r) => r.dayOfWeek), meetingDuration: user.meetingDuration, name: user.name, avatarUrl: user.avatarUrl } });
}

export async function getMonthFullDates(req: Request, res: Response) {
  const username = req.params.username as string;
  const month = req.query.month as string; // "YYYY-MM"

  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    res.status(400).json({ message: "month parameter required (YYYY-MM)" });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { username },
    include: {
      availabilityRules: { where: { isActive: true } },
      calendars: { where: { isActive: true } },
    },
  });
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  const [year, monthNum] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(year, monthNum - 1, 1));
  const monthEnd = new Date(Date.UTC(year, monthNum, 1)); // exclusive

  // Fetch all confirmed DB bookings for the month
  const dbBookings = await prisma.booking.findMany({
    where: {
      userId: user.id,
      status: "CONFIRMED",
      startTime: { gte: monthStart, lt: monthEnd },
    },
    select: { startTime: true, endTime: true },
  });

  // Fetch Google Calendar events for the entire month in one API call
  let googleBusy: { start: Date; end: Date }[] = [];
  if (user.googleAccessToken && user.calendars.length > 0) {
    try {
      const events = await fetchGoogleEvents(user.id, monthStart, monthEnd);
      googleBusy = events
        .filter((e) => e.start?.dateTime && e.end?.dateTime)
        .map((e) => ({ start: new Date(e.start!.dateTime!), end: new Date(e.end!.dateTime!) }));
    } catch (err) {
      console.error("Error fetching Google events for month-full:", err);
    }
  }

  // All busy intervals combined
  const allBusy = [
    ...dbBookings.map((b) => ({ start: b.startTime, end: b.endTime })),
    ...googleBusy,
  ];

  const HOUR_MS = 60 * 60_000;
  const slotMs = user.meetingDuration * 60_000;
  const fullDates: string[] = [];

  // Walk each day of the month
  let cursor = new Date(monthStart);
  while (cursor < monthEnd) {
    const dateStr = cursor.toISOString().slice(0, 10);
    const dayOfWeek = new Date(dateStr + "T12:00:00Z").getDay();
    const rule = user.availabilityRules.find((r) => r.dayOfWeek === dayOfWeek);

    if (rule) {
      const dayStart = zonedToUtc(dateStr, rule.startTime, user.timezone);
      const dayEnd = zonedToUtc(dateStr, rule.endTime, user.timezone);

      // Round first slot up to the next whole hour
      const firstSlot = new Date(dayStart);
      if (firstSlot.getMinutes() !== 0 || firstSlot.getSeconds() !== 0) {
        firstSlot.setHours(firstSlot.getHours() + 1, 0, 0, 0);
      }

      let totalSlots = 0;
      let hasAvailableSlot = false;
      let t = firstSlot.getTime();
      while (t + slotMs <= dayEnd.getTime()) {
        totalSlots++;
        const isBusy = allBusy.some(
          (busy) => t < busy.end.getTime() && t + slotMs > busy.start.getTime()
        );
        if (!isBusy) hasAvailableSlot = true;
        t += HOUR_MS;
      }

      if (totalSlots > 0 && !hasAvailableSlot) {
        fullDates.push(dateStr);
      }
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  res.json({ data: fullDates });
}
