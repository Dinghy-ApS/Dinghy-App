import { supabase } from "../../supabase";
import { cleanStr } from "../auth/helpers";
import { normalizeSupabaseError } from "../_shared/utils";
import { getProviderProfile } from "../providers/profile";
import { getOwnerOnboardingState, saveOwnerOnboardingPatch } from "./ownerOnboardingService";

function cleanPhone(value) {
  const s = cleanStr(value);
  if (!s) return null;
  return s.replace(/[\s\-().]/g, "");
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj || {}, key);
}

async function getCurrentAuthUser(expectedUserId = null) {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw normalizeSupabaseError(error, "Kunne ikke hente bruger.");

  const user = data?.user || null;
  if (!user) return null;
  if (expectedUserId && user.id !== expectedUserId) {
    throw new Error("Du kan kun redigere din egen profil.");
  }
  return user;
}

async function upsertProfileBasics(userId, { fullName, phone, email }) {
  const payload = {
    id: userId,
    email: cleanStr(email)?.toLowerCase() || null,
    full_name: cleanStr(fullName) || null,
    phone: cleanPhone(phone),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from("profiles").upsert(payload, { onConflict: "id" });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme profiloplysninger.");
}

async function updateAuthMetadata({ fullName, phone }) {
  const authPatch = {
    full_name: cleanStr(fullName) || null,
    phone: cleanPhone(phone),
  };

  const { error } = await supabase.auth.updateUser({ data: authPatch });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke opdatere brugerdata.");
}

export async function getOwnerPersonalDetails(userId = null) {
  const authUser = await getCurrentAuthUser(userId);
  if (!authUser) return null;

  const [{ data: profile, error: profileErr }, ownerState] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,email,full_name,phone,role,created_at,updated_at")
      .eq("id", authUser.id)
      .maybeSingle(),
    getOwnerOnboardingState().catch(() => null),
  ]);

  if (profileErr) throw normalizeSupabaseError(profileErr, "Kunne ikke hente profiloplysninger.");

  return {
    uid: authUser.id,
    email: profile?.email || authUser.email || null,
    full_name:
      profile?.full_name ||
      authUser.user_metadata?.full_name ||
      authUser.user_metadata?.display_name ||
      authUser.user_metadata?.name ||
      null,
    phone: profile?.phone || authUser.phone || authUser.user_metadata?.phone || null,
    default_location_label: ownerState?.default_location_label || null,
    default_location_lat: ownerState?.default_location_lat ?? null,
    default_location_lng: ownerState?.default_location_lng ?? null,
    default_transport_mode: ownerState?.default_transport_mode || null,
    default_delivery_distance_km: ownerState?.default_delivery_distance_km ?? null,
  };
}

export async function saveOwnerPersonalDetails(userId, input) {
  const authUser = await getCurrentAuthUser(userId);
  if (!authUser) throw new Error("Ikke logget ind.");

  const fullName = cleanStr(input?.fullName ?? input?.full_name);
  if (!fullName) throw new Error("Navn mangler.");

  await upsertProfileBasics(authUser.id, {
    fullName,
    phone: input?.phone,
    email: authUser.email || null,
  });
  await updateAuthMetadata({ fullName, phone: input?.phone });

  if (
    hasOwn(input, "default_location_label") ||
    hasOwn(input, "default_location_lat") ||
    hasOwn(input, "default_location_lng")
  ) {
    await saveOwnerOnboardingPatch({
      default_location_label: cleanStr(input?.default_location_label),
      default_location_lat: input?.default_location_lat ?? null,
      default_location_lng: input?.default_location_lng ?? null,
    });
  }

  return await getOwnerPersonalDetails(authUser.id);
}

export async function saveProviderPersonalDetails(userId, input) {
  const authUser = await getCurrentAuthUser(userId);
  if (!authUser) throw new Error("Ikke logget ind.");

  const fullName = cleanStr(input?.fullName ?? input?.full_name);
  if (!fullName) throw new Error("Navn mangler.");

  await upsertProfileBasics(authUser.id, {
    fullName,
    phone: input?.phone,
    email: authUser.email || null,
  });
  await updateAuthMetadata({ fullName, phone: input?.phone });

  const providerPayload = {
    profile_id: authUser.id,
    updated_at: new Date().toISOString(),
  };

  if (hasOwn(input, "companyName") || hasOwn(input, "company_name")) {
    providerPayload.company_name = cleanStr(input?.companyName ?? input?.company_name);
  }
  if (hasOwn(input, "vatNumber") || hasOwn(input, "vat_number")) {
    providerPayload.vat_number = cleanStr(input?.vatNumber ?? input?.vat_number);
  }
  if (hasOwn(input, "baseAddress") || hasOwn(input, "base_address")) {
    providerPayload.base_address = cleanStr(input?.baseAddress ?? input?.base_address);
  }
  if (hasOwn(input, "geo")) {
    providerPayload.geo = input?.geo ?? null;
  }

  const { error } = await supabase.from("providers").upsert(providerPayload, { onConflict: "profile_id" });
  if (error) throw normalizeSupabaseError(error, "Kunne ikke gemme provider-oplysninger.");

  return await getProviderProfile(authUser.id);
}
