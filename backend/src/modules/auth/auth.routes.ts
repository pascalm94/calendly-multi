import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authMiddleware } from "../../middleware/auth";
import * as authController from "./auth.controller";

const router = Router();

const refreshLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10,
  message: { message: "Too many refresh requests, please try again later" },
});

router.get("/google", authController.googleRedirect);
router.get("/google/callback", authController.googleCallback);
router.post("/exchange", authController.exchange);
router.post("/refresh", refreshLimiter, authController.refreshToken);
router.post("/logout", authController.logout);
router.get("/me", authMiddleware, authController.getProfile);
router.patch("/me", authMiddleware, authController.updateProfile);

export default router;
