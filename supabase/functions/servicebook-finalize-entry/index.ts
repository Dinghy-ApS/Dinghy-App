import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type RawComponent = string | { key?: string; label?: string; name?: string };
type RawMaterial = {
  brand?: string;
  product_name?: string;
  spec?: string;
  color_hex?: string;
  qty?: number;
  unit?: string;
  part_number?: string;
};
type RawMedia = {
  type?: string;
  media_kind?: string;
  mime_type?: string;
  storage_path?: string;
  caption?: string;
  sort_order?: number;
};

type ReqBody = {
  entry_id?: string;
  job_id?: string;
  components?: RawComponent[];
  next_due_date?: string | null;
  next_due_hours?: number | string | null;
  recommendation_notes?: string | null;
  work_notes?: string | null;
  engine_hours?: number | string | null;
  amount_minor?: number | string | null;
  materials?: RawMaterial[];
  media?: RawMedia[];
};

const COMPONENT_LABELS = new Map<string, string>([
  ["engine", "Motor"],
  ["battery", "Batteri"],
  ["bottom_paint", "Bundmaling"],
  ["impeller", "Impeller"],
  ["oil", "Olie"],
  ["anodes", "Anoder"],
  ["pump", "Pumper"],
  ["electrical", "El"],
  ["navigation", "Navigation"],
  ["hull", "Skrog"],
  ["propeller", "Propel"],
  ["rigging", "Rig"],
  ["toilet_plumbing", "Toilet & VVS"],
  ["fuel", "Brændstof"],
  ["filters", "Filtre"],
  ["cooling", "Køling"],
]);

function trimOrNull(value: unknown): string | null {
  const out = String(value || "").trim();
  return out || null;
}

function toPositiveIntOrNull(value: unknown): number | null {
  const n = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function normalizeDateOnly(value: unknown): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;

  const ymd = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) return raw;

  const dmy = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!dmy) return null;

  const [, day, month, year] = dmy;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function normalizeComponents(values: unknown): Array<{ key: string; label: string }> {
  const arr = Array.isArray(values) ? values : [];
  const seen = new Set<string>();
  const out: Array<{ key: string; label: string }> = [];

  for (const item of arr) {
    if (!item) continue;

    if (typeof item === "string") {
      const key = item.trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push({ key, label: COMPONENT_LABELS.get(key) || key });
      continue;
    }

    if (typeof item === "object") {
      const key = String(item.key || "").trim();
      const label = String(item.label || item.name || COMPONENT_LABELS.get(key) || "").trim();
      const normalizedKey = key || label.toLowerCase().replace(/\s+/g, "_");

      if (!normalizedKey || seen.has(normalizedKey)) continue;
      seen.add(normalizedKey);
      out.push({
        key: normalizedKey,
        label: label || COMPONENT_LABELS.get(normalizedKey) || normalizedKey,
      });
    }
  }

  return out;
}

function normalizeMaterials(values: unknown): RawMaterial[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((item) => ({
      brand: trimOrNull(item?.brand),
      product_name: trimOrNull(item?.product_name),
      spec: trimOrNull(item?.spec),
      color_hex: trimOrNull(item?.color_hex),
      qty: Number.isFinite(Number(item?.qty)) ? Number(item.qty) : null,
      unit: trimOrNull(item?.unit),
      part_number: trimOrNull(item?.part_number),
    }))
    .filter((item) => item.product_name);
}

function normalizeMedia(values: unknown): RawMedia[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((item, index) => ({
      type: trimOrNull(item?.type) || "other",
      media_kind: trimOrNull(item?.media_kind) || "image",
      mime_type: trimOrNull(item?.mime_type),
      storage_path: trimOrNull(item?.storage_path),
      caption: trimOrNull(item?.caption),
      sort_order: Number.isFinite(Number(item?.sort_order)) ? Number(item.sort_order) : index,
    }))
    .filter((item) => item.storage_path);
}

function deriveCategoryRoot(categoryKey: unknown): string | null {
  const raw = String(categoryKey || "").trim();
  if (!raw) return null;
  return raw.split(".")[0] || raw;
}

function resolveCanonicalCategoryFields(input: {
  category_key?: unknown;
  service_type?: unknown;
  category_root?: unknown;
}) {
  const explicitCategoryKey = trimOrNull(input?.category_key);
  const legacyServiceType = trimOrNull(input?.service_type);
  const serviceTypeLooksCanonical = !!legacyServiceType && legacyServiceType.includes(".");
  const categoryKey = explicitCategoryKey || (serviceTypeLooksCanonical ? legacyServiceType : null);
  const categoryRoot = categoryKey ? deriveCategoryRoot(categoryKey) : trimOrNull(input?.category_root);
  return {
    categoryKey,
    categoryRoot,
    serviceType: categoryKey || legacyServiceType,
  };
}

function normalizeMilestones(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return { ...(value as Record<string, unknown>) };
  if (typeof value !== "string") return {};

  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { ...(parsed as Record<string, unknown>) }
      : {};
  } catch {
    return {};
  }
}

function buildMilestones(
  existing: unknown,
  {
    components,
    nextDueDate,
    nextDueHours,
    recommendationNotes,
    jobId,
    callerUserId,
  }: {
    components: Array<{ key: string; label: string }>;
    nextDueDate: string | null;
    nextDueHours: number | null;
    recommendationNotes: string | null;
    jobId: string;
    callerUserId: string;
  }
) {
  const milestones = normalizeMilestones(existing);
  const existingRecommendation =
    milestones.recommendation && typeof milestones.recommendation === "object" && !Array.isArray(milestones.recommendation)
      ? { ...(milestones.recommendation as Record<string, unknown>) }
      : {};

  if (components.length) milestones.components = components;

  if (nextDueDate) existingRecommendation.next_due_date = nextDueDate;
  if (nextDueHours != null) existingRecommendation.next_due_hours = nextDueHours;
  if (recommendationNotes) existingRecommendation.notes = recommendationNotes;

  if (Object.keys(existingRecommendation).length) {
    milestones.recommendation = existingRecommendation;
  }

  milestones.source = {
    type: "mechanic_registered",
    label: "Mekaniker registreret",
    request_id: jobId,
    by_user_id: callerUserId,
    updated_at: new Date().toISOString(),
  };

  return milestones;
}

serve(async (req) => {
  try {
    if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Missing Bearer token" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const authedClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authedClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    const callerUserId = userData.user.id;
    const body = (await req.json().catch(() => ({}))) as ReqBody;
    const jobId = trimOrNull(body?.job_id);

    if (!jobId) {
      return new Response(JSON.stringify({ error: "job_id is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: job, error: jobErr } = await admin
      .from("service_requests")
      .select(
        "id, owner_id, boat_id, provider_id, accepted_provider_id, accepted_price, budget, title, service_name, category_key, service_type, description"
      )
      .eq("id", jobId)
      .single();

    if (jobErr || !job?.id || !job?.owner_id || !job?.boat_id) {
      return new Response(JSON.stringify({ error: "Service request not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const allowedProviderId = String(job.accepted_provider_id || job.provider_id || "").trim();
    if (!allowedProviderId || allowedProviderId !== String(callerUserId)) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const requestedEntryId = trimOrNull(body?.entry_id);
    let existingEntry: any = null;

    if (requestedEntryId) {
      const { data } = await admin
        .from("service_entries")
        .select("*")
        .eq("id", requestedEntryId)
        .maybeSingle();

      existingEntry = data || null;
    }

    if (!existingEntry) {
      const { data } = await admin
        .from("service_entries")
        .select("*")
        .eq("source_request_id", jobId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      existingEntry = data || null;
    }

    const components = normalizeComponents(body?.components);
    const nextDueDate = normalizeDateOnly(body?.next_due_date);
    const nextDueHours = toPositiveIntOrNull(body?.next_due_hours);
    const recommendationNotes = trimOrNull(body?.recommendation_notes);
    const workNotes = trimOrNull(body?.work_notes);
    const engineHours = toPositiveIntOrNull(body?.engine_hours);
    const amountMinor =
      toPositiveIntOrNull(body?.amount_minor) ??
      (Number.isFinite(Number(job?.accepted_price)) && Number(job.accepted_price) > 0
        ? Math.round(Number(job.accepted_price) * 100)
        : Number.isFinite(Number(job?.budget)) && Number(job.budget) > 0
        ? Math.round(Number(job.budget) * 100)
        : null);

    const milestones = buildMilestones(existingEntry?.milestones, {
      components,
      nextDueDate,
      nextDueHours,
      recommendationNotes,
      jobId,
      callerUserId,
    });
    const categoryFields = resolveCanonicalCategoryFields({
      category_key: existingEntry?.category_key ?? job?.category_key,
      service_type: existingEntry?.service_type ?? job?.service_type,
      category_root: existingEntry?.category_root,
    });

    let entryId = existingEntry?.id ? String(existingEntry.id) : null;
    let created = false;

    if (existingEntry?.id) {
      const patch: Record<string, unknown> = {
        provider_id: existingEntry.provider_id || callerUserId,
        source_request_id: existingEntry.source_request_id || jobId,
        category_key: existingEntry.category_key || categoryFields.categoryKey,
        category_root: existingEntry.category_root || categoryFields.categoryRoot,
        service_type: existingEntry.service_type || categoryFields.serviceType,
        title: trimOrNull(existingEntry.title) || trimOrNull(job.title) || trimOrNull(job.service_name),
        description: trimOrNull(existingEntry.description) || trimOrNull(job.description),
        milestones,
        verified_level:
          String(existingEntry.verified_level || "").trim().toLowerCase() === "dinghy_verified"
            ? "dinghy_verified"
            : "mechanic_registered",
        updated_at: new Date().toISOString(),
      };

      if (nextDueDate) patch.next_due_date = nextDueDate;
      if (nextDueHours != null) patch.next_due_hours = nextDueHours;
      if (workNotes && !trimOrNull(existingEntry.work_notes)) patch.work_notes = workNotes;
      if (engineHours != null && !Number.isFinite(Number(existingEntry.engine_hours))) patch.engine_hours = engineHours;
      if (amountMinor != null && !Number.isFinite(Number(existingEntry.amount_minor))) patch.amount_minor = amountMinor;

      const { error: updateErr } = await admin.from("service_entries").update(patch).eq("id", existingEntry.id);
      if (updateErr) {
        return new Response(JSON.stringify({ error: updateErr.message || "Could not update service entry" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    } else {
      const insertRow = {
        boat_id: job.boat_id,
        source_request_id: jobId,
        owner_id: job.owner_id,
        provider_id: callerUserId,
        entry_date: new Date().toISOString(),
        title: trimOrNull(job.title) || trimOrNull(job.service_name) || "Service",
        category_key: categoryFields.categoryKey,
        category_root: categoryFields.categoryRoot,
        service_type: categoryFields.serviceType,
        description: trimOrNull(job.description),
        amount_minor: amountMinor,
        currency: "dkk",
        verified_level: "mechanic_registered",
        engine_hours: engineHours,
        next_due_date: nextDueDate,
        next_due_hours: nextDueHours,
        entry_state: "completed",
        work_notes: workNotes,
        milestones,
      };

      const { data: createdEntry, error: insertErr } = await admin
        .from("service_entries")
        .insert(insertRow)
        .select("id")
        .single();

      if (insertErr || !createdEntry?.id) {
        return new Response(JSON.stringify({ error: insertErr?.message || "Could not create service entry" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      entryId = String(createdEntry.id);
      created = true;

      const materials = normalizeMaterials(body?.materials);
      if (materials.length) {
        const { error: materialsErr } = await admin.from("service_entry_materials").insert(
          materials.map((item) => ({
            entry_id: entryId,
            ...item,
          }))
        );

        if (materialsErr) {
          console.warn("[servicebook-finalize-entry] material insert failed:", materialsErr.message || materialsErr);
        }
      }

      const media = normalizeMedia(body?.media);
      if (media.length) {
        const { error: mediaErr } = await admin.from("service_entry_media").insert(
          media.map((item) => ({
            entry_id: entryId,
            ...item,
          }))
        );

        if (mediaErr) {
          console.warn("[servicebook-finalize-entry] media insert failed:", mediaErr.message || mediaErr);
        }
      }
    }

    return new Response(
      JSON.stringify({
        ok: true,
        entry_id: entryId,
        created,
        components_count: components.length,
        next_due_date: nextDueDate,
        next_due_hours: nextDueHours,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: "Unhandled error", details: String(e) }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
