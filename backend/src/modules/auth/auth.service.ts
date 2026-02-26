import crypto from "crypto";
import jwt from "jsonwebtoken";
import { v4 as uuidv4 } from "uuid";
import { google } from "googleapis";
import { prisma } from "../../lib/prisma";
import { redis } from "../../lib/redis";
import { env } from "../../config/env";

const SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/gmail.send",
];

const ACCESS_TOKEN_EXPIRY = "15m";
const REFRESH_TOKEN_DAYS = 7;

function getOAuth2Client() {
  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI,
  );
}

// --- Encryption helpers (AES-256-GCM) ---

function encrypt(text: string): string {
  const key = Buffer.from(env.ENCRYPTION_KEY, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  // Format: iv:tag:ciphertext (all hex)
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decrypt(data: string): string {
  const key = Buffer.from(env.ENCRYPTION_KEY, "hex");
  const [ivHex, tagHex, encryptedHex] = data.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const encrypted = Buffer.from(encryptedHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return decipher.update(encrypted) + decipher.final("utf8");
}

// --- Public API ---

export async function getGoogleAuthUrl(): Promise<{ url: string; state: string }> {
  const client = getOAuth2Client();
  const state = uuidv4();
  await redis.set(`oauth_state:${state}`, "1", "EX", 300); // 5 min TTL
  const url = client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
    state,
  });
  return { url, state };
}

export async function verifyOAuthState(state: string): Promise<boolean> {
  const key = `oauth_state:${state}`;
  const value = await redis.get(key);
  if (!value) return false;
  await redis.del(key);
  return true;
}

export async function handleGoogleCallback(code: string) {
  const client = getOAuth2Client();

  // Exchange code for tokens
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  // Get user info
  const oauth2 = google.oauth2({ version: "v2", auth: client });
  const { data: userInfo } = await oauth2.userinfo.get();

  if (!userInfo.email) {
    throw new Error("No email returned from Google");
  }

  // Generate unique username from email
  const baseUsername = userInfo.email.split("@")[0].replace(/[^a-zA-Z0-9_-]/g, "");
  let username = baseUsername;
  let existing = await prisma.user.findUnique({ where: { username } });
  let suffix = 1;
  while (existing) {
    username = `${baseUsername}${suffix}`;
    existing = await prisma.user.findUnique({ where: { username } });
    suffix++;
  }

  // Encrypt Google tokens
  const encryptedAccessToken = tokens.access_token ? encrypt(tokens.access_token) : null;
  const encryptedRefreshToken = tokens.refresh_token ? encrypt(tokens.refresh_token) : null;
  const tokenExpiresAt = tokens.expiry_date ? new Date(tokens.expiry_date) : null;

  // Upsert user
  const user = await prisma.user.upsert({
    where: { email: userInfo.email },
    update: {
      name: userInfo.name || userInfo.email,
      avatarUrl: userInfo.picture || null,
      googleAccessToken: encryptedAccessToken,
      ...(encryptedRefreshToken && { googleRefreshToken: encryptedRefreshToken }),
      tokenExpiresAt,
    },
    create: {
      email: userInfo.email,
      name: userInfo.name || userInfo.email,
      username,
      avatarUrl: userInfo.picture || null,
      googleAccessToken: encryptedAccessToken,
      googleRefreshToken: encryptedRefreshToken,
      tokenExpiresAt,
    },
  });

  // Generate JWT access token
  const accessToken = jwt.sign(
    { userId: user.id, email: user.email, name: user.name },
    env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY },
  );

  // Generate opaque refresh token
  const refreshToken = uuidv4();
  const refreshExpiresAt = new Date();
  refreshExpiresAt.setDate(refreshExpiresAt.getDate() + REFRESH_TOKEN_DAYS);

  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      userId: user.id,
      expiresAt: refreshExpiresAt,
    },
  });

  return { accessToken, refreshToken, user };
}

export async function refreshAccessToken(refreshToken: string) {
  const stored = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    include: { user: true },
  });

  if (!stored || stored.expiresAt < new Date()) {
    if (stored) {
      await prisma.refreshToken.delete({ where: { id: stored.id } });
    }
    return null;
  }

  const accessToken = jwt.sign(
    { userId: stored.user.id, email: stored.user.email, name: stored.user.name },
    env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY },
  );

  return { accessToken, user: stored.user };
}

export async function logout(refreshToken: string) {
  try {
    await prisma.refreshToken.delete({ where: { token: refreshToken } });
  } catch {
    // Token may already be deleted — ignore
  }
}

export async function createExchangeCode(accessToken: string, refreshToken: string): Promise<string> {
  const code = uuidv4();
  await redis.set(`exchange:${code}`, JSON.stringify({ accessToken, refreshToken }), "EX", 30);
  return code;
}

export async function exchangeCode(code: string): Promise<{ accessToken: string; refreshToken: string } | null> {
  const key = `exchange:${code}`;
  const data = await redis.get(key);
  if (!data) return null;
  await redis.del(key);
  return JSON.parse(data);
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({ where: { id } });
}

export async function findRefreshToken(token: string) {
  return prisma.refreshToken.findUnique({ where: { token } });
}

export async function updateUsername(userId: string, newUsername: string) {
  if (!/^[a-zA-Z0-9_-]{3,30}$/.test(newUsername)) {
    const err = new Error("Username must be 3–30 characters: letters, numbers, hyphens, underscores");
    (err as any).status = 400;
    throw err;
  }
  const existing = await prisma.user.findUnique({ where: { username: newUsername } });
  if (existing && existing.id !== userId) {
    const err = new Error("Username already taken");
    (err as any).status = 409;
    throw err;
  }
  return prisma.user.update({ where: { id: userId }, data: { username: newUsername } });
}

export function decryptGoogleTokens(user: {
  googleAccessToken: string | null;
  googleRefreshToken: string | null;
}) {
  return {
    accessToken: user.googleAccessToken ? decrypt(user.googleAccessToken) : null,
    refreshToken: user.googleRefreshToken ? decrypt(user.googleRefreshToken) : null,
  };
}
