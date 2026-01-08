// services/providers/bids.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, normalizeSupabaseError } from "../_shared/utils";

export async function addProviderReview({ providerId, ownerId, jobId, rating, comment }) {
  if (!providerId) throw new Error("providerId mangler");
  if (!ownerId) throw new Error("ownerId mangler");
  if (!jobId) throw new Error("jobId mangler");

  const r = Number(rating);
  if (!Number.isFinite(r) || r < 1 || r > 5) throw new Error("rating skal være mellem 1 og 5");

  const { error } = await supabase.from(T.reviews).insert({
    service_request_id: jobId,
    provider_id: providerId,
    owner_id: ownerId,
    rating: r,
    comment: comment ? String(comment).trim() : null,
  });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme anmeldelse");
  return true;
}

export function listenProviderReviews(profileId, onData, onError) {
  if (!profileId) return () => {};

  let active = true;

  const fetchOnce = async () => {
    try {
      const { data, error } = await supabase
        .from(T.reviews)
        .select("id,service_request_id,owner_id,provider_id,rating,comment,created_at")
        .eq("provider_id", profileId)
        .order("created_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      if (active) onData?.(safeArray(data));
    } catch (e) {
      if (active) onError?.(normalizeSupabaseError(e, "Kunne ikke hente anmeldelser"));
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`reviews_provider_${profileId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.reviews, filter: `provider_id=eq.${profileId}` },
      () => fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        onError?.(new Error("Realtime channel fejl (reviews)"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}
