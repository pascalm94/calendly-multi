import { Request, Response } from "express";
import { z } from "zod";
import { AuthRequest } from "../../middleware/auth";
import * as bookingService from "./booking.service";

const createBookingSchema = z.object({
  userId: z.string().uuid(),
  guestName: z.string().min(1).max(100),
  guestEmail: z.string().email(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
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

  try {
    const booking = await bookingService.createBooking({
      ...parsed.data,
      startTime: new Date(parsed.data.startTime),
      endTime: new Date(parsed.data.endTime),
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
