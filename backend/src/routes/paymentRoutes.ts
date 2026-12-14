import express from "express";
import {
  createRazorpayOrder,
  verifyRazorpayPayment,
  confirmRazorpayEnrollment,
} from "../controllers/paymentController";
import { authenticateJWT } from "../middlewares/authMiddleware";

const router = express.Router();

router.post("/razorpay/create-order", createRazorpayOrder);
router.post("/razorpay/verify", verifyRazorpayPayment);
router.post("/razorpay/confirm-enrollment", authenticateJWT, confirmRazorpayEnrollment);

export default router;
