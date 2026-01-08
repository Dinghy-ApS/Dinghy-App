// services/requests/updates.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError } from "./helpers";

export async function updateRequestStatus(requestId, status) {
  if (!requestId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: String(status || "open") })
    .eq("id", requestId);

  throwIfError(error, "Kunne ikke opdatere status");
}

export async function updateServiceRequest(id, patch) {
  if (!id) return;

  const payload = { ...(patch || {}) };

  if (payload.deadlineType !== undefined && payload.deadline_type === undefined) {
    payload.deadline_type = payload.deadlineType;
    delete payload.deadlineType;
  }
  if (payload.specificTime !== undefined && payload.specific_time === undefined) {
    payload.specific_time = payload.specificTime;
    delete payload.specificTime;
  }
  if (payload.imageUrl !== undefined && payload.image_url === undefined) {
    payload.image_url = payload.imageUrl;
    delete payload.imageUrl;
  }

  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

  const { error } = await supabase.from(T.serviceRequests).update(payload).eq("id", id);
  throwIfError(error, "Kunne ikke opdatere opgaven");
}

export async function markRequestPaid(jobId, amountMinor) {
  if (!jobId) return;

  const payment = {
    clientMarkedPaid: true,
    amount: typeof amountMinor === "number" ? amountMinor : null,
    currency: "dkk",
    updatedAt: new Date().toISOString(),
    succeededAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "paid",
      paid_at: new Date().toISOString(),
      payment,
    })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke markere som betalt");
}

export async function markJobPaid(jobId, amountMinor) {
  return await markRequestPaid(jobId, amountMinor);
}

export async function markJobReviewed(jobId) {
  if (!jobId) return;

  const { error } = await supabase.from(T.serviceRequests).update({ status: "reviewed" }).eq("id", jobId);
  throwIfError(error, "Kunne ikke markere som anmeldt");
}
