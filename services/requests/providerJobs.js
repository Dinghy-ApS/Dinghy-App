// services/requests/providerJobs.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError } from "./helpers";
import { attachReviewFlagToRows } from "./reviewFlags";
import { normalizeRequestRowForUI } from "./normalize";

export async function getAssignedJobsForProvider(providerId, max = 100) {
  if (!providerId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .or(`provider_id.eq.${providerId},accepted_provider_id.eq.${providerId}`)
    .order("updated_at", { ascending: false })
    .limit(max);

  throwIfError(error, "Kunne ikke hente tildelte jobs");

  const withFlags = await attachReviewFlagToRows(data);
  return withFlags.map(normalizeRequestRowForUI);
}

export function listenAssignedJobs(providerId, callback, errorCallback) {
  if (!providerId) return () => {};

  let active = true;

  const fetchLatest = async () => {
    try {
      const list = await getAssignedJobsForProvider(providerId, 200);
      if (active) callback?.(list);
    } catch (e) {
      if (active) errorCallback?.(e);
    }
  };

  fetchLatest();

  const channel = supabase
    .channel(`sr_assigned_${providerId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () => fetchLatest())
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        errorCallback?.(new Error("Realtime channel fejl (assigned jobs)"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}
