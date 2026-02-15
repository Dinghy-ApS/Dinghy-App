import { supabase } from "../../supabase";

function asNumOrNull(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeOwnerOnboarding(raw) {
  const src = raw && typeof raw === "object" ? raw : {};

  return {
    home_base_label: String(src.home_base_label || "").trim() || null,
    home_base_lat: asNumOrNull(src.home_base_lat),
    home_base_lng: asNumOrNull(src.home_base_lng),
    distance_km: asNumOrNull(src.distance_km),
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

export function isOwnerOnboardingComplete(state) {
  const s = normalizeOwnerOnboarding(state);
  if (s.completed) return true;

  const hasBase =
    !!s.home_base_label &&
    Number.isFinite(Number(s.home_base_lat)) &&
    Number.isFinite(Number(s.home_base_lng));
  const hasNeeds = Array.isArray(s.selected_needs) && s.selected_needs.length > 0;

  return hasBase && hasNeeds;
}

export async function getOwnerOnboardingState() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw error;

  const raw = data?.user?.user_metadata?.owner_onboarding || {};
  return normalizeOwnerOnboarding(raw);
}

export async function saveOwnerOnboardingPatch(patch) {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr) throw userErr;

  const current = normalizeOwnerOnboarding(userData?.user?.user_metadata?.owner_onboarding || {});
  const next = normalizeOwnerOnboarding({ ...current, ...(patch || {}) });

  const { data, error } = await supabase.auth.updateUser({
    data: { owner_onboarding: next },
  });
  if (error) throw error;

  return normalizeOwnerOnboarding(data?.user?.user_metadata?.owner_onboarding || next);
}

