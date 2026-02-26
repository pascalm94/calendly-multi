import { google } from "googleapis";
import { prisma } from "../../lib/prisma";
import { getAuthenticatedClient } from "../../lib/google";
import { getAvailableSlots as calendarGetSlots, invalidateSlotsCacheForUser } from "../calendar/calendar.service";
import { sendBookingConfirmationEmails } from "../email/email.service";
import { v4 as uuidv4 } from "uuid";

export async function getUserBookings(userId: string) {
  return prisma.booking.findMany({
    where: { userId },
    orderBy: { startTime: "asc" },
  });
}

export async function getBookingById(id: string) {
  return prisma.booking.findUnique({ where: { id } });
}

export async function createBooking(data: {
  userId: string;
  guestName: string;
  guestEmail: string;
  startTime: Date;
  endTime: Date;
  duration: number;
  timezone: string;
  notes?: string;
}) {
  // Get user to create Google Calendar event
  const user = await prisma.user.findUniqueOrThrow({ where: { id: data.userId } });

  let meetLink: string | undefined;
  let googleEventId: string | undefined;

  if (user.googleAccessToken) {
    try {
      const oauth2Client = await getAuthenticatedClient(data.userId);
      const calendar = google.calendar({ version: "v3", auth: oauth2Client });

      const event = await calendar.events.insert({
        calendarId: "primary",
        conferenceDataVersion: 1,
        requestBody: {
          summary: `Meeting with ${data.guestName}`,
          description: data.notes || `Booking via Calendly Clone`,
          start: { dateTime: data.startTime.toISOString(), timeZone: data.timezone },
          end: { dateTime: data.endTime.toISOString(), timeZone: data.timezone },
          attendees: [{ email: data.guestEmail }, { email: user.email }],
          conferenceData: {
            createRequest: {
              requestId: uuidv4(),
              conferenceSolutionKey: { type: "hangoutsMeet" },
            },
          },
        },
      });

      googleEventId = event.data.id || undefined;
      meetLink = event.data.hangoutLink || undefined;
    } catch (error) {
      console.error("Error creating Google Calendar event:", error);
      // Continue with booking even if Google event creation fails
    }
  }

  // Use a serializable transaction to prevent race conditions
  const booking = await prisma.$transaction(async (tx) => {
    const overlapping = await tx.booking.findFirst({
      where: {
        userId: data.userId,
        status: "CONFIRMED",
        startTime: { lt: data.endTime },
        endTime: { gt: data.startTime },
      },
    });

    if (overlapping) {
      throw new Error("Time slot is no longer available");
    }

    return tx.booking.create({
      data: {
        ...data,
        meetLink,
        googleEventId,
      },
    });
  }, { isolationLevel: 'Serializable' });

  // Invalidate slots cache after booking creation
  await invalidateSlotsCacheForUser(data.userId);

  // Send confirmation emails (fire-and-forget)
  sendBookingConfirmationEmails({
    userId: data.userId,
    hostName: user.name,
    hostEmail: user.email,
    guestName: data.guestName,
    guestEmail: data.guestEmail,
    startTime: data.startTime,
    endTime: data.endTime,
    duration: data.duration,
    timezone: data.timezone,
    meetLink,
    notes: data.notes,
  }).catch((err) => {
    console.error("Failed to send booking confirmation emails:", err);
  });

  return booking;
}

export async function cancelBooking(id: string, userId: string) {
  const booking = await prisma.booking.findUniqueOrThrow({
    where: { id },
    include: { user: true },
  });

  if (booking.userId !== userId) {
    const error = new Error("You are not authorized to cancel this booking");
    (error as any).status = 403;
    throw error;
  }

  // Cancel Google Calendar event if it exists
  if (booking.googleEventId && booking.user.googleAccessToken) {
    try {
      const oauth2Client = await getAuthenticatedClient(userId);
      const calendar = google.calendar({ version: "v3", auth: oauth2Client });
      await calendar.events.delete({
        calendarId: "primary",
        eventId: booking.googleEventId,
      });
    } catch (error) {
      console.error("Error deleting Google Calendar event:", error);
    }
  }

  const updatedBooking = await prisma.booking.update({
    where: { id },
    data: { status: "CANCELLED" },
  });

  // Invalidate slots cache after cancellation
  await invalidateSlotsCacheForUser(userId);

  return updatedBooking;
}

export async function getAvailableSlots(username: string, date: string) {
  return calendarGetSlots(username, date);
}
