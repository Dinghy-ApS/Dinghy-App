// services/requests/reviewFlags.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, throwIfError } from "./helpers";

async function getReviewFlagsForRequestIds(requestIds) {
  const ids = safeArray(requestIds).filter(Boolean);
  if (ids.length === 0) return new Set();

  const { data, error } = await supabase
    .from(T.reviews)
    .select("service_request_id")
    .in("service_request_id", ids);

  throwIfError(error, "Kunne ikke hente anmeldelser");

  const set = new Set();
  for (const r of safeArray(data)) {
    if (r?.service_request_id) set.add(r.service_request_id);
  }
  return set;
}

export async function attachReviewFlagToRows(rows) {
  const list = safeArray(rows);
  const ids = list.map((r) => r?.id).filter(Boolean);
  const reviewedSet = await getReviewFlagsForRequestIds(ids);

  return list.map((r) => ({
    ...r,
    __hasReview: reviewedSet.has(r?.id),
  }));
}

export async function hasReviewForJob(jobId) {
  if (!jobId) return false;

  const { data, error } = await supabase
    .from(T.reviews)
    .select("id")
    .eq("service_request_id", jobId)
    .limit(1);

  throwIfError(error, "Kunne ikke tjekke anmeldelse");
  return Array.isArray(data) && data.length > 0;
}
