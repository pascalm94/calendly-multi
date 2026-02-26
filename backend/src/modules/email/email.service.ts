import { google } from "googleapis";
import { getAuthenticatedClient } from "../../lib/google";

function buildMimeMessage(
  to: string,
  from: string,
  subject: string,
  htmlBody: string,
): string {
  const boundary = "boundary_" + Date.now().toString(36);
  const lines = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(subject).toString("base64")}?=`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(htmlBody).toString("base64"),
    "",
    `--${boundary}--`,
  ];
  return lines.join("\r\n");
}

function formatDateTime(date: Date, timezone: string): { date: string; time: string } {
  const formatter = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const timeFormatter = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
  });
  return {
    date: formatter.format(date),
    time: timeFormatter.format(date),
  };
}

function buildGuestEmailHtml(params: {
  hostName: string;
  guestName: string;
  startFormatted: { date: string; time: string };
  endFormatted: { date: string; time: string };
  duration: number;
  timezone: string;
  meetLink?: string;
  notes?: string;
}): string {
  const meetSection = params.meetLink
    ? `<tr>
        <td style="padding:8px 0;color:#555;">Lien visio</td>
        <td style="padding:8px 0;"><a href="${params.meetLink}" style="color:#1a73e8;">${params.meetLink}</a></td>
      </tr>`
    : "";

  const notesSection = params.notes
    ? `<tr>
        <td style="padding:8px 0;color:#555;">Notes</td>
        <td style="padding:8px 0;">${params.notes}</td>
      </tr>`
    : "";

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333;">
  <div style="background:#1a73e8;color:white;padding:24px;border-radius:8px 8px 0 0;text-align:center;">
    <h1 style="margin:0;font-size:22px;">Rendez-vous confirmé ✓</h1>
  </div>
  <div style="border:1px solid #e0e0e0;border-top:none;padding:24px;border-radius:0 0 8px 8px;">
    <p>Bonjour <strong>${params.guestName}</strong>,</p>
    <p>Votre rendez-vous avec <strong>${params.hostName}</strong> est confirmé.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <td style="padding:8px 0;color:#555;">Date</td>
        <td style="padding:8px 0;"><strong>${params.startFormatted.date}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Heure</td>
        <td style="padding:8px 0;"><strong>${params.startFormatted.time} – ${params.endFormatted.time}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Durée</td>
        <td style="padding:8px 0;">${params.duration} minutes</td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Fuseau horaire</td>
        <td style="padding:8px 0;">${params.timezone}</td>
      </tr>
      ${meetSection}
      ${notesSection}
    </table>
    <p style="color:#777;font-size:13px;margin-top:24px;">Cet email a été envoyé automatiquement. En cas de besoin, contactez directement ${params.hostName}.</p>
  </div>
</body>
</html>`;
}

function buildHostEmailHtml(params: {
  hostName: string;
  guestName: string;
  guestEmail: string;
  startFormatted: { date: string; time: string };
  endFormatted: { date: string; time: string };
  duration: number;
  timezone: string;
  meetLink?: string;
  notes?: string;
}): string {
  const meetSection = params.meetLink
    ? `<tr>
        <td style="padding:8px 0;color:#555;">Lien visio</td>
        <td style="padding:8px 0;"><a href="${params.meetLink}" style="color:#1a73e8;">${params.meetLink}</a></td>
      </tr>`
    : "";

  const notesSection = params.notes
    ? `<tr>
        <td style="padding:8px 0;color:#555;">Notes</td>
        <td style="padding:8px 0;">${params.notes}</td>
      </tr>`
    : "";

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;color:#333;">
  <div style="background:#34a853;color:white;padding:24px;border-radius:8px 8px 0 0;text-align:center;">
    <h1 style="margin:0;font-size:22px;">Nouvelle réservation</h1>
  </div>
  <div style="border:1px solid #e0e0e0;border-top:none;padding:24px;border-radius:0 0 8px 8px;">
    <p>Bonjour <strong>${params.hostName}</strong>,</p>
    <p>Vous avez une nouvelle réservation de <strong>${params.guestName}</strong> (${params.guestEmail}).</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <td style="padding:8px 0;color:#555;">Invité</td>
        <td style="padding:8px 0;"><strong>${params.guestName}</strong> — <a href="mailto:${params.guestEmail}" style="color:#1a73e8;">${params.guestEmail}</a></td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Date</td>
        <td style="padding:8px 0;"><strong>${params.startFormatted.date}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Heure</td>
        <td style="padding:8px 0;"><strong>${params.startFormatted.time} – ${params.endFormatted.time}</strong></td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Durée</td>
        <td style="padding:8px 0;">${params.duration} minutes</td>
      </tr>
      <tr>
        <td style="padding:8px 0;color:#555;">Fuseau horaire</td>
        <td style="padding:8px 0;">${params.timezone}</td>
      </tr>
      ${meetSection}
      ${notesSection}
    </table>
  </div>
</body>
</html>`;
}

export async function sendBookingConfirmationEmails(params: {
  userId: string;
  hostName: string;
  hostEmail: string;
  guestName: string;
  guestEmail: string;
  startTime: Date;
  endTime: Date;
  duration: number;
  timezone: string;
  meetLink?: string;
  notes?: string;
}): Promise<void> {
  const oauth2Client = await getAuthenticatedClient(params.userId);
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });

  const startFormatted = formatDateTime(params.startTime, params.timezone);
  const endFormatted = formatDateTime(params.endTime, params.timezone);

  // Email to guest
  const guestHtml = buildGuestEmailHtml({
    hostName: params.hostName,
    guestName: params.guestName,
    startFormatted,
    endFormatted,
    duration: params.duration,
    timezone: params.timezone,
    meetLink: params.meetLink,
    notes: params.notes,
  });

  const guestMime = buildMimeMessage(
    params.guestEmail,
    params.hostEmail,
    `Confirmation : Votre rendez-vous avec ${params.hostName}`,
    guestHtml,
  );

  // Email to host
  const hostHtml = buildHostEmailHtml({
    hostName: params.hostName,
    guestName: params.guestName,
    guestEmail: params.guestEmail,
    startFormatted,
    endFormatted,
    duration: params.duration,
    timezone: params.timezone,
    meetLink: params.meetLink,
    notes: params.notes,
  });

  const hostMime = buildMimeMessage(
    params.hostEmail,
    params.hostEmail,
    `Nouvelle réservation : ${params.guestName}`,
    hostHtml,
  );

  const encodedGuestMessage = Buffer.from(guestMime)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const encodedHostMessage = Buffer.from(hostMime)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  await Promise.all([
    gmail.users.messages.send({
      userId: "me",
      requestBody: { raw: encodedGuestMessage },
    }),
    gmail.users.messages.send({
      userId: "me",
      requestBody: { raw: encodedHostMessage },
    }),
  ]);
}
