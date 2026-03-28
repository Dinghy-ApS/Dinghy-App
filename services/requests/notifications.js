import { supabase } from "../../supabase";

export async function notifyOwnerJobDeadlineExpired({ jobIds } = {}) {
  const ids = Array.from(
    new Set(
      (Array.isArray(jobIds) ? jobIds : [jobIds])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  );

  if (!ids.length) {
    return { ok: true, skipped: true, count: 0 };
  }

  try {
    const { data, error } = await supabase.functions.invoke("notify-owner-job-deadline-expired", {
      body: {
        job_ids: ids,
      },
    });

    if (error) {
      console.warn("[notifyOwnerJobDeadlineExpired] edge function fejl:", error.message || error);
      return { ok: false, error };
    }

    return data ?? { ok: true, count: ids.length };
  } catch (error) {
    console.warn("[notifyOwnerJobDeadlineExpired] exception:", error?.message || error);
    return { ok: false, error };
  }
}

export async function notifyProvidersBidRejected({ bidIds, reason } = {}) {
  const ids = Array.from(
    new Set(
      (Array.isArray(bidIds) ? bidIds : [bidIds])
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  );

  if (!ids.length) {
    return { ok: true, skipped: true, count: 0 };
  }

  try {
    const { data, error } = await supabase.functions.invoke("notify-provider-bid-rejected", {
      body: {
        bid_ids: ids,
        reason: String(reason || "").trim() || undefined,
      },
    });

    if (error) {
      console.warn("[notifyProvidersBidRejected] edge function fejl:", error.message || error);
      return { ok: false, error };
    }

    return data ?? { ok: true, count: ids.length };
  } catch (error) {
    console.warn("[notifyProvidersBidRejected] exception:", error?.message || error);
    return { ok: false, error };
  }
}

export async function notifyTimeProposal({ requestId, action } = {}) {
  const id = String(requestId || "").trim();
  const normalizedAction = String(action || "").trim().toLowerCase();

  if (!id) {
    return { ok: true, skipped: true, reason: "missing_request_id" };
  }

  if (!["proposed", "confirmed"].includes(normalizedAction)) {
    return { ok: true, skipped: true, reason: "invalid_action" };
  }

  try {
    const { data, error } = await supabase.functions.invoke("notify-time-proposal", {
      body: {
        request_id: id,
        action: normalizedAction,
      },
    });

    if (error) {
      console.warn("[notifyTimeProposal] edge function fejl:", error.message || error, {
        requestId: id,
        action: normalizedAction,
      });
      return { ok: false, error };
    }

    return data ?? { ok: true, request_id: id, action: normalizedAction };
  } catch (error) {
    console.warn("[notifyTimeProposal] exception:", error?.message || error, {
      requestId: id,
      action: normalizedAction,
    });
    return { ok: false, error };
  }
}
