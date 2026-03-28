// components/shared/FlowStatusCard.js
// Shows the current flow step, progress, next action, and a CTA for mechanic steps.
// Does NOT include "Betal nu" or "Dokumentér & afslut" — those live in the sticky bar.

import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
  FLOW_STEP_LABELS,
  FLOW_STEPS,
  OWNER_NEXT_ACTION,
  MECHANIC_NEXT_ACTION,
  getMechanicCtaForStep,
  getStepProgress,
} from "../../constants/flowSteps";
import TimeProposalCard from "./TimeProposalCard";

const PRIMARY   = "#0a84ff";
const TEXT      = "#0f1f2a";
const MUTED     = "#6B7280";
const BORDER    = "#e6eef4";
const BG_CARD   = "#F8FBFF";
const TRACK_BG  = "#DBEAFE";
const FILL_CLR  = PRIMARY;

const GREEN = "#16A34A";

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(Math.round(Number(n)))
    : "—";

/**
 * Props:
 *  requestId     {string}   — ID of the service_request
 *  transportMode {string}   — 'pickup' | 'onsite' | 'dropoff' | 'sailing'
 *  flowStep      {string}   — current flow_step value from DB
 *  isOwner       {boolean}  — true = boat owner view, false = mechanic view
 *  onStepComplete{function} — async (requestId, targetStep) => void
 *  onPayNow      {function} — () => void  — called when owner taps "Betal"
 *  acceptedPrice {number}   — agreed price in DKK major units
 */
export default function FlowStatusCard({
  requestId,
  transportMode,
  flowStep,
  isOwner,
  onStepComplete,
  proposedTime,
  proposedBy,
  confirmedTime,
  deadlineAt,
  onPropose,
  onConfirm,
  onRepropose,
  actionsDisabled = false,
  onPayNow,
  acceptedPrice,
}) {
  const [advancing, setAdvancing] = useState(false);

  const mode = transportMode || "pickup";
  const step = flowStep || "awaiting_time";
  const showsTimeProposalCard =
    step === FLOW_STEPS.AWAITING_TIME ||
    (step === FLOW_STEPS.TIME_CONFIRMED && !!confirmedTime);

  const { current, total, percent } = getStepProgress(mode, step);
  const stepLabel  = FLOW_STEP_LABELS[step]  ?? step;
  const nextAction = isOwner
    ? OWNER_NEXT_ACTION[step]
    : MECHANIC_NEXT_ACTION[step];

  const mechanicCta = !isOwner ? getMechanicCtaForStep(mode, step) : null;

  const handleAdvance = async () => {
    if (!mechanicCta || !onStepComplete || advancing || actionsDisabled) return;
    setAdvancing(true);
    try {
      await onStepComplete(requestId, mechanicCta.targetStep);
    } finally {
      setAdvancing(false);
    }
  };

  return (
    <View style={s.card}>
      {/* Top row: step label + fraction */}
      <View style={s.topRow}>
        <View style={s.stepLabelRow}>
          <View style={s.stepDot} />
          <Text style={s.stepLabel}>{stepLabel}</Text>
        </View>
        <Text style={s.fraction}>
          {current}/{total}
        </Text>
      </View>

      {/* Progress bar */}
      <View style={s.track}>
        <View style={[s.fill, { width: `${Math.min(100, Math.round(percent * 100))}%` }]} />
      </View>

      {/* Next action text */}
      {!!nextAction && (
        <View style={s.actionRow}>
          <Ionicons name="arrow-forward-circle-outline" size={16} color={PRIMARY} style={s.actionIcon} />
          <Text style={s.actionText}>{nextAction}</Text>
        </View>
      )}

      {showsTimeProposalCard && (
        <TimeProposalCard
          proposedTime={proposedTime}
          proposedBy={proposedBy}
          confirmedTime={confirmedTime}
          isOwner={isOwner}
          transportMode={mode}
          deadlineAt={deadlineAt}
          onPropose={onPropose}
          onConfirm={onConfirm}
          onRepropose={onRepropose}
          disabled={actionsDisabled}
        />
      )}

      {/* Owner payment UI — når opgaven afventer betaling */}
      {isOwner && step === FLOW_STEPS.AWAITING_PAYMENT && (
        <View style={s.paymentBox}>
          <Text style={s.paymentTitle}>Opgaven er færdig — betal for at afslutte</Text>
          {Number.isFinite(Number(acceptedPrice)) && Number(acceptedPrice) > 0 && (
            <Text style={s.paymentAmount}>{DKK(acceptedPrice)}</Text>
          )}
          <Text style={s.paymentSub}>Betaling frigiver dokumentation fra mekanikeren</Text>
          <TouchableOpacity
            style={[s.payBtn, actionsDisabled && s.ctaBtnDisabled]}
            onPress={onPayNow}
            disabled={actionsDisabled}
            activeOpacity={0.88}
          >
            <Text style={s.payBtnText}>
              Betal {Number.isFinite(Number(acceptedPrice)) && Number(acceptedPrice) > 0 ? DKK(acceptedPrice) : ""}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Mechanic CTA button */}
      {!!mechanicCta && (
        <TouchableOpacity
          style={[s.ctaBtn, (advancing || actionsDisabled) && s.ctaBtnDisabled]}
          onPress={handleAdvance}
          disabled={advancing || actionsDisabled}
          activeOpacity={0.88}
        >
          {advancing ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={s.ctaBtnText}>{mechanicCta.label}</Text>
          )}
        </TouchableOpacity>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: BG_CARD,
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: PRIMARY,
    flexShrink: 0,
  },
  stepLabel: {
    fontWeight: "900",
    fontSize: 15,
    color: TEXT,
    flex: 1,
  },
  fraction: {
    fontWeight: "800",
    fontSize: 13,
    color: MUTED,
    marginLeft: 8,
    flexShrink: 0,
  },
  track: {
    height: 6,
    borderRadius: 999,
    backgroundColor: TRACK_BG,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: FILL_CLR,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  actionIcon: {
    marginTop: 1,
    flexShrink: 0,
  },
  actionText: {
    flex: 1,
    color: "#334155",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 18,
  },
  ctaBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  ctaBtnDisabled: {
    opacity: 0.65,
  },
  ctaBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 14,
  },

  // Payment box (owner awaiting_payment)
  paymentBox: {
    borderWidth: 1,
    borderColor: "#BBF7D0",
    backgroundColor: "#F0FDF4",
    borderRadius: 12,
    padding: 14,
    gap: 6,
  },
  paymentTitle: {
    fontWeight: "900",
    fontSize: 15,
    color: "#14532D",
  },
  paymentAmount: {
    fontWeight: "900",
    fontSize: 24,
    color: "#15803D",
  },
  paymentSub: {
    fontSize: 12,
    color: "#166534",
    fontWeight: "600",
  },
  payBtn: {
    backgroundColor: GREEN,
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  payBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
  },
});
