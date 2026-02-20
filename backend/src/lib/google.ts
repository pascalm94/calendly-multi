import { google } from "googleapis";
import { prisma } from "./prisma";
import { env } from "../config/env";
import { decryptGoogleTokens } from "../modules/auth/auth.service";
import crypto from "crypto";

function encrypt(text: string): string {
  const key = Buffer.from(env.ENCRYPTION_KEY, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export async function getAuthenticatedClient(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const tokens = decryptGoogleTokens(user);

  if (!tokens.accessToken) {
    throw new Error("No Google tokens found for user");
  }

  const oauth2Client = new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI,
  );

  oauth2Client.setCredentials({
    access_token: tokens.accessToken,
    refresh_token: tokens.refreshToken,
  });

  oauth2Client.on("tokens", async (newTokens) => {
    const update: Record<string, string> = {};
    if (newTokens.access_token) {
      update.googleAccessToken = encrypt(newTokens.access_token);
    }
    if (newTokens.refresh_token) {
      update.googleRefreshToken = encrypt(newTokens.refresh_token);
    }
    if (newTokens.expiry_date) {
      await prisma.user.update({
        where: { id: userId },
        data: { ...update, tokenExpiresAt: new Date(newTokens.expiry_date) },
      });
    } else if (Object.keys(update).length > 0) {
      await prisma.user.update({ where: { id: userId }, data: update });
    }
  });

  return oauth2Client;
}
