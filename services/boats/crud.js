// services/boats/crud.js
import { supabase } from "../../supabase";

function throwIfError(error) {
  if (!error) return;
  throw new Error(error.message || String(error));
}

export async function addBoat(ownerId, boatData) {
  if (!ownerId) throw new Error("Mangler ownerId.");

  const payload = {
    owner_id: ownerId,
    ...(boatData || {}),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase.from("boats").insert(payload).select("id").single();
  throwIfError(error);
  return data.id;
}

export async function getBoats(ownerId) {
  if (!ownerId) return [];

  const { data, error } = await supabase
    .from("boats")
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });

  throwIfError(error);
  return data || [];
}

export async function getBoat(ownerId, boatId) {
  if (!ownerId || !boatId) return null;

  const { data, error } = await supabase
    .from("boats")
    .select("*")
    .eq("id", boatId)
    .eq("owner_id", ownerId)
    .maybeSingle();

  throwIfError(error);
  return data ?? null;
}

/**
 * ✅ Hent én båd kun via boatId (RLS håndterer adgang).
 * Bruges til BoatDetails screen (owner + provider).
 */
export async function getBoatById(boatId) {
  if (!boatId) return null;

  const { data, error } = await supabase
    .from("boats")
    .select("*")
    .eq("id", boatId)
    .maybeSingle();

  throwIfError(error);
  return data ?? null;
}

export async function updateBoat(ownerId, boatId, patch) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!boatId) throw new Error("Mangler boatId.");

  const payload = { ...(patch || {}), updated_at: new Date().toISOString() };

  const { error } = await supabase
    .from("boats")
    .update(payload)
    .eq("id", boatId)
    .eq("owner_id", ownerId);

  throwIfError(error);
  return true;
}

export async function deleteBoat(ownerId, boatId) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!boatId) throw new Error("Mangler boatId.");

  const { error } = await supabase
    .from("boats")
    .delete()
    .eq("id", boatId)
    .eq("owner_id", ownerId);

  throwIfError(error);
  return true;
}
