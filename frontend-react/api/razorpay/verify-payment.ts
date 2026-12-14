import crypto from "crypto";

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

export default async function handler(req: any, res: any) {
  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { keyId, keySecret } = getRazorpayCredentials();
  if (!keyId || !keySecret) {
    return res.status(500).json({
      error: "Razorpay secret is not configured on the server.",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const razorpayOrderId = String(body.razorpay_order_id || "").trim();
    const razorpayPaymentId = String(body.razorpay_payment_id || "").trim();
    const razorpaySignature = String(body.razorpay_signature || "").trim();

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

    // Confirm payment state directly with Razorpay REST API
    let paymentDetails: any = null;
    try {
      const authHeader = "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
        { headers: { Authorization: authHeader } }
      );
      if (rzpRes.ok) {
        paymentDetails = await rzpRes.json();
        if (
          paymentDetails.order_id &&
          paymentDetails.order_id !== razorpayOrderId
        ) {
          return res.status(400).json({
            verified: false,
            error: "Payment order mismatch.",
          });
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
    } catch (lookupErr) {
      // Signature was already verified cryptographically; proceed without blocking on transient lookup failure
      console.warn("Razorpay payment lookup warning:", lookupErr);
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
    console.error("Razorpay verify-payment error:", error);
    return res.status(500).json({
      verified: false,
      error: "Payment verification failed",
      details: error?.message || String(error),
    });
  }
}
