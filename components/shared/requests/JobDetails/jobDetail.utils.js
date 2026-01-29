// components/shared/requests/JobDetails/jobDetail.utils.js

export function getProviderId(job) {
  return job?.acceptedProviderId ?? job?.accepted_provider_id ?? job?.provider_id ?? null;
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

export function derivePermissions(job, role, uid) {
  const status = String(job?.status || "open");
  const providerId = getProviderId(job);

  const isAssignedProvider = Boolean(uid && providerId && String(uid) === String(providerId));
  const isOwner = role === "owner";

  const isOpen = status === "open";
  const isAssigned = status === "assigned" || status === "accepted" || status === "booked";
  const isInProgress = status === "in_progress";
  const isCompleted = status === "completed";

  const canOpenChatAsProvider = isAssignedProvider && (isAssigned || isInProgress || isCompleted);
  const canOpenChatAsOwner = isOwner && !!providerId && (isAssigned || isInProgress || isCompleted);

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
    status,
    isOpen,

    // Provider actions
    canBid: role === "provider" && isOpen && !providerId,

    // start må KUN være muligt når jobbet reelt er tildelt
    canStart: isAssignedProvider && isAssigned && !isInProgress,

    canComplete: isAssignedProvider && isInProgress,
    canCancelAsProvider: isAssignedProvider && (isAssigned || isInProgress),

    // Owner actions
    canViewBids: isOwner,
    canChooseBid: isOwner && isOpen,
    canDeleteRequest: isOwner && isOpen,

    // ✅ NYT
    canEditRequest,

    // Shared
    canOpenChat: canOpenChatAsProvider || canOpenChatAsOwner,
  };
}

/**
 * CTA regler:
 * - Owner åbent job -> "Bud (x)" (scroll til bud)
 * - Provider åbent job -> "Byd"
 * - Assigned provider -> start/complete/chat
 * - ellers fallback: rute/back
 */
export function getPrimaryCta({ P, saving, hasLocation, role, bidsCount = 0 }) {
  if (P.canBid) return { label: saving ? "Sender…" : "Byd", action: "bid" };

  if (role === "owner" && P.canChooseBid) {
    const label = bidsCount > 0 ? `Bud (${bidsCount})` : "Bud";
    return { label, action: "scroll_bids" };
  }

  if (P.canComplete) return { label: saving ? "Åbner…" : "Dokumentér & afslut", action: "complete" };
  if (P.canStart) return { label: saving ? "Starter…" : "Start", action: "start" };
  if (P.canOpenChat) return { label: "Chat", action: "chat" };
  if (hasLocation) return { label: "Rute", action: "route" };

  return { label: "OK", action: "back" };
}
