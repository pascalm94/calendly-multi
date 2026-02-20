import { Router } from "express";
import { authMiddleware } from "../../middleware/auth";
import * as calendarController from "./calendar.controller";

const router = Router();

router.use(authMiddleware);

router.get("/", calendarController.getCalendars);
router.get("/google", calendarController.listGoogleCalendars);
router.post("/", calendarController.addCalendar);
router.patch("/:id/toggle", calendarController.toggleCalendar);
router.delete("/:id", calendarController.deleteCalendar);

router.get("/availability", calendarController.getAvailability);
router.put("/availability", calendarController.setAvailability);

export default router;
