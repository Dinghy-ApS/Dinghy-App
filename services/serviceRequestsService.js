// /services/serviceRequestsService.js
import { supabase } from "../supabase";

/* =========================
   Helpers
========================= */

const T = {
  serviceRequests: "service_requests",
  bids: "bids",
  profiles: "profiles",
  providers: "providers",
};

function normalizeSupabaseError(error, fallback = "Ukendt fejl") {
  if (!error) return null;
  const e = new Error(error?.message || fallback);
  e.original = error;
  e.code = error?.code;
  return e;
}

function toIntOrNull(v) {
  if (v == null) return null;
  const n = typeof v === "number" ? v : parseInt(String(v), 10);
  return Number.isFinite(n) ? n : null;
}

/**
 * Hydrate service_request:
 * - flader payload ud så UI kan læse felter som før
 * - giver kompat felter: acceptedProviderId, acceptedBidId, acceptedPrice, acceptedAt
 */
function hydrateRequest(row) {
  if (!row) return null;

  const payload = row.payload && typeof row.payload === "object" ? row.payload : {};
  const merged = { ...payload, ...row };

  // kompat mapping (så dine components ikke crasher)
  const providerId =
    merged.acceptedProviderId ??
    merged.accepted_provider_id ??
    merged.provider_id ??
    null;

  const acceptedBidId =
    merged.acceptedBidId ??
    merged.accepted_bid_id ??
    merged.accepted_bid ??
    null;

  const acceptedPrice =
    merged.acceptedPrice ??
    merged.accepted_price ??
    null;

  const acceptedAt =
    merged.acceptedAt ??
    merged.accepted_at ??
    null;

  // billed-felt kompat (nogle steder bruger imageUrl/image)
  const image =
    merged.image ??
    merged.imageUrl ??
    merged.image_url ??
    null;

  return {
    ...merged,

    // standardiser “accepted*” felter som appen allerede bruger
    acceptedProviderId: providerId,
    acceptedBidId,
    acceptedPrice,
    acceptedAt,

    // behold også provider_id så nye steder kan bruge det
    provider_id: merged.provider_id ?? providerId,

    // unify image
    image,
    imageUrl: merged.imageUrl ?? merged.image_url ?? image,
  };
}

function hydrateBid(row) {
  if (!row) return null;
  const status = String(row.status || "").toLowerCase();
  return {
    ...row,
    accepted: status === "accepted",
  };
}

/** Merge vilkårlige felter ind i payload (jsonb) */
async function mergeRequestPayload(requestId, patch = {}) {
  if (!requestId) return;

  const { data: cur, error: curErr } = await supabase
    .from(T.serviceRequests)
    .select("id,payload")
    .eq("id", requestId)
    .maybeSingle();

  if (curErr) throw normalizeSupabaseError(curErr, "Kunne ikke hente request (payload)");

  const prev = cur?.payload && typeof cur.payload === "object" ? cur.payload : {};
  const nextPayload = { ...prev, ...patch };

  const { error: upErr } = await supabase
    .from(T.serviceRequests)
    .update({ payload: nextPayload })
    .eq("id", requestId);

  if (upErr) throw normalizeSupabaseError(upErr, "Kunne ikke opdatere request payload");
}

/* =========================
   CREATE – Requests
========================= */

/**
 * Opret en ny service request
 * - gem alt (image/deadlineType/specificTime etc.) i payload jsonb
 * - normaliser vigtige felter på rækken (status/owner/boat/provider)
 */
export async function addRequest(ownerId, boatId, data = {}) {
  if (!ownerId) throw new Error("ownerId mangler");

  const normalized = {
    owner_id: ownerId,
    boat_id: boatId || null,

    // feed/queries bygger på status + provider_id
    status: data?.status ?? "open",
    provider_id: null,

    // payload: alt fra skærmen + normaliserede felter så UI kan læse dem direkte
    payload: {
      ...data,
      owner_id: ownerId,
      boat_id: boatId || null,
      status: data?.status ?? "open",
      service_type: data?.service_type ?? "",
      service_name: data?.service_name ?? null,
      description: data?.description ?? "",
      budget: typeof data?.budget === "string" ? toIntOrNull(data.budget) : toIntOrNull(data?.budget),
    },
  };

  const { data: row, error } = await supabase
    .from(T.serviceRequests)
    .insert(normalized)
    .select("id")
    .single();

  if (error) throw normalizeSupabaseError(error, "Kunne ikke oprette service request");
  return row?.id;
}

/* =========================
   READ – Requests
========================= */

export async function getRequestsByOwner(ownerId) {
  if (!ownerId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente owner requests");
  return (data || []).map(hydrateRequest);
}

export async function getServiceRequest(id) {
  if (!id) return null;

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente service request");
  return hydrateRequest(data);
}

export async function getOpenRequests(max = 100) {
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("status", "open")
    .is("provider_id", null)
    .order("created_at", { ascending: false })
    .limit(max);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente åbne requests");
  return (data || []).map(hydrateRequest);
}

/** Live-lyt på åbne service_requests */
export function listenOpenServiceRequests(callback, errorCallback) {
  let alive = true;

  const fetchLatest = async () => {
    try {
      const list = await getOpenRequests(200);
      if (alive) callback?.(list);
    } catch (e) {
      errorCallback?.(e);
    }
  };

  fetchLatest();

  // Lyt bredt og fetch (robust ift. at records kan “forlade” filteret)
  const channel = supabase
    .channel("sr_open_feed")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.serviceRequests },
      () => fetchLatest()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR") {
        errorCallback?.(new Error("Realtime channel fejl (open feed)"));
      }
    });

  return () => {
    alive = false;
    supabase.removeChannel(channel);
  };
}

/* =========================
   UPDATE – Requests
========================= */

export async function updateRequestStatus(requestId, status) {
  if (!requestId) return;

  const { error } = await supabase
    .from(T.serviceRequests)
    .update({ status })
    .eq("id", requestId);

  if (error) throw normalizeSupabaseError(error, "Kunne ikke opdatere status");

  // hold payload i sync (så UI altid finder status, selv hvis den læser fra payload)
  await mergeRequestPayload(requestId, { status }).catch(() => {});
}

/** Opdater en service request med vilkårlige felter (går i payload) */
export async function updateServiceRequest(id, data = {}) {
  if (!id) return;

  // hvis du vil opdatere “rigtige” kolonner også, kan du udvide her:
  const patchCols = {};
  if (data?.status) patchCols.status = data.status;
  if (data?.provider_id !== undefined) patchCols.provider_id = data.provider_id;

  if (Object.keys(patchCols).length > 0) {
    const { error } = await supabase.from(T.serviceRequests).update(patchCols).eq("id", id);
    if (error) throw normalizeSupabaseError(error, "Kunne ikke opdatere request");
  }

  // alt andet -> payload merge
  await mergeRequestPayload(id, data);
}

/* =========================
   Providers / profiler
========================= */

/**
 * Hent provider-profil (bruges til navn/email)
 * Returnerer format der matcher din UI: { companyName, displayName, email, ... }
 */
export async function getProvider(uid) {
  if (!uid) return null;

  // 1) profiles
  const { data: prof, error: profErr } = await supabase
    .from(T.profiles)
    .select("id,email,full_name,phone")
    .eq("id", uid)
    .maybeSingle();

  if (profErr) throw normalizeSupabaseError(profErr, "Kunne ikke hente profil");

  // 2) providers
  const { data: prov, error: provErr } = await supabase
    .from(T.providers)
    .select("profile_id,company_name,vat_number,active,services,geo")
    .eq("profile_id", uid)
    .maybeSingle();

  if (provErr) throw normalizeSupabaseError(provErr, "Kunne ikke hente provider");

  return {
    id: uid,
    email: prof?.email ?? null,
    displayName: prof?.full_name ?? null,
    phone: prof?.phone ?? null,
    companyName: prov?.company_name ?? null,
    ...prov,
  };
}

/* =========================
   Bids
========================= */

export async function addBid(jobId, providerId, price, message) {
  if (!jobId) throw new Error("jobId mangler");
  if (!providerId) throw new Error("Provider ID mangler");

  const payload = {
    service_request_id: jobId,
    provider_id: providerId,
    price: Number(price),
    message: message || null,
    status: "active",
  };

  const { error } = await supabase.from(T.bids).insert(payload);
  if (error) throw normalizeSupabaseError(error, "Kunne ikke afgive bud");
}

export async function getBids(jobId) {
  if (!jobId) return [];

  const { data, error } = await supabase
    .from(T.bids)
    .select("*")
    .eq("service_request_id", jobId)
    .order("created_at", { ascending: false });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente bud");
  return (data || []).map(hydrateBid);
}

/**
 * Accept bid:
 * - service_requests: status="assigned", provider_id=providerId
 * - payload sync: acceptedBidId/acceptedProviderId/acceptedPrice/acceptedAt
 * - bids: set valgt bid status="accepted" + resten "rejected" (valgfrit men anbefalet)
 */
export async function acceptBid(jobId, bidId) {
  if (!jobId || !bidId) throw new Error("jobId/bidId mangler.");

  // 1) hent bid for provider/pris
  const { data: bid, error: bErr } = await supabase
    .from(T.bids)
    .select("*")
    .eq("id", bidId)
    .eq("service_request_id", jobId)
    .maybeSingle();

  if (bErr) throw normalizeSupabaseError(bErr, "Kunne ikke hente bud");
  if (!bid) throw new Error("Bud findes ikke.");

  const providerId = bid.provider_id || null;
  const price = typeof bid.price === "number" ? bid.price : Number(bid.price || 0);

  // 2) opdater request “kolonner”
  const { error: rErr } = await supabase
    .from(T.serviceRequests)
    .update({
      status: "assigned",
      provider_id: providerId,
    })
    .eq("id", jobId);

  if (rErr) throw normalizeSupabaseError(rErr, "Kunne ikke opdatere request");

  // 3) sync til payload (så UI stadig kan læse acceptedProviderId osv.)
  await mergeRequestPayload(jobId, {
    status: "assigned",
    acceptedBidId: bidId,
    acceptedProviderId: providerId,
    acceptedPrice: price,
    acceptedAt: new Date().toISOString(),
  });

  // 4) marker valgte bid accepted
  const { error: accErr } = await supabase
    .from(T.bids)
    .update({ status: "accepted" })
    .eq("id", bidId);

  if (accErr) throw normalizeSupabaseError(accErr, "Kunne ikke acceptere bud");

  // 5) (anbefalet) afvis alle andre aktive bids
  await supabase
    .from(T.bids)
    .update({ status: "rejected" })
    .eq("service_request_id", jobId)
    .neq("id", bidId)
    .eq("status", "active");

  return true;
}

/* =========================
   Assigned jobs (provider)
========================= */

export async function getAssignedJobsForProvider(providerId) {
  if (!providerId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("provider_id", providerId)
    .order("updated_at", { ascending: false });

  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente tildelte jobs");
  return (data || []).map(hydrateRequest);
}

/**
 * Live-lyt på providerens assigned jobs
 * (lyt bredt + fetchLatest så cancel -> open også opdaterer listen korrekt)
 */
export function listenAssignedJobs(providerId, callback, errorCallback) {
  if (!providerId) return () => {};

  let alive = true;

  const fetchLatest = async () => {
    try {
      const list = await getAssignedJobsForProvider(providerId);
      if (alive) callback?.(list);
    } catch (e) {
      errorCallback?.(e);
    }
  };

  fetchLatest();

  const channel = supabase
    .channel(`sr_assigned_${providerId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: T.serviceRequests },
      () => fetchLatest()
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR") {
        errorCallback?.(new Error("Realtime channel fejl (assigned jobs)"));
      }
    });

  return () => {
    alive = false;
    supabase.removeChannel(channel);
  };
}
