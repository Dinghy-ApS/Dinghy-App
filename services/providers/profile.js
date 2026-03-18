// services/providers/profile.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { safeArray, toNumberOrNull, normalizeSupabaseError } from "../_shared/utils";

function normalizePaymentStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["succeeded", "paid", "completed", "captured"].includes(s)) return "succeeded";
  if (["pending", "processing", "requires_action", "requires_capture"].includes(s)) return "pending";
  if (["failed", "canceled", "cancelled", "refunded"].includes(s)) return "failed";
  return s || "unknown";
}

function computeAvgRating(p) {
  const direct = toNumberOrNull(p?.rating);
  const directCount = toNumberOrNull(p?.rating_count) ?? toNumberOrNull(p?.review_count) ?? 0;

  if (direct != null) return { avg: direct, count: directCount || 0 };

  const sum = toNumberOrNull(p?.rating_sum) ?? 0;
  const cnt = toNumberOrNull(p?.rating_count) ?? 0;
  return { avg: cnt > 0 ? sum / cnt : 0, count: cnt };
}

function normalizeProviderForUI(baseProfile, providerRow) {
  const merged = {
    ...(baseProfile || {}),
    ...(providerRow || {}),
    user_id: baseProfile?.id || providerRow?.profile_id || null,
    userId: baseProfile?.id || providerRow?.profile_id || null,
  };

  merged.willingToTravelKm =
    toNumberOrNull(providerRow?.willing_to_travel_km) ??
    toNumberOrNull(providerRow?.willingToTravelKm) ??
    null;

  merged.baseAddress = providerRow?.base_address ?? providerRow?.baseAddress ?? null;

  merged.stripeAccountId = providerRow?.stripe_account_id ?? providerRow?.stripeAccountId ?? null;
  merged.chargesEnabled = providerRow?.charges_enabled ?? false;

  merged.companyName = providerRow?.company_name ?? providerRow?.companyName ?? null;
  merged.vatNumber = providerRow?.vat_number ?? providerRow?.vatNumber ?? null;

  merged.services = safeArray(providerRow?.services);
  merged.geo = providerRow?.geo ?? null;
  merged.active = providerRow?.active ?? false;

  const { avg, count } = computeAvgRating(providerRow || {});
  merged.avgRating = avg;
  merged.reviewCount = count;

  // MitID placeholders (så UI ikke crasher)
  merged.mitid_verified = false;
  merged.mitidVerified = false;
  merged.mitid_sub = null;
  merged.mitidSub = null;
  merged.mitid_amr = [];
  merged.mitidAmr = [];
  merged.mitid_updated_at = null;
  merged.mitidUpdatedAt = null;

  // Payment status normalizer (kan være nyttigt i UI)
  merged._normalizePaymentStatus = normalizePaymentStatus;

  return merged;
}

async function getMergedProviderProfile(profileId) {
  if (!profileId) return null;

  const { data: base, error: baseErr } = await supabase
    .from(T.profiles)
    .select("id,email,full_name,phone,role,created_at,updated_at")
    .eq("id", profileId)
    .maybeSingle();

  if (baseErr) throw normalizeSupabaseError(baseErr, "Kunne ikke hente profil");

  // SELECT * for robusthed mod schema-drift
  const { data: ext, error: extErr } = await supabase
    .from(T.providers)
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (extErr) throw normalizeSupabaseError(extErr, "Kunne ikke hente provider-profil");

  return normalizeProviderForUI(base, ext);
}

export async function getProviderProfile(profileId) {
  return await getMergedProviderProfile(profileId);
}

export async function getProvider(profileId) {
  return await getMergedProviderProfile(profileId);
}

export async function saveProviderProfile(profileId, profileData) {
  if (!profileId) return;

  const payload = {
    profile_id: profileId,
    company_name: profileData?.company_name ?? profileData?.companyName ?? undefined,
    vat_number: profileData?.vat_number ?? profileData?.vatNumber ?? undefined,
    active: typeof profileData?.active === "boolean" ? profileData.active : undefined,
    geo: profileData?.geo ?? undefined,
    service_area: profileData?.service_area ?? profileData?.serviceArea ?? undefined,
    willing_to_travel_km:
      profileData?.willing_to_travel_km != null
        ? Math.round(Number(profileData.willing_to_travel_km))
        : profileData?.willingToTravelKm != null
        ? Math.round(Number(profileData.willingToTravelKm))
        : undefined,
    base_address: profileData?.base_address ?? profileData?.baseAddress ?? undefined,
    services: Array.isArray(profileData?.services) ? profileData.services : undefined,
    stripe_account_id: profileData?.stripe_account_id ?? profileData?.stripeAccountId ?? undefined,
  };

  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

  const { error } = await supabase.from(T.providers).upsert(payload, { onConflict: "profile_id" });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme provider-profil");
}

export async function saveProviderServices(profileId, servicesArray) {
  if (!profileId) return;

  const services = Array.isArray(servicesArray) ? servicesArray.map((x) => String(x)) : [];

  const { error } = await supabase
    .from(T.providers)
    .upsert({ profile_id: profileId, services }, { onConflict: "profile_id" });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme services");
}

export async function setProviderStripeAccountId(profileId, stripeAccountId) {
  if (!profileId || !stripeAccountId) return;

  const { error } = await supabase
    .from(T.providers)
    .upsert({ profile_id: profileId, stripe_account_id: String(stripeAccountId) }, { onConflict: "profile_id" });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme Stripe account id");
}

export async function setUserRole(profileId, role) {
  if (!profileId) return;

  const { error } = await supabase
    .from(T.profiles)
    .update({ role: String(role) })
    .eq("id", profileId);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke opdatere rolle");
}
