import { supabase } from "../../supabase";

const TRANSPORT_OWNER_DELIVERS = "owner_delivers";
const TRANSPORT_MECHANIC_COMES = "mechanic_comes";

function asNumOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeTransportMode(v) {
  return String(v || "").trim().toLowerCase() === TRANSPORT_OWNER_DELIVERS
    ? TRANSPORT_OWNER_DELIVERS
    : TRANSPORT_MECHANIC_COMES;
}

function normalizeOwnerOnboarding(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const locationLabelRaw = String(src.default_location_label || src.home_base_label || "").trim() || null;
  let default_location_lat = asNumOrNull(src.default_location_lat ?? src.home_base_lat);
  let default_location_lng = asNumOrNull(src.default_location_lng ?? src.home_base_lng);

  // Legacy guard: ældre null->0 bug gav 0,0 (Atlanten) som pseudo-standard.
  if (
    default_location_lat === 0 &&
    default_location_lng === 0 &&
    (!locationLabelRaw || locationLabelRaw === "0.00000, 0.00000")
  ) {
    default_location_lat = null;
    default_location_lng = null;
  }

  const default_location_label = locationLabelRaw;

  const legacyDistance = asNumOrNull(src.distance_km);
  const defaultDistanceRaw = asNumOrNull(src.default_delivery_distance_km ?? legacyDistance);
  const default_transport_mode = normalizeTransportMode(
    src.default_transport_mode || (defaultDistanceRaw && defaultDistanceRaw > 0 ? TRANSPORT_OWNER_DELIVERS : null)
  );
  const default_delivery_distance_km =
    default_transport_mode === TRANSPORT_OWNER_DELIVERS && defaultDistanceRaw && defaultDistanceRaw > 0
      ? Math.round(defaultDistanceRaw)
      : null;

  return {
    default_location_label,
    default_location_lat,
    default_location_lng,
    default_transport_mode,
    default_delivery_distance_km,
    // Backward compatibility: gamle felter kan stadig læses af ældre kode-paths.
    home_base_label: default_location_label,
    home_base_lat: default_location_lat,
    home_base_lng: default_location_lng,
    distance_km: default_delivery_distance_km,
    selected_needs: Array.isArray(src.selected_needs)
      ? src.selected_needs.map((x) => String(x)).filter(Boolean)
      : [],
    selected_needs_counts:
      src.selected_needs_counts && typeof src.selected_needs_counts === "object"
        ? src.selected_needs_counts
        : {},
    completed: src.completed === true,
    completed_at: src.completed_at || null,
  };
}

async function syncOwnerDefaultsToOwnerRow(uid, state) {
  if (!uid || !state) return;

  const payload = {
    profile_id: uid,
    default_location_label: state.default_location_label,
    default_location_lat: state.default_location_lat,
    default_location_lng: state.default_location_lng,
    default_transport_mode: state.default_transport_mode,
    default_delivery_distance_km: state.default_delivery_distance_km,
  };

  const { error } = await supabase.from("owners").upsert(payload, { onConflict: "profile_id" });
  if (error) {
    // Best effort: onboarding må ikke fejle pga. manglende/midlertidig owners-sync.
    console.warn("[ownerOnboarding] owners sync failed:", error.message || error);
  }
}

export function isOwnerOnboardingComplete(state) {
  const s = normalizeOwnerOnboarding(state);
  if (s.completed) return true;

  const hasBase =
    !!s.default_location_label &&
    Number.isFinite(Number(s.default_location_lat)) &&
    Number.isFinite(Number(s.default_location_lng));
  const hasNeeds = Array.isArray(s.selected_needs) && s.selected_needs.length > 0;

  // Legacy completion for eksisterende brugere fra tidligere onboarding-flow.
  return hasBase && hasNeeds;
}

export async function getOwnerOnboardingState() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;

  const uid = data?.user?.id || null;
  let ownerRow = null;

  if (uid) {
    const { data: row, error: ownerErr } = await supabase
      .from("owners")
      .select(
        "default_location_label, default_location_lat, default_location_lng, default_transport_mode, default_delivery_distance_km"
      )
      .eq("profile_id", uid)
      .maybeSingle();

    if (ownerErr) {
      console.warn("[ownerOnboarding] owner defaults fetch failed:", ownerErr.message || ownerErr);
    } else {
      ownerRow = row || null;
    }
  }

  const raw = {
    ...(data?.user?.user_metadata?.owner_onboarding || {}),
    ...(ownerRow || {}),
  };
  return normalizeOwnerOnboarding(raw);
}

export async function saveOwnerOnboardingPatch(patch) {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;
  const uid = userData?.user?.id || null;

  const current = normalizeOwnerOnboarding(userData?.user?.user_metadata?.owner_onboarding || {});
  const next = normalizeOwnerOnboarding({ ...current, ...(patch || {}) });

  const { data, error } = await supabase.auth.updateUser({
    data: { owner_onboarding: next },
  });
  if (error) throw error;

  const normalized = normalizeOwnerOnboarding(data?.user?.user_metadata?.owner_onboarding || next);
  await syncOwnerDefaultsToOwnerRow(uid, normalized);
  return normalized;
}
