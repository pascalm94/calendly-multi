import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import authRoutes from "./modules/auth/auth.routes";
import calendarRoutes from "./modules/calendar/calendar.routes";
import bookingRoutes from "./modules/booking/booking.routes";

const app = express();

const port = parseInt(process.env.BACKEND_PORT || "3001", 10);
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

app.use(helmet());
app.use(cors({ origin: frontendUrl, credentials: true }));
app.use(express.json());
app.use(cookieParser());

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

app.use("/api/auth", authRoutes);
app.use("/api/calendars", calendarRoutes);
app.use("/api/bookings", bookingRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Global error handler — must be after all routes
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  console.error("[Error]", err.message);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: {
      code: err.code || "INTERNAL_ERROR",
      message: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
      timestamp: new Date().toISOString(),
    },
  });
});

app.listen(port, () => {
  console.log(`Backend running on http://localhost:${port}`);
});
