import { Request, Response } from "express";
import { AuthRequest } from "../../middleware/auth";
import { env } from "../../config/env";
import * as authService from "./auth.service";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

export async function googleRedirect(_req: Request, res: Response) {
  const { url } = await authService.getGoogleAuthUrl();
  res.redirect(url);
}

export async function googleCallback(req: Request, res: Response) {
  const code = req.query.code as string | undefined;
  const state = req.query.state as string | undefined;

  if (!code) {
    res.redirect(`${env.FRONTEND_URL}/auth/error?reason=no_code`);
    return;
  }

  if (!state || !(await authService.verifyOAuthState(state))) {
    res.redirect(`${env.FRONTEND_URL}/auth/error?reason=invalid_state`);
    return;
  }

  try {
    const { accessToken, refreshToken } = await authService.handleGoogleCallback(code);

    const exchangeCode = await authService.createExchangeCode(accessToken, refreshToken);
    res.redirect(`${env.FRONTEND_URL}/auth/callback?code=${exchangeCode}`);
  } catch (error) {
    console.error("Google OAuth callback error:", error);
    res.redirect(`${env.FRONTEND_URL}/auth/error?reason=oauth_failed`);
  }
}

export async function refreshToken(req: Request, res: Response) {
  const token = req.cookies?.refresh_token || req.body?.refreshToken;
  if (!token) {
    res.status(400).json({ message: "Refresh token is required" });
    return;
  }

  const result = await authService.refreshAccessToken(token);
  if (!result) {
    res.clearCookie("refresh_token", COOKIE_OPTIONS);
    res.status(401).json({ message: "Invalid or expired refresh token" });
    return;
  }

  res.json({ data: { accessToken: result.accessToken } });
}

export async function getProfile(req: AuthRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Not authenticated" });
    return;
  }

  const user = await authService.findUserById(req.userId);
  if (!user) {
    res.status(404).json({ message: "User not found" });
    return;
  }

  const { googleAccessToken, googleRefreshToken, tokenExpiresAt, ...profile } = user;
  res.json({ data: profile });
}

export async function exchange(req: Request, res: Response) {
  const { code } = req.body;
  if (!code) {
    res.status(400).json({ message: "Exchange code is required" });
    return;
  }

  const tokens = await authService.exchangeCode(code);
  if (!tokens) {
    res.status(401).json({ message: "Invalid or expired exchange code" });
    return;
  }

  res.cookie("refresh_token", tokens.refreshToken, COOKIE_OPTIONS);
  res.json({ data: { accessToken: tokens.accessToken } });
}

export async function logout(req: Request, res: Response) {
  const token = req.cookies?.refresh_token || req.body?.refreshToken;
  if (token) {
    await authService.logout(token);
  }
  res.clearCookie("refresh_token", COOKIE_OPTIONS);
  res.json({ message: "Logged out successfully" });
}

export async function updateProfile(req: AuthRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Not authenticated" });
    return;
  }
  const { username } = req.body;
  if (!username || typeof username !== "string") {
    res.status(400).json({ message: "Username is required" });
    return;
  }
  try {
    const user = await authService.updateUsername(req.userId, username);
    const { googleAccessToken, googleRefreshToken, tokenExpiresAt, ...profile } = user;
    res.json({ data: profile });
  } catch (error) {
    if (error instanceof Error && (error as any).status) {
      res.status((error as any).status).json({ message: error.message });
      return;
    }
    throw error;
  }
}
