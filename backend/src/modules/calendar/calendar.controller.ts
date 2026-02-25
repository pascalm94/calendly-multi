import { Response } from "express";
import { z } from "zod";
import { AuthRequest } from "../../middleware/auth";
import * as calendarService from "./calendar.service";

const addCalendarSchema = z.object({
  googleCalendarId: z.string().min(1),
  calendarName: z.string().min(1),
  color: z.string().optional(),
});

const toggleCalendarSchema = z.object({
  isActive: z.boolean(),
});

const availabilityRuleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  isActive: z.boolean().optional(),
});

const setAvailabilitySchema = z.object({
  rules: z.array(availabilityRuleSchema).min(1),
  duration: z.number().int().min(15).max(120).optional(),
});

export async function getCalendars(req: AuthRequest, res: Response) {
  const calendars = await calendarService.getUserCalendars(req.userId!);
  res.json({ data: calendars });
}

export async function listGoogleCalendars(req: AuthRequest, res: Response) {
  try {
    const calendars = await calendarService.listGoogleCalendars(req.userId!);
    res.json({ data: calendars });
  } catch (error) {
    console.error("Error listing Google calendars:", error);
    res.status(500).json({ message: "Failed to fetch Google calendars" });
  }
}

export async function addCalendar(req: AuthRequest, res: Response) {
  const parsed = addCalendarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten().fieldErrors });
    return;
  }
  try {
    const calendar = await calendarService.addCalendar(req.userId!, parsed.data);
    res.status(201).json({ data: calendar });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Maximum")) {
      res.status(400).json({ message: error.message });
      return;
    }
    throw error;
  }
}

export async function toggleCalendar(req: AuthRequest, res: Response) {
  const id = req.params.id as string;
  const parsed = toggleCalendarSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten().fieldErrors });
    return;
  }
  try {
    const calendar = await calendarService.toggleCalendar(id, parsed.data.isActive, req.userId!);
    res.json({ data: calendar });
  } catch (error) {
    if (error instanceof Error && (error as any).status === 403) {
      res.status(403).json({ message: error.message });
      return;
    }
    throw error;
  }
}

export async function deleteCalendar(req: AuthRequest, res: Response) {
  const id = req.params.id as string;
  try {
    await calendarService.deleteCalendar(id, req.userId!);
    res.status(204).send();
  } catch (error) {
    if (error instanceof Error && (error as any).status === 403) {
      res.status(403).json({ message: error.message });
      return;
    }
    throw error;
  }
}

export async function getAvailability(req: AuthRequest, res: Response) {
  const rules = await calendarService.getAvailabilityRules(req.userId!);
  res.json({ data: rules });
}

export async function setAvailability(req: AuthRequest, res: Response) {
  const parsed = setAvailabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid request", errors: parsed.error.flatten().fieldErrors });
    return;
  }
  const ops: Promise<any>[] = [
    Promise.all(
      parsed.data.rules.map((rule) =>
        calendarService.upsertAvailabilityRule(req.userId!, rule)
      )
    ),
  ];
  if (parsed.data.duration !== undefined) {
    ops.push(calendarService.updateMeetingDuration(req.userId!, parsed.data.duration));
  }
  ops.push(calendarService.invalidateSlotsCacheForUser(req.userId!));
  const [rules] = await Promise.all(ops);
  res.json({ data: rules });
}
