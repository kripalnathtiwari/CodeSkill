import crypto from "crypto";
import { Request, Response } from "express";
import prisma from "../config/db";
import logger from "../config/logger";
import { AuthenticatedRequest } from "../middlewares/authMiddleware";

const getRazorpayCredentials = () => {
  const keyId = (
    process.env.RAZORPAY_KEY_ID ||
    process.env.VITE_RAZORPAY_KEY_ID ||
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
    process.env.RAZORPAY_API_KEY ||
    ""
  ).trim();
  const keySecret = (
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.RAZORPAY_SECRET ||
    process.env.RAZORPAY_API_SECRET ||
    ""
  ).trim();
  return { keyId, keySecret };
};

export const createRazorpayOrder = async (req: Request, res: Response) => {
  try {
    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keyId || !keySecret) {
      return res.status(500).json({
        error: "Razorpay credentials are not configured on this backend.",
      });
    }

    const amountRupees = Number(req.body?.amount);
    const currency = String(req.body?.currency || "INR").toUpperCase();

    if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
      return res.status(400).json({ error: "Invalid payment amount." });
    }

    const amountPaise = Math.round(amountRupees * 100);
    const receipt = `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`.slice(0, 40);
    const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
        receipt,
        notes: {
          courseId: String(req.body?.courseId || ""),
          courseName: String(req.body?.courseName || ""),
          email: String(req.body?.email || ""),
          fullName: String(req.body?.fullName || ""),
          phone: String(req.body?.phone || ""),
          couponCode: String(req.body?.couponCode || ""),
        },
      }),
    });

    const data: any = await rzpResponse.json();
    if (!rzpResponse.ok) {
      return res.status(rzpResponse.status || 502).json({
        error: data?.error?.description || "Failed to create Razorpay order",
        code: data?.error?.code,
      });
    }

    return res.status(200).json({
      orderId: data.id,
      amount: data.amount,
      currency: data.currency,
      receipt: data.receipt,
      keyId,
    });
  } catch (error: any) {
    logger.error("Backend createRazorpayOrder error", { error: error?.message });
    return res.status(500).json({
      error: "Failed to initialize Razorpay order",
      details: error?.message || String(error),
    });
  }
};

export const verifyRazorpayPayment = async (req: Request, res: Response) => {
  try {
    const { keyId, keySecret } = getRazorpayCredentials();
    if (!keyId || !keySecret) {
      return res.status(500).json({ error: "Razorpay secret is not configured on this backend." });
    }

    const razorpayOrderId = String(req.body?.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(req.body?.razorpay_payment_id || "").trim();
    const razorpaySignature = String(req.body?.razorpay_signature || "").trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return res.status(400).json({ error: "Missing Razorpay payment confirmation fields." });
    }

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    const sigBuf = Buffer.from(razorpaySignature, "utf8");
    const expectedBuf = Buffer.from(expectedSignature, "utf8");
    const signatureValid =
      sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);

    if (!signatureValid) {
      return res.status(400).json({
        verified: false,
        error: "Invalid Razorpay payment signature.",
      });
    }

    let paymentDetails: any = null;
    try {
      const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
        { headers: { Authorization: authHeader } }
      );
      if (rzpRes.ok) {
        paymentDetails = await rzpRes.json();
        if (paymentDetails.order_id && paymentDetails.order_id !== razorpayOrderId) {
          return res.status(400).json({ verified: false, error: "Payment order mismatch." });
        }
        if (
          paymentDetails.status &&
          !["captured", "authorized"].includes(String(paymentDetails.status).toLowerCase())
        ) {
          return res.status(400).json({
            verified: false,
            error: `Razorpay payment not completed (status: ${paymentDetails.status}).`,
          });
        }
      }
    } catch (lookupErr: any) {
      logger.warn("Razorpay payment lookup warning", { error: lookupErr?.message });
    }

    return res.status(200).json({
      verified: true,
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      method: paymentDetails?.method || "razorpay",
      status: paymentDetails?.status || "captured",
      amountPaise: paymentDetails?.amount,
    });
  } catch (error: any) {
    logger.error("Backend verifyRazorpayPayment error", { error: error?.message });
    return res.status(500).json({
      verified: false,
      error: "Payment verification failed",
      details: error?.message || String(error),
    });
  }
};

export const confirmRazorpayEnrollment = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const {
      enrollment,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      amountPaid,
      discountAmount,
      couponCode,
      method,
    } = req.body || {};

    if (!enrollment?.courseId || !razorpayPaymentId) {
      return res.status(400).json({ error: "Missing course enrollment or payment reference." });
    }

    const { keySecret } = getRazorpayCredentials();
    if (keySecret && razorpayOrderId && razorpaySignature) {
      const expectedSignature = crypto
        .createHmac("sha256", keySecret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");
      const sigBuf = Buffer.from(String(razorpaySignature), "utf8");
      const expectedBuf = Buffer.from(expectedSignature, "utf8");
      if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        return res.status(400).json({ error: "Invalid Razorpay signature." });
      }
    }

    const orderNumber = String(razorpayOrderId || `RZP-${Date.now()}`);
    const totalAmount = Math.max(0, Number(amountPaid) || 0);
    const discount = Math.max(0, Number(discountAmount) || 0);

    // Persist Order & Payment cleanly (idempotent by transactionId / orderNumber)
    const existingPayment = await prisma.payment.findUnique({
      where: { transactionId: String(razorpayPaymentId) },
    });

    if (!existingPayment) {
      const order = await prisma.order.upsert({
        where: { orderNumber },
        update: {
          paymentStatus: "PAID",
          status: "COMPLETED",
        },
        create: {
          orderNumber,
          userId,
          totalAmount,
          discountAmount: discount,
          taxAmount: 0,
          currency: "INR",
          paymentStatus: "PAID",
          status: "COMPLETED",
          couponCode: couponCode ? String(couponCode) : null,
        },
      });

      await prisma.payment.create({
        data: {
          orderId: order.id,
          userId,
          transactionId: String(razorpayPaymentId),
          gateway: "RAZORPAY",
          method: method ? String(method) : "razorpay",
          amount: totalAmount,
          currency: "INR",
          plan: String(enrollment.courseName || enrollment.courseId),
          status: "SUCCESS",
          gatewayResponse: JSON.stringify({
            orderId: razorpayOrderId,
            paymentId: razorpayPaymentId,
          }),
          couponCode: couponCode ? String(couponCode) : null,
          paidAt: new Date(),
        },
      });
    }

    // Also update UserProgressSync.enrolledCourses for cross-device course access & review gating
    const syncRecord = await prisma.userProgressSync.findUnique({ where: { userId } });
    const existingCourses: any[] = Array.isArray(syncRecord?.enrolledCourses)
      ? (syncRecord?.enrolledCourses as any[])
      : [];

    const paidEntry = {
      ...enrollment,
      status: "PAID",
      paymentGateway: "RAZORPAY",
      razorpayOrderId: razorpayOrderId || null,
      razorpayPaymentId: String(razorpayPaymentId),
      amountPaid: totalAmount,
      paidAt: new Date().toISOString(),
    };

    const courseKey = String(enrollment.courseId || enrollment.id || enrollment.courseName);
    const courseMap = new Map<string, any>();
    for (const c of existingCourses) {
      const k = String(c?.courseId || c?.id || c?.title || c?.courseName || "");
      if (k) courseMap.set(k, c);
    }
    courseMap.set(courseKey, { ...(courseMap.get(courseKey) || {}), ...paidEntry });

    await prisma.userProgressSync.upsert({
      where: { userId },
      create: {
        userId,
        enrolledCourses: Array.from(courseMap.values()),
      },
      update: {
        enrolledCourses: Array.from(courseMap.values()),
      },
    });

    return res.status(200).json({
      success: true,
      message: "Payment and course enrollment confirmed",
      paymentId: razorpayPaymentId,
      orderId: razorpayOrderId,
    });
  } catch (error: any) {
    logger.error("confirmRazorpayEnrollment error", { error: error?.message });
    return res.status(500).json({
      error: "Failed to record confirmed Razorpay enrollment",
      details: error?.message || String(error),
    });
  }
};
