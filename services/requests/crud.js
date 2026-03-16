// services/requests/crud.js
import { supabase } from "../../supabase";
import { T } from "./tables";
import { throwIfError } from "./helpers";
import { attachReviewFlagToRows } from "./reviewFlags";
import { toServiceRequestInsert, normalizeRequestRowForUI } from "./normalize";
import { isDeadlineExpired } from "./jobs";
import { notifyOwnerJobDeadlineExpired } from "./notifications";

export async function addRequest(ownerId, boatId, data) {
  if (!ownerId) throw new Error("Mangler ownerId.");
  if (!boatId) throw new Error("Mangler boatId.");

  const insertRow = toServiceRequestInsert(ownerId, boatId, data);

  const { data: row, error } = await supabase
    .from(T.serviceRequests)
    .insert(insertRow)
    .select("id,image_url")
    .single();

  throwIfError(error, "Kunne ikke oprette opgaven");

  // Best-effort: notifikation til mekanikere som matcher radius + service-type.
  if (row?.id) {
    try {
      const { data: notifyData, error: notifyErr } = await supabase.functions.invoke(
        "notify-providers-job-match",
        {
          body: { job_id: row.id },
        }
      );
      if (notifyErr) {
        console.warn("[addRequest] notify-providers-job-match fejl:", notifyErr.message || notifyErr, {
          ownerId,
          requestId: row.id,
        });
      } else {
        console.log("[addRequest] notify-providers-job-match ok:", notifyData);
      }
    } catch (e) {
      console.warn("[addRequest] notify-providers-job-match exception:", e?.message || e, {
        ownerId,
        requestId: row.id,
      });
    }
  }

  return row?.id;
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
