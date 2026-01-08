// services/providers/publicSummary.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { toNumberOrNull, normalizeSupabaseError } from "../_shared/utils";

function computeAvgRating(p) {
  const direct = toNumberOrNull(p?.rating);
  const directCount = toNumberOrNull(p?.rating_count) ?? toNumberOrNull(p?.review_count) ?? 0;

  if (direct != null) return { avg: direct, count: directCount || 0 };

  const sum = toNumberOrNull(p?.rating_sum) ?? 0;
  const cnt = toNumberOrNull(p?.rating_count) ?? 0;
  return { avg: cnt > 0 ? sum / cnt : 0, count: cnt };
}

/**
 * Bruges typisk til at enrich bids-lister.
 * Returnerer et “public” resume uden at kræve hele providerProfile.
 */
export async function getProviderPublicSummary(profileId) {
  if (!profileId) return null;

  const { data: prof, error: pErr } = await supabase
    .from(T.profiles)
    .select("id,email,full_name")
    .eq("id", profileId)
    .maybeSingle();

  if (pErr) throw normalizeSupabaseError(pErr, "Kunne ikke hente profil");

  const { data: prov, error: prErr } = await supabase
    .from(T.providers)
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (prErr) throw normalizeSupabaseError(prErr, "Kunne ikke hente provider");

  const { avg, count } = computeAvgRating(prov || {});

  return {
    id: profileId,
    email: prof?.email ?? null,
    displayName: prof?.full_name ?? null,
    companyName: prov?.company_name ?? null,
    avgRating: avg,
    reviewCount: count,
    services: prov?.services ?? [],
    geo: prov?.geo ?? null,
    active: prov?.active ?? false,
  };
}
