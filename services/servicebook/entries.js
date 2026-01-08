// services/servicebook/entries.js
import { supabase } from "../../supabase";

export async function listServiceBookEntries({ boatId, ownerId }) {
  if (!boatId) return [];

  let q = supabase
    .from("service_entries")
    .select(
      `
      *,
      service_entry_materials (*),
      service_entry_media (*)
    `
    )
    .eq("boat_id", boatId)
    .order("entry_date", { ascending: false });

  if (ownerId) q = q.eq("owner_id", ownerId);

  const { data, error } = await q;
  if (error) throw error;

  return Array.isArray(data) ? data : [];
}

export async function getServiceBookEntryById(entryId) {
  if (!entryId) return null;

  const { data, error } = await supabase
    .from("service_entries")
    .select(
      `
      *,
      service_entry_materials (*),
      service_entry_media (*)
    `
    )
    .eq("id", entryId)
    .single();

  if (error) throw error;
  return data || null;
}
