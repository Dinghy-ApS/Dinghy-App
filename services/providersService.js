// /services/providersService.js
import { supabase } from "../supabase";

/**
 * Jeres tabeller (schema)
 */
const T = {
  profiles: "profiles",
  providers: "providers",
  appMeta: "app_meta",
  serviceRequests: "service_requests",
  bids: "bids",
  conversations: "conversations",

  // ✅ Nye kilder til ProviderProfileScreen
  payments: "payments",
  reviews: "reviews",
};

/* =========================
   Helpers
========================= */
function normalizeSupabaseError(error, fallbackMsg = "Ukendt fejl") {
  if (!error) return null;
  const msg = error?.message || fallbackMsg;
  const e = new Error(msg);
  e.original = error;
  e.code = error?.code;
  e.details = error?.details;
  e.hint = error?.hint;
  return e;
}

function safeArray(x) {
  return Array.isArray(x) ? x : [];
}

function toNumberOrNull(v) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Normaliser payment status (så vi kan filtrere “udbetalt” robust)
 */
function normalizePaymentStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["succeeded", "paid", "completed", "captured"].includes(s)) return "succeeded";
  if (["pending", "processing", "requires_action", "requires_capture"].includes(s))
    return "pending";
  if (["failed", "canceled", "cancelled", "refunded"].includes(s)) return "failed";
  return s || "unknown";
}

/**
 * I jeres providers tabel:
 * - rating kan være numeric (avg)
 * - eller rating_sum/rating_count
 */
function computeAvgRating(p) {
  const direct = toNumberOrNull(p?.rating);
  const directCount = toNumberOrNull(p?.rating_count) ?? toNumberOrNull(p?.review_count) ?? 0;

  if (direct != null) return { avg: direct, count: directCount || 0 };

  const sum = toNumberOrNull(p?.rating_sum) ?? 0;
  const cnt = toNumberOrNull(p?.rating_count) ?? 0;
  return { avg: cnt > 0 ? sum / cnt : 0, count: cnt };
}

/**
 * Normaliser providers row -> UI aliases (så screens kan bruge samme keys som før)
 */
function normalizeProviderForUI(baseProfile, providerRow) {
  const merged = {
    ...(baseProfile || {}),
    ...(providerRow || {}),
    // bagudkompat:
    user_id: baseProfile?.id || providerRow?.profile_id || null,
    userId: baseProfile?.id || providerRow?.profile_id || null,
  };

  // Aliases til jeres screens (StartTakingJobs / ProviderLocationRadius / JobsFeed)
  merged.willingToTravelKm =
    toNumberOrNull(providerRow?.willing_to_travel_km) ??
    toNumberOrNull(providerRow?.willingToTravelKm) ??
    null;

  merged.baseAddress = providerRow?.base_address ?? providerRow?.baseAddress ?? null;

  merged.stripeAccountId =
    providerRow?.stripe_account_id ?? providerRow?.stripeAccountId ?? null;

  merged.companyName = providerRow?.company_name ?? providerRow?.companyName ?? null;

  merged.vatNumber = providerRow?.vat_number ?? providerRow?.vatNumber ?? null;

  merged.services = safeArray(providerRow?.services);
  merged.geo = providerRow?.geo ?? null;
  merged.active = providerRow?.active ?? false;

  const { avg, count } = computeAvgRating(providerRow || {});
  merged.avgRating = avg;
  merged.reviewCount = count;

  // ✅ MitID: behold felter til UI, men default til "ikke verificeret"
  // (så screens kan læse dem uden at DB behøver kolonnerne endnu)
  merged.mitid_verified = false;
  merged.mitidVerified = false;
  merged.mitid_sub = null;
  merged.mitidSub = null;
  merged.mitid_amr = [];
  merged.mitidAmr = [];
  merged.mitid_updated_at = null;
  merged.mitidUpdatedAt = null;

  return merged;
}

/**
 * Returnerer et samlet provider-profile objekt (profiles + providers)
 * IMPORTANT:
 * - Vi bruger select("*") på providers for at undgå at fejle på ikke-eksisterende kolonner
 *   (fx mitid_verified) så appen ikke logger ud / crasher.
 */
async function getMergedProviderProfile(profileId) {
  if (!profileId) return null;

  const { data: base, error: baseErr } = await supabase
    .from(T.profiles)
    .select("id,email,full_name,phone,role,created_at,updated_at")
    .eq("id", profileId)
    .maybeSingle();

  if (baseErr) throw normalizeSupabaseError(baseErr, "Kunne ikke hente profil");

  // ✅ SELECT * = robust mod schema-drift (kolonner der ikke findes endnu)
  const { data: ext, error: extErr } = await supabase
    .from(T.providers)
    .select("*")
    .eq("profile_id", profileId)
    .maybeSingle();

  if (extErr) throw normalizeSupabaseError(extErr, "Kunne ikke hente provider-profil");

  return normalizeProviderForUI(base, ext);
}

/* =========================
   Profiler & roller
========================= */

/** Hent provider-profil (profiles + providers) */
export async function getProviderProfile(profileId) {
  return await getMergedProviderProfile(profileId);
}

/** Alias (nogle components kalder den sådan) */
export async function getProvider(profileId) {
  return await getMergedProviderProfile(profileId);
}

/**
 * Upsert provider row i public.providers
 * Bruges til onboarding + filter-opdateringer
 *
 * IMPORTANT:
 * - Vi gemmer IKKE mitid_* felter lige nu, fordi kolonnerne ikke findes i jeres DB.
 * - Når I senere tilføjer mitid_* kolonner, kan vi nemt tænde det igen.
 */
export async function saveProviderProfile(profileId, profileData) {
  if (!profileId) return;

  const payload = {
    profile_id: profileId,

    // felter vi forventer i providers:
    company_name: profileData?.company_name ?? profileData?.companyName ?? undefined,
    vat_number: profileData?.vat_number ?? profileData?.vatNumber ?? undefined,
    active: typeof profileData?.active === "boolean" ? profileData.active : undefined,
    geo: profileData?.geo ?? undefined,
    service_area: profileData?.service_area ?? profileData?.serviceArea ?? undefined,

    // de to bruger I direkte i screens:
    willing_to_travel_km:
      profileData?.willing_to_travel_km != null
        ? Math.round(Number(profileData.willing_to_travel_km))
        : profileData?.willingToTravelKm != null
        ? Math.round(Number(profileData.willingToTravelKm))
        : undefined,

    base_address: profileData?.base_address ?? profileData?.baseAddress ?? undefined,

    services: Array.isArray(profileData?.services) ? profileData.services : undefined,

    stripe_account_id: profileData?.stripe_account_id ?? profileData?.stripeAccountId ?? undefined,

    // ❌ MitID felter er bevidst slået fra for at undgå schema-fejl:
    // mitid_verified: ...
    // mitid_sub: ...
    // mitid_amr: ...
    // mitid_updated_at: ...
  };

  // fjern undefined så vi ikke overskriver eksisterende felter
  Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k]);

  const { error } = await supabase.from(T.providers).upsert(payload, {
    onConflict: "profile_id",
  });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme provider-profil");
}

/** Gem services for provider (text[]) */
export async function saveProviderServices(profileId, servicesArray) {
  if (!profileId) return;

  const services = Array.isArray(servicesArray) ? servicesArray.map((x) => String(x)) : [];

  const { error } = await supabase
    .from(T.providers)
    .upsert({ profile_id: profileId, services }, { onConflict: "profile_id" });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme services");
}

/** Gem Stripe connected account-id på provider */
export async function setProviderStripeAccountId(profileId, stripeAccountId) {
  if (!profileId || !stripeAccountId) return;

  const { error } = await supabase
    .from(T.providers)
    .upsert(
      { profile_id: profileId, stripe_account_id: String(stripeAccountId) },
      { onConflict: "profile_id" }
    );

  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme Stripe account id");
}

/** Opdatér brugerens rolle (profiles.role) */
export async function setUserRole(profileId, role) {
  if (!profileId) return;

  const { error } = await supabase.from(T.profiles).update({ role: String(role) }).eq("id", profileId);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke opdatere rolle");
}

/* =========================
   Service-katalog (app_meta)
========================= */

/**
 * app_meta: key (text PK), value (jsonb)
 * Vi forventer at value enten er:
 *  - { catalog: [...] }
 *  - eller direkte et array [...]
 */
export async function getAvailableServices() {
  const { data, error } = await supabase
    .from(T.appMeta)
    .select("value")
    .eq("key", "service_catalog")
    .maybeSingle();

  if (error) {
    console.warn("[getAvailableServices] app_meta fejl:", error?.message);
    return [];
  }

  const v = data?.value;
  if (Array.isArray(v)) return v;
  if (v && Array.isArray(v.catalog)) return v.catalog;
  return [];
}

/* =========================
   Jobs (service_requests)
========================= */

/** Assigned jobs for provider (enkelt query variant) */
export async function getProviderJobs(profileId, max = 100) {
  if (!profileId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("provider_id", profileId)
    .order("created_at", { ascending: false })
    .limit(max);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente provider jobs");
  return data || [];
}

/** Open jobs feed for providers (RLS styrer adgang) */
export async function listOpenServiceRequests(max = 200) {
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("status", "open")
    .is("provider_id", null)
    .order("created_at", { ascending: false })
    .limit(max);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente åbne opgaver");
  return data || [];
}

/**
 * Live feed (Supabase Realtime)
 * onData(list) bliver kaldt med seneste liste.
 *
 * NB: kræver Realtime enabled for public.service_requests.
 */
export function listenOpenServiceRequests(onData, onError) {
  let active = true;

  const fetchOnce = async () => {
    try {
      const list = await listOpenServiceRequests(300);
      if (active) onData?.(list);
    } catch (e) {
      if (active) onError?.(e);
    }
  };

  fetchOnce();

  const channel = supabase
    .channel("service_requests_open_feed")
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () =>
      fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        onError?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

/**
 * Live: providerens egne jobs
 * Bruges af ProviderProfileScreen (listenProviderJobs)
 */
export function listenProviderJobs(profileId, onData, onError) {
  if (!profileId) return () => {};

  let active = true;

  const fetchOnce = async () => {
    try {
      const { data, error } = await supabase
        .from(T.serviceRequests)
        .select("*")
        // I jeres flow: provider er typisk sat som provider_id på requesten
        .eq("provider_id", profileId)
        .order("updated_at", { ascending: false })
        .limit(500);

      if (error) throw error;
      if (active) onData?.(data || []);
    } catch (e) {
      if (active) onError?.(normalizeSupabaseError(e, "Kunne ikke hente jobs"));
    }
  };

  fetchOnce();

  const channel = supabase
    .channel(`service_requests_provider_${profileId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: T.serviceRequests }, () =>
      fetchOnce()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" && active) {
        onError?.(new Error("Realtime channel fejl"));
      }
    });

  return () => {
    active = false;
    supabase.removeChannel(channel);
  };
}

/* =========================
   Bids
========================= */

export async function createBid({ serviceRequestId, providerId, price, message }) {
  const { data, error } = await supabase
    .from(T.bids)
    .insert({
      service_request_id: serviceRequestId,
      provider_id: providerId,
      price: Number(price),
      message: message || null,
      status: "active",
    })
    .select("*")
    .single();

  if (error) throw normalizeSupabaseError(error, "Kunne ikke oprette bud");
  return data;
}

export async function withdrawBid(bidId) {
  const { data, error } = await supabase
    .from(T.bids)
    .update({ status: "withdrawn" })
    .eq("id", bidId)
    .select("*")
    .single();

  if (error) throw normalizeSupabaseError(error, "Kunne ikke trække bud tilbage");
  return data;
}

export async function listBidsForRequest(serviceRequestId) {
  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("service_request_id", serviceRequestId)
    .order("created_at", { ascending: false });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente bud");
  return data || [];
}

/* =========================
   RPC wrappers (best practice)
========================= */

export async function acceptBid(bidId) {
  const { data, error } = await supabase.rpc("accept_bid", { p_bid_id: bidId });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke acceptere bud");
  return data; // fx service_request_id (uuid)
}

export async function createConversationForRequest(requestId) {
  const { data, error } = await supabase.rpc("create_conversation_for_request", {
    p_request_id: requestId,
  });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke oprette samtale");
  return data; // conversation_id (uuid)
}

/* =========================
   Payments / payouts (ProviderProfileScreen)
========================= */

/**
 * ✅ Provider payouts fra payments-tabellen.
 * - amount/fee/net er i øre i DB → vi returnerer også DKK felter til UI
 * - Udbetalt (netto) = net_amount (fallback: amount - fee)
 * - ProviderProfileScreen kan filtrere på paymentStatus === "succeeded"
 */
export async function getProviderPayouts(profileId, { limit = 200 } = {}) {
  if (!profileId) return [];

  const { data, error } = await supabase
    .from(T.payments)
    .select(
      "id,service_request_id,amount,fee_amount,net_amount,currency,status,created_at,updated_at,provider,external_id"
    )
    .eq("payee_id", profileId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente udbetalinger");

  return safeArray(data).map((p) => {
    const amount = Number(p?.amount);
    const fee = Number(p?.fee_amount);
    const net = Number(p?.net_amount);

    const amountDKK = Number.isFinite(amount) ? amount / 100 : 0;
    const feeDKK = Number.isFinite(fee) ? fee / 100 : 0;
    const netAmountDKK = Number.isFinite(net) ? net / 100 : Math.max(0, amountDKK - feeDKK);

    return {
      ...p,
      amountDKK,
      feeDKK,
      netAmountDKK,
      paymentStatus: normalizePaymentStatus(p?.status),
    };
  });
}

/* =========================
   Reviews (ProviderProfileScreen)
========================= */

/**
 * Opret review (owner -> provider)
 */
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

/**
 * ✅ Live: providerens anmeldelser fra reviews-tabellen (ikke placeholder)
 */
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

  // initial load
  fetchOnce();

  // realtime updates
  const channel = supabase
    .channel(`reviews_provider_${profileId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: T.reviews,
        filter: `provider_id=eq.${profileId}`,
      },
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
