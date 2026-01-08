// services/requests/bids.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, throwIfError } from "./helpers";
import { getServiceRequest } from "./crud";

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

  const { error: bidErr } = await supabase.from(T.bids).update({ accepted: true }).eq("id", bidId);
  throwIfError(bidErr, "Kunne ikke acceptere bud");

  return true;
}

export async function startAssignedJob(jobId, providerId) {
  if (!jobId || !providerId) throw new Error("jobId/providerId mangler");

  const job = await getServiceRequest(jobId);
  if (!job) throw new Error("Job ikke fundet");

  const assignedProvider =
    job.accepted_provider_id ?? job.acceptedProviderId ?? job.provider_id ?? null;

  if (assignedProvider !== providerId) throw new Error("Du er ikke tildelt dette job.");

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "in_progress", started_at: job.started_at ?? new Date().toISOString() })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke starte opgaven");
}

export async function completeAssignedJob(jobId, providerId) {
  if (!jobId || !providerId) throw new Error("jobId/providerId mangler");

  const job = await getServiceRequest(jobId);
  if (!job) throw new Error("Job ikke fundet");

  const assignedProvider =
    job.accepted_provider_id ?? job.acceptedProviderId ?? job.provider_id ?? null;

  if (assignedProvider !== providerId) throw new Error("Du er ikke tildelt dette job.");

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status: "completed", completed_at: new Date().toISOString() })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke afslutte opgaven");
}

export async function cancelAssignedJob(jobId, providerId) {
  if (!jobId || !providerId) throw new Error("jobId/providerId mangler");

  const job = await getServiceRequest(jobId);
  if (!job) throw new Error("Job ikke fundet");

  const assignedProvider =
    job.accepted_provider_id ?? job.acceptedProviderId ?? job.provider_id ?? null;

  if (assignedProvider !== providerId) throw new Error("Du er ikke tildelt dette job.");

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "open",
      accepted_bid_id: null,
      accepted_provider_id: null,
      accepted_price: null,
      accepted_at: null,
      provider_id: null,
      started_at: null,
    })
    .eq("id", jobId);

  throwIfError(error, "Kunne ikke annullere opgaven");
}
