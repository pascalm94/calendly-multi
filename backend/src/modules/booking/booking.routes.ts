import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authMiddleware } from "../../middleware/auth";
import * as bookingController from "./booking.controller";

const router = Router();

const bookingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 5,
  message: { message: "Too many booking requests, please try again later" },
});

// Public routes
router.get("/slots/:username", bookingController.getAvailableSlots);
router.get("/availability/:username", bookingController.getAvailabilityDays);
router.get("/month-full/:username", bookingController.getMonthFullDates);
router.post("/", bookingLimiter, bookingController.createBooking);

// Protected routes
router.get("/", authMiddleware, bookingController.getBookings);
router.patch("/:id/cancel", authMiddleware, bookingController.cancelBooking);

export default router;
