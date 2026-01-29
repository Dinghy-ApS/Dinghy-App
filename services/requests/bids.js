// services/requests/bids.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, throwIfError } from "./helpers";

/** -------------------- BIDS -------------------- */

export async function addBid(jobId, providerId, price, message) {
  if (!jobId) throw new Error("jobId mangler");
  if (!providerId) throw new Error("providerId mangler");

  const { data, error } = await supabase
    .from(T.bids)
    .insert({
      service_request_id: jobId,
      provider_id: providerId,
      price: Number(price),
      message: message || "",
      accepted: false,
      status: "active",
    })
    .select("*")
    .single();

  throwIfError(error, "Kunne ikke oprette bud");
  return data;
}

export async function getBids(jobId) {
  if (!jobId) return [];

  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("service_request_id", jobId)
    .order("created_at", { ascending: false });

  throwIfError(error, "Kunne ikke hente bud");
  return safeArray(data).map((b) => ({ ...b, accepted: !!b.accepted }));
}

async function getBid(jobId, bidId) {
  if (!jobId || !bidId) return null;

  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .maybeSingle();

  throwIfError(error, "Kunne ikke hente bud");
  return data ?? null;
}

export async function acceptBid(jobId, bidId) {
  if (!jobId || !bidId) throw new Error("jobId/bidId mangler.");

  const bid = await getBid(jobId, bidId);
  if (!bid) throw new Error("Bud findes ikke.");

  const providerId = bid.provider_id || null;
  const price = Number.isFinite(Number(bid.price)) ? Number(bid.price) : 0;

  const { error: reqErr } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "assigned",
      accepted_bid_id: bidId,
      accepted_provider_id: providerId,
      accepted_price: price,
      accepted_at: new Date().toISOString(),
      provider_id: providerId,
    })
    .eq("id", jobId);

  throwIfError(reqErr, "Kunne ikke tildele opgaven");

  // behold din eksisterende logik (trigger kan evt. sætte status)
  const { error: bidErr } = await supabase
    .from(T.bids)
    .update({ accepted: true })
    .eq("id", bidId);

  throwIfError(bidErr, "Kunne ikke acceptere bud");

  return true;
}

/** -------------------- JOB ACTIONS --------------------
 *  ✅ Ingen lokale start/complete/cancel her (så ingen shadowing).
 *  ✅ Re-export fra jobs.js, så eksisterende imports fortsat virker.
 */
export { startAssignedJob, completeAssignedJob, cancelAssignedJob } from "./jobs";
