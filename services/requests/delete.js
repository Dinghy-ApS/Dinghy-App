// services/requests/delete.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { notifyProvidersBidRejected } from "./notifications";

/** Lille helper */
function throwIfError(error, fallbackMsg) {
  if (!error) return;
  const msg = error?.message || fallbackMsg || "Noget gik galt";
  throw new Error(msg);
}

/**
 * ✅ Soft delete af service request:
 * - service_requests.status = "deleted"
 * - payload.status = "deleted" + deletedAt timestamp
 * - alle aktive bids -> rejected (owner har fjernet opgaven)
 */
export async function softDeleteServiceRequest(requestId) {
  if (!requestId) throw new Error("Mangler requestId");

  const now = new Date().toISOString();

  // hent eksisterende payload (så vi kan merge)
  const { data: cur, error: curErr } = await supabase
    .from(T.serviceRequests)
    .select("id,payload,status,accepted_provider_id,provider_id,accepted_at,started_at")
    .eq("id", requestId)
    .maybeSingle();

  throwIfError(curErr, "Kunne ikke hente opgaven");
  if (!cur?.id) throw new Error("Opgaven findes ikke.");

  const requestStatus = String(cur.status || "open").trim().toLowerCase();
  const assignedProviderId = cur.accepted_provider_id ?? cur.provider_id ?? null;
  if (
    requestStatus !== "open" ||
    assignedProviderId ||
    cur.accepted_at ||
    cur.started_at
  ) {
    throw new Error("Opgaven er allerede bekræftet og skal annulleres i stedet for at slettes.");
  }

  const prevPayload = cur?.payload && typeof cur.payload === "object" ? cur.payload : {};
  const nextPayload = { ...prevPayload, status: "deleted", deletedAt: now };

  // 1) soft delete request
  const { error: upErr } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "deleted",
      payload: nextPayload,
      updated_at: now,
    })
    .eq("id", requestId);

  throwIfError(upErr, "Kunne ikke slette opgaven");

  // 2) afvis alle aktive bud (de skal ikke længere være i spil)
  const { data: rejectedRows, error: bidsErr } = await supabase
    .from(T.bids)
    .update({ status: "rejected" })
    .eq("service_request_id", requestId)
    .eq("status", "active")
    .select("id");

  throwIfError(bidsErr, "Kunne ikke afvise buddene");

  if (Array.isArray(rejectedRows) && rejectedRows.length > 0) {
    await notifyProvidersBidRejected({
      bidIds: rejectedRows.map((row) => row.id),
      reason: "job_deleted",
    });
  }

  return true;
}

/**
 * ✅ Owner afviser ét bud: status = "rejected"
 * (buddet forsvinder fra frontend fordi vi kun viser active/accepted)
 */
export async function rejectBid(bidId) {
  if (!bidId) throw new Error("Mangler bidId");

  const { data, error } = await supabase
    .from(T.bids)
    .update({ status: "rejected" })
    .eq("id", bidId)
    .eq("status", "active") // vi afviser kun aktive bud
    .select("id");

  throwIfError(error, "Kunne ikke afvise buddet");

  if (Array.isArray(data) && data.length > 0) {
    await notifyProvidersBidRejected({
      bidIds: data.map((row) => row.id),
      reason: "owner_rejected",
    });
  }

  return true;
}
