export function getProviderId(job) {
  return job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
}

// -------- status helpers (robust) --------
export function normalizeStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();

  if (["open", "åben", "aben", "aaben"].includes(s)) return "open";
  if (["assigned", "accepted", "booked", "tildelt"].includes(s)) return "assigned";
  if (["in_progress", "in-progress", "i_gang", "i-gang", "igang"].includes(s)) return "in_progress";
  if (["completed", "afsluttet"].includes(s)) return "completed";
  if (["paid", "betalt"].includes(s)) return "paid";
  if (["reviewed", "anmeldt"].includes(s)) return "reviewed";
  if (["deleted", "slettet"].includes(s)) return "deleted";

  return "open";
}

/**
 * Timestamps / flags må "overrule" status hvis out-of-sync.
 * reviewedFlag kommer fra hasReview() (samme som JobStatusScreen).
 */
export function deriveStatusSlug(job, { reviewedFlag = false } = {}) {
  const base = normalizeStatus(job?.status);

  const providerId = getProviderId(job);

  const acceptedAt = job?.accepted_at ?? job?.acceptedAt ?? null;
  const startedAt = job?.started_at ?? job?.startedAt ?? null;
  const completedAt = job?.completed_at ?? job?.completedAt ?? null;

  const paidAt =
    job?.paid_at ??
    job?.paidAt ??
    job?.payment?.succeededAt ??
    job?.payment?.succeeded_at ??
    null;

  const reviewedAt = job?.reviewed_at ?? job?.reviewedAt ?? null;

  if (reviewedFlag || reviewedAt) return "reviewed";
  if (paidAt) return "paid";
  if (completedAt) return "completed";
  if (startedAt) return "in_progress";
  if (acceptedAt || providerId) return "assigned";

  return base || "open";
}

/** Rolle + permissions (enkelt, robust) */
export function computeViewerRole(job, uid) {
  if (!job) return "unknown";
  if (!uid) return "guest";

  const ownerId = job?.owner_id ?? null;
  const providerId = getProviderId(job);

  if (ownerId && String(uid) === String(ownerId)) return "owner";
  if (providerId && String(uid) === String(providerId)) return "provider";
  return "otherProvider";
}

// flow_steps where cancellation is blocked (mirrors DB trigger)
const PROTECTED_FLOW_STEPS = new Set(["in_progress", "awaiting_payment", "completed"]);

export function derivePermissions(job, role, uid, { reviewedFlag = false } = {}) {
  const statusRaw = String(job?.status || "open");
  const status = deriveStatusSlug(job, { reviewedFlag });

  const providerId = getProviderId(job);

  const isAssignedProvider = Boolean(uid && providerId && String(uid) === String(providerId));
  const isOwner = role === "owner";

  const isOpen = status === "open";
  const isAssigned = status === "assigned";
  const isInProgress = status === "in_progress";

  const isCompleted = ["completed", "paid", "reviewed"].includes(status);
  const isPaid = ["paid", "reviewed"].includes(status);
  const isReviewed = status === "reviewed";

  // Anti-cheat: block cancellation once job has reached a protected flow step
  const flowStep = String(job?.flow_step ?? "").trim();
  const cancelBlocked = PROTECTED_FLOW_STEPS.has(flowStep);
  const cancelBlockedReason = cancelBlocked
    ? "Opgaven er i gang eller afventer betaling. Kontakt support.dinghy@gmail.dk hvis du har brug for hjælp."
    : null;

  // Chat er OK til og med "paid" (hvis du vil), men IKKE efter anmeldt.
  const canOpenChatAsProvider = isAssignedProvider && (isAssigned || isInProgress || isCompleted);
  const canOpenChatAsOwner = isOwner && !!providerId && (isAssigned || isInProgress || isCompleted);

  const canOpenChat = !isReviewed && (canOpenChatAsProvider || canOpenChatAsOwner);

  // ✅ Status skal altid være tilgængelig (så owner aldrig falder tilbage til "Rute")
  const canOpenStatus = Boolean(job?.id) && status !== "deleted";

  // ✅ EDIT: må kun når job er åben OG ikke tildelt/ikke startet/ingen provider
  const canEditRequest =
    isOwner &&
    isOpen &&
    !providerId &&
    !job?.accepted_at &&
    !job?.started_at &&
    !job?.accepted_provider_id &&
    !job?.provider_id;

  return {
    status,     // derived slug
    statusRaw,  // raw string
    isOpen,
    isPaid,
    isReviewed,

    // Provider actions
    canBid: role === "provider" && isOpen && !providerId,

    // start/complete
    canStart: isAssignedProvider && isAssigned && !isInProgress,
    canComplete: isAssignedProvider && isInProgress,
    canCancelAsProvider: isAssignedProvider && (isAssigned || isInProgress) && !cancelBlocked,

    // Owner actions
    canViewBids: isOwner,
    canChooseBid: isOwner && isOpen,
    canDeleteRequest: isOwner && isOpen && !cancelBlocked,

    canEditRequest,

    // Shared
    canOpenChat,
    canOpenStatus,

    // Anti-cheat
    cancelBlocked,
    cancelBlockedReason,
  };
}

/**
 * CTA regler:
 * - Owner åbent job -> "Se bud (x)" (scroll til bud)
 * - Provider åbent job -> "Byd"
 * - Assigned provider -> start/complete/chat
 * - Owner/Provider -> "Status" hvis der ikke er en mere vigtig CTA
 * - ellers fallback: rute/back
 */
export function getPrimaryCta({ P, saving, hasLocation, role, bidsCount = 0 }) {
  if (P.canBid) return { label: saving ? "Sender…" : "Byd", action: "bid" };

  if (role === "owner" && P.canChooseBid) {
    const label = bidsCount > 0 ? `Se bud (${bidsCount})` : "Se bud";
    return { label, action: "scroll_bids" };
  }

  if (P.canComplete) return { label: saving ? "Åbner…" : "Dokumentér & afslut", action: "complete" };
  if (P.canStart) return { label: saving ? "Starter…" : "Start", action: "start" };

  // ✅ Owner/Provider: altid status (også efter paid/reviewed)
  if ((role === "owner" || role === "provider") && P.canOpenStatus) {
    return { label: "Status", action: "status" };
  }

  // Provider/andre: chat hvis muligt
  if (P.canOpenChat) return { label: "Chat", action: "chat" };

  // fallback
  if (hasLocation) return { label: "Rute", action: "route" };
  return { label: "OK", action: "back" };
}
