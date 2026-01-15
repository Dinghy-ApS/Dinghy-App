// services/requests/delete.js
import { supabase } from "../../supabase";
import { T } from "./tables";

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
    .select("id,payload,status")
    .eq("id", requestId)
    .maybeSingle();

  throwIfError(curErr, "Kunne ikke hente opgaven");
  if (!cur?.id) throw new Error("Opgaven findes ikke.");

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
  const { error: bidsErr } = await supabase
    .from(T.bids)
    .update({ status: "rejected" })
    .eq("service_request_id", requestId)
    .eq("status", "active");

  throwIfError(bidsErr, "Kunne ikke afvise buddene");

  return true;
}

/**
 * ✅ Owner afviser ét bud: status = "rejected"
 * (buddet forsvinder fra frontend fordi vi kun viser active/accepted)
 */
export async function rejectBid(bidId) {
  if (!bidId) throw new Error("Mangler bidId");

  const { error } = await supabase
    .from(T.bids)
    .update({ status: "rejected" })
    .eq("id", bidId)
    .eq("status", "active"); // vi afviser kun aktive bud

  throwIfError(error, "Kunne ikke afvise buddet");

  return true;
}
