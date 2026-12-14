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
      error: "Razorpay credentials are missing on the server.",
      details:
        "Ensure both RAZORPAY_KEY_ID (or VITE_RAZORPAY_KEY_ID) and RAZORPAY_KEY_SECRET are configured in Vercel Environment Variables.",
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const amountRupees = Number(body.amount);
    const currency = String(body.currency || "INR").toUpperCase();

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
          courseId: String(body.courseId || ""),
          courseName: String(body.courseName || ""),
          email: String(body.email || ""),
          fullName: String(body.fullName || ""),
          phone: String(body.phone || ""),
          couponCode: String(body.couponCode || ""),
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
    console.error("Razorpay create-order error:", error);
    return res.status(500).json({
      error: "Failed to initialize Razorpay payment",
      details: error?.message || String(error),
    });
  }
}
