import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import Razorpay from "razorpay";
import { z } from "zod";
import { getMobileSessionFromBearer } from "@/lib/mobile-auth";
import { prisma } from "@/lib/prisma";
import { applyEbookPurchase, isEbookPurchaseType } from "@/lib/ebook-purchases";
import { EBOOK_BUNDLE_PAISE, EBOOK_SINGLE_PAISE, isEbookId } from "@/lib/ebook-access";
import { qualifyReferralForProPurchase } from "@/lib/referrals";
import { recordCapturedPayment } from "@/lib/payment-ledger";

const schema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

const expectedAmount: Record<string, number> = {
  PRO: 9900,
  EBOOK_SINGLE: EBOOK_SINGLE_PAISE,
  EBOOK_BUNDLE: EBOOK_BUNDLE_PAISE,
};

export async function POST(request: NextRequest) {
  const session = (await getMobileSessionFromBearer(request.headers.get("authorization")))?.user;
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid payment response" }, { status: 400 });

  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return NextResponse.json({ error: "Payment service unavailable" }, { status: 503 });
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = parsed.data;
  const expectedSignature = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  const actual = Buffer.from(signature, "hex");
  const expected = Buffer.from(expectedSignature, "hex");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return NextResponse.json({ error: "Payment signature failed" }, { status: 400 });
  }

  try {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const [order, payment] = await Promise.all([razorpay.orders.fetch(orderId), razorpay.payments.fetch(paymentId)]);
    const purchaseType = String(order.notes?.purchaseType || "");
    const ebookId = String(order.notes?.ebookId || "");
    const amount = expectedAmount[purchaseType];
    if (!amount || order.notes?.userId !== session.id || Number(order.amount) !== amount ||
        Number(order.notes?.expectedAmount) !== amount || payment.order_id !== orderId ||
        Number(payment.amount) !== amount || payment.currency !== "INR" ||
        (purchaseType === "EBOOK_SINGLE" && !isEbookId(ebookId))) {
      return NextResponse.json({ error: "Order validation failed" }, { status: 400 });
    }
    if (payment.status !== "captured") {
      return NextResponse.json({ success: false, pending: true }, { status: 202 });
    }

    await recordCapturedPayment(session.id, {
      id: payment.id,
      amount: Number(payment.amount),
      currency: payment.currency,
      created_at: payment.created_at ? Number(payment.created_at) : undefined,
    }, purchaseType);
    if (isEbookPurchaseType(purchaseType)) {
      await applyEbookPurchase(session.id, purchaseType, ebookId);
    } else {
      await prisma.user.update({
        where: { id: session.id },
        data: { isPaid: true, planType: "PRO", subscriptionStatus: "ACTIVE", subscriptionExpiry: new Date("2027-03-31T23:59:59+05:30") },
      });
      await qualifyReferralForProPurchase(session.id);
    }
    return NextResponse.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[mobile-payment-verify]", error);
    return NextResponse.json({ error: "Could not verify this payment yet. Check your account shortly." }, { status: 503 });
  }
}
