import { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import {
  CreditCard,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Building,
  Smartphone,
  Loader2,
  Tag,
  AlertCircle,
  ExternalLink,
  Wallet,
} from "lucide-react";
import { getCourseById } from "../data/coursesData";
import { motion } from "framer-motion";
import {
  saveCourseEnrollmentToDB,
  invalidateUserProgressQueries,
} from "../utils/userProgressSync";
import { getApiUrl } from "../utils/apiConfig";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

const RAZORPAY_SCRIPT_URL = "https://checkout.razorpay.com/v1/checkout.js";

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window !== "undefined" && typeof window.Razorpay === "function") {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(typeof window.Razorpay === "function"), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      setTimeout(() => resolve(typeof window.Razorpay === "function"), 3000);
      return;
    }

    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(typeof window.Razorpay === "function");
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

async function createRazorpayOrderOnServer(payload: {
  amount: number;
  currency: string;
  courseId: string;
  courseName: string;
  email: string;
  fullName: string;
  phone: string;
  couponCode: string;
}) {
  try {
    const vercelRes = await axios.post("/api/razorpay/create-order", payload, { timeout: 20000 });
    if (typeof vercelRes.data === "object" && vercelRes.data?.orderId) {
      return vercelRes.data;
    }
  } catch (err: any) {
    // Only fall through to Express backend when Vercel route isn't mounted (e.g. local Vite dev)
    const status = err?.response?.status;
    if (status && status !== 404 && status !== 405) {
      throw err;
    }
  }

  const backendRes = await axios.post(
    getApiUrl("/api/v1/payments/razorpay/create-order"),
    payload,
    { timeout: 20000 }
  );
  return backendRes.data;
}

async function verifyRazorpayPaymentOnServer(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}) {
  try {
    const vercelRes = await axios.post("/api/razorpay/verify-payment", payload, { timeout: 20000 });
    if (typeof vercelRes.data === "object" && typeof vercelRes.data?.verified === "boolean") {
      return vercelRes.data;
    }
  } catch (err: any) {
    const status = err?.response?.status;
    if (status && status !== 404 && status !== 405) {
      throw err;
    }
  }

  const backendRes = await axios.post(
    getApiUrl("/api/v1/payments/razorpay/verify"),
    payload,
    { timeout: 20000 }
  );
  return backendRes.data;
}

export default function Payment() {
  const location = useLocation();
  const navigate = useNavigate();

  const { newEnrollment } = (location.state as any) || {};
  const course = getCourseById(newEnrollment?.courseId || "");

  // Parse base price
  const basePriceStr = course?.price || "₹0";
  const basePriceNum = parseInt(basePriceStr.replace(/[^0-9]/g, ""), 10) || 0;

  const [isProcessing, setIsProcessing] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedPayment, setConfirmedPayment] = useState<{
    paymentId: string;
    orderId?: string;
    method?: string;
  } | null>(null);

  // Promo Code
  const [promoCode, setPromoCode] = useState("");
  const [discount, setDiscount] = useState(0);
  const [promoMessage, setPromoMessage] = useState("");

  useEffect(() => {
    if (!newEnrollment || !course) {
      navigate("/courses-training");
    }
  }, [newEnrollment, course, navigate]);

  const applyPromoCode = () => {
    const code = promoCode.trim().toUpperCase();
    if (code === "CODESKILL50") {
      setDiscount(500);
      setPromoMessage("₹500 discount applied successfully!");
    } else if (code === "WELCOME") {
      setDiscount(200);
      setPromoMessage("₹200 discount applied!");
    } else {
      setDiscount(0);
      setPromoMessage("Invalid or expired promo code.");
    }
  };

  const finalAmount = Math.max(0, basePriceNum - discount);

  const finalizeEnrollment = async (paymentDetails: {
    paymentId: string;
    orderId?: string;
    signature?: string;
    method?: string;
  }) => {
    const paidRecord = {
      ...newEnrollment,
      status: "PAID",
      paymentGateway: "RAZORPAY",
      razorpayOrderId: paymentDetails.orderId || null,
      razorpayPaymentId: paymentDetails.paymentId,
      amountPaid: finalAmount,
      couponCode: discount > 0 ? promoCode.trim().toUpperCase() : null,
      paidAt: new Date().toISOString(),
    };

    const existingStr = localStorage.getItem("enrolledCourses");
    let enrollments: any[] = [];
    if (existingStr) {
      try {
        enrollments = JSON.parse(existingStr);
      } catch {}
    }

    const existingIndex = enrollments.findIndex(
      (e: any) =>
        String(e.courseId) === String(newEnrollment.courseId) &&
        e.email?.toLowerCase().trim() === newEnrollment.email?.toLowerCase().trim()
    );
    if (existingIndex > -1) {
      enrollments[existingIndex] = { ...enrollments[existingIndex], ...paidRecord };
    } else {
      enrollments.push(paidRecord);
    }
    localStorage.setItem("enrolledCourses", JSON.stringify(enrollments));

    const token = localStorage.getItem("accessToken");
    if (token) {
      try {
        await axios.post(
          getApiUrl("/api/v1/payments/razorpay/confirm-enrollment"),
          {
            enrollment: paidRecord,
            razorpayOrderId: paymentDetails.orderId,
            razorpayPaymentId: paymentDetails.paymentId,
            razorpaySignature: paymentDetails.signature,
            amountPaid: finalAmount,
            discountAmount: discount,
            couponCode: discount > 0 ? promoCode.trim().toUpperCase() : null,
            method: paymentDetails.method || "razorpay",
          },
          { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 }
        );
      } catch (err) {
        console.warn("Could not record payment order on backend:", err);
      }
    }

    if (newEnrollment?.email) {
      await saveCourseEnrollmentToDB(newEnrollment.email, paidRecord).catch(() => {});
    }
    invalidateUserProgressQueries();

    setConfirmedPayment({
      paymentId: paymentDetails.paymentId,
      orderId: paymentDetails.orderId,
      method: paymentDetails.method,
    });
    setIsSuccess(true);

    setTimeout(() => {
      navigate("/dashboard");
    }, 3000);
  };

  const handleRazorpayCheckout = async () => {
    if (!newEnrollment || !course || isProcessing || isVerifying) return;
    setErrorMessage(null);

    if (finalAmount <= 0) {
      setIsProcessing(true);
      try {
        await finalizeEnrollment({
          paymentId: `FREE-${Date.now()}`,
          method: "promo",
        });
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    setIsProcessing(true);
    try {
      const sdkLoaded = await loadRazorpayScript();
      if (!sdkLoaded || typeof window.Razorpay !== "function") {
        throw new Error(
          "Could not load Razorpay Checkout SDK. Please check your internet connection and disable ad-blockers if any."
        );
      }

      const orderData = await createRazorpayOrderOnServer({
        amount: finalAmount,
        currency: "INR",
        courseId: String(course.id || newEnrollment.courseId),
        courseName: course.title || newEnrollment.courseName || "Course Enrollment",
        email: newEnrollment.email || "",
        fullName: newEnrollment.fullName || "",
        phone: newEnrollment.phone || "",
        couponCode: discount > 0 ? promoCode.trim().toUpperCase() : "",
      });

      const resolvedKeyId =
        orderData?.keyId || (import.meta.env.VITE_RAZORPAY_KEY_ID as string | undefined) || "";
      if (!resolvedKeyId || !orderData?.orderId) {
        throw new Error("Razorpay order creation did not return a valid order ID and Key ID.");
      }

      const options = {
        key: resolvedKeyId,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "CodeSkill",
        description: course.title || "Course Enrollment",
        order_id: orderData.orderId,
        prefill: {
          name: newEnrollment.fullName || "",
          email: newEnrollment.email || "",
          contact: newEnrollment.phone || "",
        },
        notes: {
          courseId: String(course.id || newEnrollment.courseId),
          courseName: course.title || "",
        },
        theme: {
          color: "#10B981",
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
          },
        },
        handler: async (rzpResponse: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          setIsProcessing(false);
          setIsVerifying(true);
          setErrorMessage(null);

          try {
            const verification = await verifyRazorpayPaymentOnServer(rzpResponse);
            if (!verification?.verified) {
              throw new Error(
                verification?.error || "Razorpay could not verify this payment signature."
              );
            }

            await finalizeEnrollment({
              paymentId: verification.paymentId || rzpResponse.razorpay_payment_id,
              orderId: verification.orderId || rzpResponse.razorpay_order_id,
              signature: rzpResponse.razorpay_signature,
              method: verification.method || "razorpay",
            });
          } catch (verifyErr: any) {
            const msg =
              verifyErr?.response?.data?.error ||
              verifyErr?.message ||
              "Payment verification failed. If money was deducted, contact support with your Payment ID.";
            setErrorMessage(`${msg} (Payment ID: ${rzpResponse.razorpay_payment_id})`);
          } finally {
            setIsVerifying(false);
          }
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", (failedEvent: any) => {
        const desc =
          failedEvent?.error?.description ||
          failedEvent?.error?.reason ||
          "Payment was declined by Razorpay. Please try again.";
        setErrorMessage(desc);
        setIsProcessing(false);
      });
      rzp.open();
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.details ||
        err?.message ||
        "Unable to initiate Razorpay payment. Please try again.";
      setErrorMessage(msg);
      setIsProcessing(false);
    }
  };

  if (!newEnrollment || !course) return null;

  // ---------------- SUCCESS SCREEN ----------------
  if (isSuccess && confirmedPayment) {
    return (
      <div className="flex-1 bg-background w-full min-h-screen py-20 px-6 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="max-w-md w-full bg-surface rounded-3xl p-10 border border-primary/30 shadow-[0_0_40px_rgba(16,185,129,0.2)] text-center"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", delay: 0.2 }}
            className="w-24 h-24 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-6"
          >
            <CheckCircle2 className="h-12 w-12 text-primary" />
          </motion.div>
          <h2 className="text-3xl font-bold text-text-primary dark:text-text-inverse mb-2">
            Payment Confirmed!
          </h2>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-4">
            Verified via Razorpay
          </p>
          <div className="bg-background/70 border border-border rounded-xl p-4 text-left text-xs space-y-1.5 mb-6">
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Payment ID:</span>
              <span className="font-mono font-semibold text-text-primary dark:text-text-inverse truncate">
                {confirmedPayment.paymentId}
              </span>
            </div>
            {confirmedPayment.orderId && (
              <div className="flex justify-between gap-2">
                <span className="text-text-muted">Order ID:</span>
                <span className="font-mono font-semibold text-text-primary dark:text-text-inverse truncate">
                  {confirmedPayment.orderId}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-text-muted">Amount Paid:</span>
              <span className="font-bold text-primary">₹{finalAmount.toLocaleString("en-IN")}</span>
            </div>
          </div>
          <p className="text-text-muted text-sm mb-6">
            You are now enrolled in <span className="font-semibold text-text-primary">{course.title}</span>. Redirecting to your dashboard...
          </p>
          <button
            onClick={() => navigate("/dashboard")}
            className="w-full py-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm transition-colors"
          >
            Go to Dashboard Now
          </button>
        </motion.div>
      </div>
    );
  }

  // ---------------- MAIN CHECKOUT SCREEN ----------------
  return (
    <div className="flex-1 bg-background w-full min-h-screen py-16 px-6">
      <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-8">

        {/* Left: Razorpay Gateway Launch */}
        <div className="w-full lg:w-[65%] space-y-6">
          <div>
            <h1 className="text-3xl font-bold text-text-primary dark:text-text-inverse mb-2">
              Checkout
            </h1>
            <p className="text-text-muted flex items-center">
              <Lock className="w-4 h-4 mr-2" />
              Powered by Razorpay • 256-bit SSL encrypted checkout
            </p>
          </div>

          <div className="bg-surface rounded-2xl border border-border/50 overflow-hidden shadow-xl">
            <div className="p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/60">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold mb-2">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Official Razorpay Payment Gateway
                  </span>
                  <h2 className="text-xl font-bold text-text-primary dark:text-text-inverse">
                    Complete your enrollment securely
                  </h2>
                  <p className="text-sm text-text-muted mt-1">
                    Click below to open Razorpay Checkout and pay via UPI, Credit/Debit Card, NetBanking, or Wallets.
                  </p>
                </div>
              </div>

              {/* Candidate Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-background/60 border border-border rounded-xl p-4 text-sm">
                <div>
                  <span className="text-xs text-text-muted block">Student Name</span>
                  <span className="font-semibold text-text-primary dark:text-text-inverse">
                    {newEnrollment.fullName}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-text-muted block">Email Address</span>
                  <span className="font-semibold text-text-primary dark:text-text-inverse break-all">
                    {newEnrollment.email}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-text-muted block">Phone Number</span>
                  <span className="font-semibold text-text-primary dark:text-text-inverse">
                    {newEnrollment.phone}
                  </span>
                </div>
              </div>

              {/* Supported Razorpay Methods Preview */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-border rounded-xl p-3.5 bg-background/50 flex flex-col items-center text-center gap-1.5">
                  <Smartphone className="w-5 h-5 text-primary" />
                  <span className="text-xs font-semibold text-text-secondary">UPI / QR</span>
                </div>
                <div className="border border-border rounded-xl p-3.5 bg-background/50 flex flex-col items-center text-center gap-1.5">
                  <CreditCard className="w-5 h-5 text-primary" />
                  <span className="text-xs font-semibold text-text-secondary">Cards</span>
                </div>
                <div className="border border-border rounded-xl p-3.5 bg-background/50 flex flex-col items-center text-center gap-1.5">
                  <Building className="w-5 h-5 text-primary" />
                  <span className="text-xs font-semibold text-text-secondary">NetBanking</span>
                </div>
                <div className="border border-border rounded-xl p-3.5 bg-background/50 flex flex-col items-center text-center gap-1.5">
                  <Wallet className="w-5 h-5 text-primary" />
                  <span className="text-xs font-semibold text-text-secondary">Wallets</span>
                </div>
              </div>

              {errorMessage && (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleRazorpayCheckout}
                disabled={isProcessing || isVerifying}
                className="w-full py-4 bg-primary hover:bg-primary-hover disabled:bg-primary/50 text-white font-bold rounded-xl transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] hover:shadow-[0_0_30px_rgba(16,185,129,0.5)] flex items-center justify-center space-x-2 disabled:cursor-not-allowed cursor-pointer"
              >
                {isVerifying ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Confirming Payment with Razorpay...</span>
                  </>
                ) : isProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Opening Razorpay Checkout...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-5 w-5" />
                    <span>Pay ₹{finalAmount.toLocaleString("en-IN")} with Razorpay</span>
                    <ExternalLink className="h-4 w-4 opacity-80" />
                  </>
                )}
              </button>
            </div>

            <div className="bg-slate-800/30 p-4 border-t border-border/50 flex flex-wrap justify-center gap-6 grayscale opacity-60 text-sm">
              <span className="text-text-primary dark:text-text-inverse font-bold tracking-wider italic">RAZORPAY</span>
              <span className="text-text-primary dark:text-text-inverse font-bold tracking-wider italic">VISA</span>
              <span className="text-text-primary dark:text-text-inverse font-bold tracking-wider">MasterCard</span>
              <span className="text-text-primary dark:text-text-inverse font-bold tracking-wider">RuPay</span>
              <span className="text-text-primary dark:text-text-inverse font-bold tracking-wider italic">UPI</span>
            </div>
          </div>
        </div>

        {/* Right: Order Summary */}
        <div className="w-full lg:w-[35%]">
          <div className="bg-background rounded-2xl border border-border/50 p-6 shadow-xl sticky top-24">
            <h2 className="text-xl font-bold text-text-primary dark:text-text-inverse mb-6 border-b border-border/50 pb-4">
              Order Summary
            </h2>

            <div className="flex gap-4 mb-6">
              <div className="w-20 h-20 bg-surface rounded-xl border border-border overflow-hidden shrink-0">
                <img src={course?.image} alt={course?.title} loading="lazy" className="w-full h-full object-cover opacity-80" />
              </div>
              <div>
                <h3 className="text-text-primary dark:text-text-inverse font-bold leading-tight mb-1">{course?.title}</h3>
                <p className="text-primary text-sm font-semibold">
                  {course?.category === "summer" ? "Summer Bootcamp" : "Self-Paced Course"}
                </p>
              </div>
            </div>

            {/* Promo Code Input */}
            <div className="mb-6 pb-6 border-b border-border/50">
              <label className="block text-sm font-medium text-text-secondary mb-2 flex items-center">
                <Tag className="w-4 h-4 mr-2 text-primary" /> Have a Promo Code?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="e.g. CODESKILL50"
                  className="flex-1 bg-surface border border-border rounded-lg px-4 py-2.5 text-text-primary dark:text-text-inverse focus:outline-none focus:border-primary uppercase transition-colors"
                />
                <button
                  type="button"
                  onClick={applyPromoCode}
                  className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2.5 rounded-lg font-semibold transition-colors"
                >
                  Apply
                </button>
              </div>
              {promoMessage && (
                <p className={`text-xs mt-2 ${discount > 0 ? "text-primary" : "text-red-400"}`}>
                  {promoMessage}
                </p>
              )}
            </div>

            <div className="space-y-4 text-sm mb-6 border-b border-border/50 pb-6">
              <div className="flex justify-between text-text-secondary">
                <span>Course Price</span>
                <span>₹{basePriceNum.toLocaleString("en-IN")}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-primary">
                  <span>Discount Applied</span>
                  <span>-₹{discount.toLocaleString("en-IN")}</span>
                </div>
              )}
              <div className="flex justify-between text-text-secondary">
                <span>GST (18%)</span>
                <span className="text-primary">Included</span>
              </div>
            </div>

            <div className="flex justify-between items-center mb-8">
              <span className="text-lg text-text-secondary font-medium">Total Amount</span>
              <span className="text-3xl font-extrabold text-primary">₹{finalAmount.toLocaleString("en-IN")}</span>
            </div>

            <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex items-start space-x-3">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div>
                <h4 className="text-primary font-bold text-sm mb-1">Safe &amp; Secure</h4>
                <p className="text-text-muted text-xs leading-relaxed">
                  All payments are processed and verified directly by Razorpay.
                </p>
              </div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
