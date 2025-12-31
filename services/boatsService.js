// /services/boatsService.js  ✅ Supabase version
import { supabase } from "../supabase";

/**
 * Forudsætter en tabel i Supabase fx:
 * public.boats:
 *  - id (uuid, default gen_random_uuid(), PK)
 *  - owner_id (uuid, FK -> profiles.id eller auth.users.id)
 *  - name, type, etc... (fra boatData)
 *  - created_at (timestamptz, default now())
 *  - updated_at (timestamptz, default now())
 *
 * RLS bør typisk være:
 *  - owner_id = auth.uid() for select/insert/update/delete
 */

function throwIfError(error) {
  if (!error) return;
  throw new Error(error.message || String(error));
}

/** Tilføj en ny båd (returnerer id) */
export async function addBoat(ownerId, boatData) {
  if (!ownerId) throw new Error("Mangler ownerId.");

  const payload = {
    owner_id: ownerId,
    ...(boatData || {}),
    // created_at håndteres typisk af DB default
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("boats")
    .insert(payload)
    .select("id")
    .single();

  throwIfError(error);
  return data.id;
}

/** Hent alle både for en ejer */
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

/** Hent én båd */
export async function getBoat(ownerId, boatId) {
  if (!ownerId || !boatId) return null;

  const { data, error } = await supabase
    .from("boats")
    .select("*")
    .eq("id", boatId)
    .eq("owner_id", ownerId)
    .maybeSingle();

  // maybeSingle: hvis den ikke findes → data=null, error=null
  throwIfError(error);
  return data ?? null;
}

/** Opdater båd */
export async function updateBoat(ownerId, boatId, patch) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!boatId) throw new Error("Mangler boatId.");

  const payload = {
    ...(patch || {}),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from("boats")
    .update(payload)
    .eq("id", boatId)
    .eq("owner_id", ownerId);

  throwIfError(error);
  return true;
}

/** Slet båd */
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
