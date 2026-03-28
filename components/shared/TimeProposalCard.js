import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { ownerTransports } from "../../constants/transportModes";

const PRIMARY = "#0a84ff";
const TEXT = "#0f1f2a";
const MUTED = "#6B7280";
const BORDER = "#e6eef4";
const SURFACE = "#F8FBFF";
const SUBTLE = "#F9FAFB";
const SUCCESS = "#16A34A";
const SUCCESS_BG = "#ECFDF5";
const SUCCESS_BORDER = "#BBF7D0";
const DANGER = "#DC2626";
const DANGER_BG = "#FEF2F2";

const DAY_NAMES = ["søndag", "mandag", "tirsdag", "onsdag", "torsdag", "fredag", "lørdag"];
const MONTH_NAMES = [
  "januar",
  "februar",
  "marts",
  "april",
  "maj",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "december",
];

function toSafeDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? new Date(value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getDefaultProposalDate(value, deadlineAt) {
  const existing = toSafeDate(value);
  if (existing) return existing;

  const deadline = toSafeDate(deadlineAt);
  if (deadline && deadline > new Date()) {
    const d = new Date(deadline);
    d.setHours(10, 0, 0, 0);
    return d;
  }

  // Fleksibel eller overskredet deadline → 1 måned frem
  const next = new Date();
  next.setMonth(next.getMonth() + 1);
  next.setHours(10, 0, 0, 0);
  return next;
}

function formatProposalDateTime(value) {
  const date = toSafeDate(value);
  if (!date) return "—";

  const weekday = DAY_NAMES[date.getDay()] || "";
  const month = MONTH_NAMES[date.getMonth()] || "";
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} d. ${date.getDate()}. ${month} kl. ${hours}:${minutes}`;
}

function mergeDateAndTime(baseDate, pickedTime) {
  const base = toSafeDate(baseDate) || getDefaultProposalDate();
  const time = toSafeDate(pickedTime) || base;

  const merged = new Date(base);
  merged.setHours(time.getHours(), time.getMinutes(), 0, 0);
  return merged;
}

function ProposalPicker({
  value,
  iosVisible,
  androidStep,
  onToggleIos,
  onOpenAndroid,
  onIosChange,
  onAndroidDateChange,
  onAndroidTimeChange,
}) {
  return (
    <>
      <TouchableOpacity style={s.pickerButton} onPress={Platform.OS === "ios" ? onToggleIos : onOpenAndroid} activeOpacity={0.9}>
        <Ionicons name="calendar-outline" size={16} color={PRIMARY} />
        <Text style={s.pickerButtonText}>
          {Platform.OS === "ios" && iosVisible ? "Luk kalender" : formatProposalDateTime(value)}
        </Text>
      </TouchableOpacity>

      {Platform.OS === "ios" ? (
        iosVisible ? (
          <View style={s.iosPickerWrap}>
            <DateTimePicker
              value={value}
              mode="datetime"
              display="inline"
              minimumDate={new Date()}
              locale="da-DK"
              themeVariant="light"
              onChange={onIosChange}
            />
          </View>
        ) : null
      ) : (
        <>
          {androidStep === "date" ? (
            <DateTimePicker
              value={value}
              mode="date"
              display="default"
              minimumDate={new Date()}
              locale="da-DK"
              onChange={onAndroidDateChange}
            />
          ) : null}
          {androidStep === "time" ? (
            <DateTimePicker
              value={value}
              mode="time"
              display="default"
              is24Hour
              locale="da-DK"
              onChange={onAndroidTimeChange}
            />
          ) : null}
        </>
      )}
    </>
  );
}

export default function TimeProposalCard({
  proposedTime,
  proposedBy,
  confirmedTime,
  isOwner,
  transportMode,
  deadlineAt,
  onPropose,
  onConfirm,
  onRepropose,
  disabled = false,
}) {
  const myRole = isOwner ? "owner" : "mechanic";
  const iProposed = proposedBy === myRole;
  // Bådejeren initierer ved dropoff/sailing (de afleverer), mekanikeren ved pickup/onsite
  const initiatorRole = ownerTransports(transportMode) ? "owner" : "mechanic";
  const formattedProposedTime = useMemo(() => formatProposalDateTime(proposedTime), [proposedTime]);
  const [draftTime, setDraftTime] = useState(() => getDefaultProposalDate(proposedTime || confirmedTime, deadlineAt));
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [iosPickerVisible, setIosPickerVisible] = useState(false);
  const [androidStep, setAndroidStep] = useState(null);

  useEffect(() => {
    setDraftTime(getDefaultProposalDate(proposedTime || confirmedTime, deadlineAt));
    setEditing(false);
    setIosPickerVisible(false);
    setAndroidStep(null);
  }, [proposedTime, confirmedTime, deadlineAt]);

  const isBusy = disabled || submitting;

  const startEditing = (value) => {
    setDraftTime(getDefaultProposalDate(value || proposedTime, deadlineAt));
    setEditing(true);
    setIosPickerVisible(Platform.OS === "ios");
    setAndroidStep(null);
  };

  const stopEditing = () => {
    setEditing(false);
    setIosPickerVisible(false);
    setAndroidStep(null);
    setDraftTime(getDefaultProposalDate(proposedTime || confirmedTime, deadlineAt));
  };

  const runAction = async (fn) => {
    if (!fn || isBusy) return;
    setSubmitting(true);
    try {
      await fn();
    } finally {
      setSubmitting(false);
    }
  };

  const handleIosChange = (_event, nextValue) => {
    if (nextValue) setDraftTime(nextValue);
  };

  const handleAndroidDateChange = (event, nextValue) => {
    if (event.type === "dismissed") {
      setAndroidStep(null);
      return;
    }

    if (nextValue) {
      const current = toSafeDate(draftTime) || getDefaultProposalDate();
      const merged = new Date(current);
      merged.setFullYear(nextValue.getFullYear(), nextValue.getMonth(), nextValue.getDate());
      setDraftTime(merged);
    }

    setAndroidStep("time");
  };

  const handleAndroidTimeChange = (event, nextValue) => {
    setAndroidStep(null);
    if (event.type === "dismissed") return;
    if (nextValue) setDraftTime((current) => mergeDateAndTime(current, nextValue));
  };

  const handleSubmitProposal = async () => {
    const action = proposedTime ? onRepropose : onPropose;
    await runAction(async () => {
      await action?.(draftTime.toISOString(), myRole);
      stopEditing();
    });
  };

  const handleConfirm = async () => {
    await runAction(async () => {
      await onConfirm?.();
    });
  };

  if (confirmedTime) {
    return (
      <View style={s.confirmedBox}>
        <View style={s.inlineRow}>
          <Ionicons name="checkmark-circle" size={20} color={SUCCESS} />
          <Text style={s.confirmedText}>Tidspunkt aftalt: {formatProposalDateTime(confirmedTime)}</Text>
        </View>
      </View>
    );
  }

  if (!proposedTime) {
    const iInitiate = myRole === initiatorRole;
    const otherLabel = initiatorRole === "mechanic" ? "mekanikeren" : "bådejeren";

    if (!iInitiate) {
      return (
        <View style={s.stack}>
          <Text style={s.caption}>Afventer tidspunkt fra {otherLabel}</Text>
          <View style={s.infoBox}>
            <Ionicons name="time-outline" size={16} color={MUTED} />
            <Text style={s.infoText}>{otherLabel.charAt(0).toUpperCase() + otherLabel.slice(1)} vælger først et tidspunkt, som du derefter kan bekræfte eller ændre.</Text>
          </View>
        </View>
      );
    }

    return (
      <View style={s.stack}>
        <Text style={s.caption}>Vælg et tidspunkt der passer dig</Text>
        <ProposalPicker
          value={draftTime}
          iosVisible={iosPickerVisible}
          androidStep={androidStep}
          onToggleIos={() => setIosPickerVisible((current) => !current)}
          onOpenAndroid={() => setAndroidStep("date")}
          onIosChange={handleIosChange}
          onAndroidDateChange={handleAndroidDateChange}
          onAndroidTimeChange={handleAndroidTimeChange}
        />
        <TouchableOpacity
          style={[s.primaryButton, isBusy && s.disabledButton]}
          onPress={handleSubmitProposal}
          disabled={isBusy}
          activeOpacity={0.9}
        >
          {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.primaryButtonText}>Foreslå tidspunkt</Text>}
        </TouchableOpacity>
      </View>
    );
  }

  if (iProposed && !editing) {
    return (
      <View style={s.stack}>
        <View style={s.infoBox}>
          <Ionicons name="time-outline" size={16} color={MUTED} />
          <Text style={s.infoText}>Du har foreslået {formattedProposedTime}</Text>
        </View>
        <TouchableOpacity
          style={[s.secondaryButton, isBusy && s.disabledButton]}
          onPress={() => startEditing(proposedTime)}
          disabled={isBusy}
          activeOpacity={0.9}
        >
          <Text style={s.secondaryButtonText}>Ændr tidspunkt</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!iProposed && !editing) {
    const proposerLabel = proposedBy === "mechanic" ? "Mekanikeren" : "Bådejeren";

    return (
      <View style={s.stack}>
        <View style={s.incomingBox}>
          <Ionicons name="calendar-outline" size={16} color={PRIMARY} />
          <Text style={s.incomingText}>{proposerLabel} foreslår {formattedProposedTime}</Text>
        </View>
        <View style={s.actionsRow}>
          <TouchableOpacity
            style={[s.acceptButton, isBusy && s.disabledButton]}
            onPress={handleConfirm}
            disabled={isBusy}
            activeOpacity={0.9}
          >
            {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.acceptButtonText}>Accepter tidspunkt</Text>}
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.rejectButton, isBusy && s.disabledButton]}
            onPress={() => startEditing(proposedTime)}
            disabled={isBusy}
            activeOpacity={0.9}
          >
            <Text style={s.rejectButtonText}>Foreslå andet tidspunkt</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={s.stack}>
      <Text style={s.caption}>{iProposed ? "Vælg et nyt tidspunkt" : "Vælg et tidspunkt der passer dig bedre"}</Text>
      <ProposalPicker
        value={draftTime}
        iosVisible={iosPickerVisible}
        androidStep={androidStep}
        onToggleIos={() => setIosPickerVisible((current) => !current)}
        onOpenAndroid={() => setAndroidStep("date")}
        onIosChange={handleIosChange}
        onAndroidDateChange={handleAndroidDateChange}
        onAndroidTimeChange={handleAndroidTimeChange}
      />
      <View style={s.actionsRow}>
        <TouchableOpacity
          style={[s.primaryButton, isBusy && s.disabledButton]}
          onPress={handleSubmitProposal}
          disabled={isBusy}
          activeOpacity={0.9}
        >
          {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={s.primaryButtonText}>Send nyt forslag</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.secondaryButton, isBusy && s.disabledButton]}
          onPress={stopEditing}
          disabled={isBusy}
          activeOpacity={0.9}
        >
          <Text style={s.secondaryButtonText}>Fortryd</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stack: {
    gap: 10,
  },
  caption: {
    color: MUTED,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    backgroundColor: SUBTLE,
    padding: 12,
  },
  infoText: {
    flex: 1,
    color: TEXT,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
  },
  incomingBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
    backgroundColor: SURFACE,
    padding: 12,
  },
  incomingText: {
    flex: 1,
    color: TEXT,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
  },
  confirmedBox: {
    borderWidth: 1,
    borderColor: SUCCESS_BORDER,
    borderRadius: 12,
    backgroundColor: SUCCESS_BG,
    padding: 12,
  },
  confirmedText: {
    flex: 1,
    color: "#065F46",
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
  },
  pickerButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    backgroundColor: "#fff",
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  pickerButtonText: {
    flex: 1,
    color: TEXT,
    fontSize: 14,
    fontWeight: "800",
  },
  iosPickerWrap: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 16,
    backgroundColor: "#fff",
    overflow: "hidden",
    paddingTop: 4,
  },
  actionsRow: {
    gap: 10,
  },
  primaryButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: PRIMARY,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  secondaryButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 12,
    backgroundColor: SUBTLE,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: TEXT,
    fontSize: 14,
    fontWeight: "800",
  },
  acceptButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: SUCCESS,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  acceptButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "900",
  },
  rejectButton: {
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 12,
    backgroundColor: DANGER_BG,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rejectButtonText: {
    color: DANGER,
    fontSize: 14,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.65,
  },
});
