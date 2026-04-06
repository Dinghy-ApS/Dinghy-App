// services/requests/crud.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError } from "./helpers";
import { attachReviewFlagToRows } from "./reviewFlags";
import { toServiceRequestInsert, normalizeRequestRowForUI } from "./normalize";
import { isDeadlineExpired } from "./jobs";
import { notifyOwnerJobDeadlineExpired } from "./notifications";

function isMissingColumnError(error, columnName) {
  const message = String(error?.message || error?.details || error?.hint || "").toLowerCase();
  return message.includes(String(columnName || "").toLowerCase()) && message.includes("column");
}

export async function addRequest(ownerId, boatId, data) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!boatId) throw new Error("Mangler boatId.");

  const insertRow = toServiceRequestInsert(ownerId, boatId, data);

  let { data: row, error } = await supabase
    .from(T.serviceRequests)
    .insert(insertRow)
    .select("id,image_url")
    .single();

  if (error && insertRow?.category_root !== undefined && isMissingColumnError(error, "category_root")) {
    const fallbackRow = { ...insertRow };
    delete fallbackRow.category_root;

    ({ data: row, error } = await supabase
      .from(T.serviceRequests)
      .insert(fallbackRow)
      .select("id,image_url")
      .single());
  }

  throwIfError(error, "Kunne ikke oprette opgaven");

  // Best-effort: notifikation til mekanikere som matcher radius + service-type.
  // Fire-and-forget — blokerer ikke brugeren.
  if (row?.id) {
    supabase.functions
      .invoke("notify-providers-job-match", { body: { job_id: row.id } })
      .then(({ error: notifyErr }) => {
        if (notifyErr) {
          console.warn("[addRequest] notify-providers-job-match fejl:", notifyErr.message || notifyErr, { ownerId, requestId: row.id });
        }
      })
      .catch((e) => {
        console.warn("[addRequest] notify-providers-job-match exception:", e?.message || e, { ownerId, requestId: row.id });
      });
  }

  return row?.id;
}

/**
 * Cursor-baseret side til useInfiniteQuery.
 * pageParam = created_at-værdien for den sidste row fra forrige side (null = første side).
 * Returnerer { data, nextCursor } hvor nextCursor er null hvis der ikke er flere sider.
 */
export async function getRequestsByOwnerPage(ownerId, { pageParam = null, pageSize = 20 } = {}) {
  if (!ownerId) return { data: [], nextCursor: null };

  let query = supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(pageSize);

  if (pageParam) query = query.lt("created_at", pageParam);

  const { data, error } = await query;
  throwIfError(error, "Kunne ikke hente opgaver");

  const rows = Array.isArray(data) ? data : [];

  // Deadline-notifikation kun på første side for at undgå gentagen notifikation
  if (!pageParam) {
    const expiredOpenJobIds = rows
      .filter((row) => {
        const status = String(row?.status || "").trim().toLowerCase();
        const isOpen = !status || ["open", "åben", "aben", "aaben"].includes(status);
        return isOpen && isDeadlineExpired(row);
      })
      .map((row) => String(row?.id || "").trim())
      .filter(Boolean);
    if (expiredOpenJobIds.length) void notifyOwnerJobDeadlineExpired({ jobIds: expiredOpenJobIds });
  }

  const withFlags = await attachReviewFlagToRows(rows);
  const normalized = withFlags.map(normalizeRequestRowForUI);

  // Cursor er created_at på sidste row — undefined signalerer ingen flere sider
  const nextCursor = rows.length === pageSize ? rows[rows.length - 1].created_at ?? null : null;

  return { data: normalized, nextCursor };
}

export async function getRequestsByOwner(ownerId) {
  if (!ownerId) return [];

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(500);

  throwIfError(error, "Kunne ikke hente opgaver");

  const expiredOpenJobIds = (Array.isArray(data) ? data : [])
    .filter((row) => {
      const status = String(row?.status || "").trim().toLowerCase();
      const isOpen = !status || ["open", "åben", "aben", "aaben"].includes(status);
      return isOpen && isDeadlineExpired(row);
    })
    .map((row) => String(row?.id || "").trim())
    .filter(Boolean);

  if (expiredOpenJobIds.length) {
    void notifyOwnerJobDeadlineExpired({ jobIds: expiredOpenJobIds });
  }

  const withFlags = await attachReviewFlagToRows(data);
  return withFlags.map(normalizeRequestRowForUI);
}

export async function getServiceRequest(id) {
  if (!id) return null;

  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("id", id)
    .maybeSingle();

  throwIfError(error, "Kunne ikke hente opgaven");
  if (!data) return null;

  const withFlags = await attachReviewFlagToRows([data]);
  return normalizeRequestRowForUI(withFlags[0]);
}

export async function getOpenRequests(max = 100) {
  const { data, error } = await supabase
    .from(T.serviceRequests)
    .select("*")
    .eq("status", "open")
    .is("provider_id", null)
    .order("created_at", { ascending: false })
    .limit(max);

  throwIfError(error, "Kunne ikke hente åbne opgaver");

  const activeRows = (Array.isArray(data) ? data : []).filter((row) => !isDeadlineExpired(row));
  const withFlags = await attachReviewFlagToRows(activeRows);
  return withFlags.map(normalizeRequestRowForUI);
}
