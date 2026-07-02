import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase/admin";
import { md5, activateSubscription, PLANS, type PlanId } from "@/lib/payments";

export const dynamic = "force-dynamic";

// Click SHOP API error codes
const ERR = {
  OK:                  0,
  SIGN_FAILED:        -1,
  BAD_AMOUNT:         -2,
  ACTION_NOT_FOUND:   -3,
  ALREADY_PAID:       -4,
  USER_NOT_FOUND:     -5,
  ORDER_NOT_FOUND:    -6,
  UPDATE_FAILED:      -7,
} as const;

function ok(clickTransId: string, merchantTransId: string, extra?: object) {
  return NextResponse.json({
    click_trans_id: clickTransId,
    merchant_trans_id: merchantTransId,
    error: ERR.OK,
    error_note: "Success",
    ...extra,
  });
}

function err(clickTransId: string, merchantTransId: string, code: number, note: string) {
  return NextResponse.json({
    click_trans_id: clickTransId,
    merchant_trans_id: merchantTransId,
    error: code,
    error_note: note,
  });
}

// Click POSTs application/x-www-form-urlencoded to this endpoint twice:
//   action=0  Prepare  — verify the order exists and amount is correct
//   action=1  Complete — payment confirmed, activate the subscription
//
// Signature (prepare):  MD5(click_trans_id + service_id + SECRET + merchant_trans_id + amount + action + sign_time)
// Signature (complete): MD5(click_trans_id + service_id + SECRET + merchant_trans_id + merchant_prepare_id + amount + action + sign_time)
export async function POST(req: Request) {
  const form = await req.formData();

  const clickTransId      = String(form.get("click_trans_id")      ?? "");
  const serviceId         = String(form.get("service_id")          ?? "");
  const merchantTransId   = String(form.get("merchant_trans_id")   ?? ""); // our order ID
  const merchantPrepareId = String(form.get("merchant_prepare_id") ?? "");
  const amount            = String(form.get("amount")              ?? "");
  const action            = String(form.get("action")              ?? "");
  const signTime          = String(form.get("sign_time")           ?? "");
  const signString        = String(form.get("sign_string")         ?? "");
  const clickError        = Number(form.get("error")               ?? 0);

  const secret = process.env.CLICK_SECRET_KEY ?? "";

  // ── Verify HMAC signature ─────────────────────────────────────────────────
  const expectedSign =
    action === "0"
      ? md5(clickTransId, serviceId, secret, merchantTransId, amount, action, signTime)
      : md5(clickTransId, serviceId, secret, merchantTransId, merchantPrepareId, amount, action, signTime);

  if (signString !== expectedSign) {
    return err(clickTransId, merchantTransId, ERR.SIGN_FAILED, "SIGN CHECK FAILED");
  }

  // ── Load order ────────────────────────────────────────────────────────────
  const orderRef  = adminDb.collection("payment_orders").doc(merchantTransId);
  const orderSnap = await orderRef.get();

  if (!orderSnap.exists) {
    return err(clickTransId, merchantTransId, ERR.ORDER_NOT_FOUND, "Order not found");
  }

  const order = orderSnap.data()!;

  // ── Validate amount ───────────────────────────────────────────────────────
  if (Math.round(parseFloat(amount)) !== order.amount) {
    return err(clickTransId, merchantTransId, ERR.BAD_AMOUNT, "Incorrect amount");
  }

  // ── PREPARE (action=0) ────────────────────────────────────────────────────
  if (action === "0") {
    if (order.status === "completed") {
      return err(clickTransId, merchantTransId, ERR.ALREADY_PAID, "Already paid");
    }

    // Mark as prepared and store Click's transaction ID
    const prepareId = Date.now();
    await orderRef.update({
      status: "prepared",
      clickTransId,
      merchantPrepareId: prepareId,
      preparedAt: new Date().toISOString(),
    });

    return ok(clickTransId, merchantTransId, { merchant_prepare_id: prepareId });
  }

  // ── COMPLETE (action=1) ───────────────────────────────────────────────────
  if (action === "1") {
    if (order.status === "completed") {
      return err(clickTransId, merchantTransId, ERR.ALREADY_PAID, "Already paid");
    }

    // Click sends error != 0 when the user cancelled or payment failed
    if (clickError < 0) {
      await orderRef.update({ status: "cancelled", cancelledAt: new Date().toISOString() });
      return err(clickTransId, merchantTransId, clickError, "Payment cancelled");
    }

    // Verify prepare ID matches
    if (String(order.merchantPrepareId) !== merchantPrepareId) {
      return err(clickTransId, merchantTransId, ERR.ORDER_NOT_FOUND, "Prepare ID mismatch");
    }

    try {
      const expiresAt = await activateSubscription(order.uid, order.plan as PlanId);
      const confirmId = Date.now();

      await orderRef.update({
        status: "completed",
        merchantConfirmId: confirmId,
        completedAt: new Date().toISOString(),
        proExpiresAt: expiresAt,
      });

      return ok(clickTransId, merchantTransId, { merchant_confirm_id: confirmId });
    } catch {
      return err(clickTransId, merchantTransId, ERR.UPDATE_FAILED, "Failed to activate subscription");
    }
  }

  return err(clickTransId, merchantTransId, ERR.ACTION_NOT_FOUND, "Unknown action");
}
