// services/providers/payouts.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, normalizeSupabaseError } from "../_shared/utils";

function normalizePaymentStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["succeeded", "paid", "completed", "captured"].includes(s)) return "succeeded";
  if (["pending", "processing", "requires_action", "requires_capture"].includes(s)) return "pending";
  if (["failed", "canceled", "cancelled", "refunded"].includes(s)) return "failed";
  return s || "unknown";
}

export async function getProviderPayouts(profileId, { limit = 200 } = {}) {
  if (!profileId) return [];

  const { data, error } = await supabase
    .from(T.payments)
    .select("id,service_request_id,amount,fee_amount,net_amount,currency,status,created_at,updated_at,provider,external_id,payee_id")
    .eq("payee_id", profileId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente udbetalinger");

  return safeArray(data).map((p) => {
    const amount = Number(p?.amount);
    const fee = Number(p?.fee_amount);
    const net = Number(p?.net_amount);

    const amountDKK = Number.isFinite(amount) ? amount / 100 : 0;
    const feeDKK = Number.isFinite(fee) ? fee / 100 : 0;
    const netAmountDKK = Number.isFinite(net) ? net / 100 : Math.max(0, amountDKK - feeDKK);

    return {
      ...p,
      amountDKK,
      feeDKK,
      netAmountDKK,
      paymentStatus: normalizePaymentStatus(p?.status),
    };
  });
}
