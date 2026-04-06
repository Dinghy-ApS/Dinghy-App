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

export async function createManualServiceEntry({
  boatId,
  ownerId,
  title,
  entryDate,
  categoryRoot,
  serviceType,
  workNotes,
  nextDueDate,
  amountMinor,
  materials = [],
}) {
  if (!boatId || !ownerId || !title) throw new Error("boatId, ownerId og title er påkrævet");

  // Derive category_root from serviceType if not explicitly given
  const root = categoryRoot || (serviceType ? serviceType.split(".")[0] : "misc");

  const { data: entry, error } = await supabase
    .from("service_entries")
    .insert({
      boat_id:       boatId,
      owner_id:      ownerId,
      title:         title.trim(),
      entry_date:    entryDate,
      category_root: root,
      category_key:  serviceType || null,
      service_type:  serviceType || null,
      work_notes:    workNotes?.trim() || null,
      next_due_date: nextDueDate || null,
      amount_minor:  amountMinor || null,
      milestones:    { source: { type: "owner_manual" } },
    })
    .select()
    .single();

  if (error) throw error;

  const validMaterials = materials.filter((m) => m.product_name?.trim());
  if (validMaterials.length) {
    const rows = validMaterials.map((m) => ({
      entry_id: entry.id,
      product_name: m.product_name.trim(),
      brand: m.brand?.trim() || null,
      qty: m.qty ? Number(m.qty) : null,
      unit: m.unit?.trim() || null,
    }));
    const { error: matError } = await supabase.from("service_entry_materials").insert(rows);
    if (matError) console.warn("[createManualServiceEntry] materialer fejl:", matError.message);
  }

  return entry;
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
