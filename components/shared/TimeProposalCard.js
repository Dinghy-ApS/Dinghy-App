// components/shared/TimeProposalCard.js
// Handles the time-proposal flow: propose → accept/reject → confirmed.
// Embedded inside FlowStatusCard when flow_step = 'awaiting_time'.

import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";

const PRIMARY = "#0a84ff";
const TEXT    = "#0f1f2a";
const MUTED   = "#6B7280";
const GREEN   = "#16A34A";
const GREEN_BG  = "#ECFDF5";
const GREEN_BORDER = "#BBF7D0";
const BORDER  = "#e6eef4";

const DAYS    = ["søndag","mandag","tirsdag","onsdag","torsdag","fredag","lørdag"];
const MONTHS  = ["januar","februar","marts","april","maj","juni","juli","august",
                 "september","oktober","november","december"];

function formatDanishDateTime(value) {
  if (!value) return "—";
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return "—";
  const day = DAYS[d.getDay()];
  const mo  = MONTHS[d.getMonth()];
  const h   = String(d.getHours()).padStart(2, "0");
  const m   = String(d.getMinutes()).padStart(2, "0");
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} d. ${d.getDate()}. ${mo} kl. ${h}:${m}`;
}

function defaultPickerDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d;
}

/**
 * Props:
 *  requestId   {string}
 *  isOwner     {boolean}
 *  proposedTime  {string|null}   ISO timestamp from DB
 *  proposedBy    {'mechanic'|'owner'|null}
 *  confirmedTime {string|null}   ISO timestamp from DB
 *  onPropose   {async (requestId, isoTime, proposedBy) => void}
 *  onConfirm   {async (requestId) => void}
 *  onRepropose {async (requestId, isoTime, proposedBy) => void}
 */
export default function TimeProposalCard({
  requestId,
  isOwner,
  proposedTime,
  proposedBy,
  confirmedTime,
  onPropose,
  onConfirm,
  onRepropose,
}) {
  const [pickerDate, setPickerDate]         = useState(defaultPickerDate);
  // androidStep: null = picker closed, "date" = showing date dialog, "time" = showing time dialog
  const [androidStep, setAndroidStep]       = useState(null);
  const [showIosPicker, setShowIosPicker]   = useState(false);
  const [busy, setBusy]                     = useState(false);
  const [reproPicking, setReproPicking]     = useState(false);
  const [reproDate, setReproDate]           = useState(defaultPickerDate);
  const [repAndroidStep, setRepAndroidStep] = useState(null);
  const [showRepIosPicker, setShowRepIosPicker] = useState(false);

  const myRole = isOwner ? "owner" : "mechanic";

  // ── CONFIRMED ─────────────────────────────────────────────────────────────
  if (confirmedTime) {
    return (
      <View style={s.confirmedBox}>
        <View style={s.confirmedRow}>
          <Ionicons name="checkmark-circle" size={20} color={GREEN} />
          <Text style={s.confirmedText}>
            Tidspunkt aftalt: {formatDanishDateTime(confirmedTime)}
          </Text>
        </View>
      </View>
    );
  }

  // ── HELPERS ───────────────────────────────────────────────────────────────
  const callAsync = async (fn) => {
    setBusy(true);
    try { await fn(); }
    finally { setBusy(false); }
  };

  const handlePropose = () =>
    callAsync(() => onPropose?.(requestId, pickerDate.toISOString(), myRole));

  const handleConfirm = () =>
    callAsync(() => onConfirm?.(requestId));

  const handleRepropose = () =>
    callAsync(() => {
      setReproPicking(false);
      setShowRepIosPicker(false);
      return onRepropose?.(requestId, reproDate.toISOString(), myRole);
    });

  // Android date/time picker callbacks
  const onAndroidDateChange = (event, selected) => {
    if (event.type === "dismissed") { setAndroidStep(null); return; }
    const next = selected || pickerDate;
    setPickerDate(next);
    setAndroidStep("time");
  };
  const onAndroidTimeChange = (event, selected) => {
    setAndroidStep(null);
    if (event.type === "dismissed") return;
    if (selected) setPickerDate(selected);
  };
  const onRepAndroidDateChange = (event, selected) => {
    if (event.type === "dismissed") { setRepAndroidStep(null); return; }
    const next = selected || reproDate;
    setReproDate(next);
    setRepAndroidStep("time");
  };
  const onRepAndroidTimeChange = (event, selected) => {
    setRepAndroidStep(null);
    if (event.type === "dismissed") return;
    if (selected) setReproDate(selected);
  };

  const openProposePickerAndroid = () => setAndroidStep("date");
  const openReproposePickerAndroid = () => setRepAndroidStep("date");

  // ── STATE A — no proposal yet ─────────────────────────────────────────────
  if (!proposedTime) {
    if (!isOwner) {
      // Mechanic: show picker + propose button
      return (
        <View style={s.wrap}>
          <Text style={s.hint}>Vælg et tidspunkt der passer dig</Text>

          {Platform.OS === "ios" ? (
            <>
              <TouchableOpacity
                style={s.togglePickerBtn}
                onPress={() => setShowIosPicker(v => !v)}
                activeOpacity={0.85}
              >
                <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                <Text style={s.togglePickerBtnText}>
                  {showIosPicker ? "Luk kalender" : formatDanishDateTime(pickerDate)}
                </Text>
              </TouchableOpacity>

              {showIosPicker && (
                <View style={s.iosPickerWrap}>
                  <DateTimePicker
                    value={pickerDate}
                    mode="datetime"
                    display="inline"
                    minimumDate={new Date()}
                    onChange={(_, d) => { if (d) setPickerDate(d); }}
                    locale="da-DK"
                    themeVariant="light"
                  />
                </View>
              )}
            </>
          ) : (
            <>
              <TouchableOpacity
                style={s.togglePickerBtn}
                onPress={openProposePickerAndroid}
                activeOpacity={0.85}
              >
                <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                <Text style={s.togglePickerBtnText}>{formatDanishDateTime(pickerDate)}</Text>
              </TouchableOpacity>

              {androidStep === "date" && (
                <DateTimePicker
                  value={pickerDate}
                  mode="date"
                  display="default"
                  minimumDate={new Date()}
                  onChange={onAndroidDateChange}
                />
              )}
              {androidStep === "time" && (
                <DateTimePicker
                  value={pickerDate}
                  mode="time"
                  display="default"
                  onChange={onAndroidTimeChange}
                  is24Hour
                />
              )}
            </>
          )}

          <TouchableOpacity
            style={[s.proposeBtn, busy && s.disabled]}
            onPress={handlePropose}
            disabled={busy}
            activeOpacity={0.88}
          >
            {busy
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={s.proposeBtnText}>Foreslå tidspunkt</Text>}
          </TouchableOpacity>
        </View>
      );
    }

    // Owner: waiting
    return (
      <View style={s.waitingBox}>
        <Ionicons name="time-outline" size={16} color={MUTED} />
        <Text style={s.waitingText}>Afventer tidspunkt fra mekanikeren</Text>
      </View>
    );
  }

  // ── STATE B — proposal pending ────────────────────────────────────────────
  const iProposed = proposedBy === myRole;
  const formattedProposed = formatDanishDateTime(proposedTime);

  if (iProposed) {
    // I proposed — show my proposal + "Ændr" button
    return (
      <View style={s.wrap}>
        <View style={s.proposedOwnRow}>
          <Ionicons name="time-outline" size={15} color={MUTED} />
          <Text style={s.proposedOwnText}>Du har foreslået {formattedProposed}</Text>
        </View>

        {!reproPicking ? (
          <TouchableOpacity
            style={s.changeBtn}
            onPress={() => { setReproPicking(true); setReproDate(defaultPickerDate()); }}
            activeOpacity={0.85}
          >
            <Text style={s.changeBtnText}>Ændr tidspunkt</Text>
          </TouchableOpacity>
        ) : (
          <>
            <Text style={s.hint}>Vælg et nyt tidspunkt</Text>

            {Platform.OS === "ios" ? (
              <>
                <TouchableOpacity
                  style={s.togglePickerBtn}
                  onPress={() => setShowRepIosPicker(v => !v)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                  <Text style={s.togglePickerBtnText}>
                    {showRepIosPicker ? "Luk kalender" : formatDanishDateTime(reproDate)}
                  </Text>
                </TouchableOpacity>
                {showRepIosPicker && (
                  <View style={s.iosPickerWrap}>
                    <DateTimePicker
                      value={reproDate}
                      mode="datetime"
                      display="inline"
                      minimumDate={new Date()}
                      onChange={(_, d) => { if (d) setReproDate(d); }}
                      locale="da-DK"
                      themeVariant="light"
                    />
                  </View>
                )}
              </>
            ) : (
              <>
                <TouchableOpacity
                  style={s.togglePickerBtn}
                  onPress={openReproposePickerAndroid}
                  activeOpacity={0.85}
                >
                  <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                  <Text style={s.togglePickerBtnText}>{formatDanishDateTime(reproDate)}</Text>
                </TouchableOpacity>
                {repAndroidStep === "date" && (
                  <DateTimePicker
                    value={reproDate}
                    mode="date"
                    display="default"
                    minimumDate={new Date()}
                    onChange={onRepAndroidDateChange}
                  />
                )}
                {repAndroidStep === "time" && (
                  <DateTimePicker
                    value={reproDate}
                    mode="time"
                    display="default"
                    onChange={onRepAndroidTimeChange}
                    is24Hour
                  />
                )}
              </>
            )}

            <View style={s.reproposeActions}>
              <TouchableOpacity
                style={[s.proposeBtn, busy && s.disabled]}
                onPress={handleRepropose}
                disabled={busy}
                activeOpacity={0.88}
              >
                {busy
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={s.proposeBtnText}>Send nyt forslag</Text>}
              </TouchableOpacity>
              <TouchableOpacity
                style={s.cancelBtn}
                onPress={() => setReproPicking(false)}
                disabled={busy}
                activeOpacity={0.85}
              >
                <Text style={s.cancelBtnText}>Fortryd</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    );
  }

  // Other party proposed — I can accept or counter-propose
  const proposerLabel = proposedBy === "mechanic" ? "Mekanikeren" : "Bådejeren";

  return (
    <View style={s.wrap}>
      <View style={s.incomingBox}>
        <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
        <Text style={s.incomingText}>
          {proposerLabel} foreslår {formattedProposed}
        </Text>
      </View>

      {!reproPicking ? (
        <View style={s.acceptRejectRow}>
          <TouchableOpacity
            style={[s.acceptBtn, busy && s.disabled]}
            onPress={handleConfirm}
            disabled={busy}
            activeOpacity={0.88}
          >
            {busy
              ? <ActivityIndicator color="#fff" size="small" />
              : <Text style={s.acceptBtnText}>Accepter tidspunkt</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={[s.rejectBtn, busy && s.disabled]}
            onPress={() => { setReproPicking(true); setReproDate(defaultPickerDate()); }}
            disabled={busy}
            activeOpacity={0.88}
          >
            <Text style={s.rejectBtnText}>Foreslå andet tidspunkt</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <Text style={s.hint}>Vælg et tidspunkt der passer dig bedre</Text>

          {Platform.OS === "ios" ? (
            <>
              <TouchableOpacity
                style={s.togglePickerBtn}
                onPress={() => setShowRepIosPicker(v => !v)}
                activeOpacity={0.85}
              >
                <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                <Text style={s.togglePickerBtnText}>
                  {showRepIosPicker ? "Luk kalender" : formatDanishDateTime(reproDate)}
                </Text>
              </TouchableOpacity>
              {showRepIosPicker && (
                <View style={s.iosPickerWrap}>
                  <DateTimePicker
                    value={reproDate}
                    mode="datetime"
                    display="inline"
                    minimumDate={new Date()}
                    onChange={(_, d) => { if (d) setReproDate(d); }}
                    locale="da-DK"
                    themeVariant="light"
                  />
                </View>
              )}
            </>
          ) : (
            <>
              <TouchableOpacity
                style={s.togglePickerBtn}
                onPress={openReproposePickerAndroid}
                activeOpacity={0.85}
              >
                <Ionicons name="calendar-outline" size={15} color={PRIMARY} />
                <Text style={s.togglePickerBtnText}>{formatDanishDateTime(reproDate)}</Text>
              </TouchableOpacity>
              {repAndroidStep === "date" && (
                <DateTimePicker
                  value={reproDate}
                  mode="date"
                  display="default"
                  minimumDate={new Date()}
                  onChange={onRepAndroidDateChange}
                />
              )}
              {repAndroidStep === "time" && (
                <DateTimePicker
                  value={reproDate}
                  mode="time"
                  display="default"
                  onChange={onRepAndroidTimeChange}
                  is24Hour
                />
              )}
            </>
          )}

          <View style={s.reproposeActions}>
            <TouchableOpacity
              style={[s.proposeBtn, busy && s.disabled]}
              onPress={handleRepropose}
              disabled={busy}
              activeOpacity={0.88}
            >
              {busy
                ? <ActivityIndicator color="#fff" size="small" />
                : <Text style={s.proposeBtnText}>Send forslag</Text>}
            </TouchableOpacity>
            <TouchableOpacity
              style={s.cancelBtn}
              onPress={() => setReproPicking(false)}
              disabled={busy}
              activeOpacity={0.85}
            >
              <Text style={s.cancelBtnText}>Fortryd</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 10 },

  hint: {
    fontSize: 13,
    color: MUTED,
    fontWeight: "600",
  },

  // Confirmed state
  confirmedBox: {
    borderWidth: 1,
    borderColor: GREEN_BORDER,
    backgroundColor: GREEN_BG,
    borderRadius: 12,
    padding: 12,
  },
  confirmedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  confirmedText: {
    flex: 1,
    color: "#065F46",
    fontWeight: "800",
    fontSize: 13,
    lineHeight: 18,
  },

  // Waiting (owner, no proposal)
  waitingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 12,
  },
  waitingText: {
    flex: 1,
    color: MUTED,
    fontWeight: "700",
    fontSize: 13,
  },

  // Own proposal (I proposed)
  proposedOwnRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 12,
  },
  proposedOwnText: {
    flex: 1,
    color: TEXT,
    fontWeight: "700",
    fontSize: 13,
  },

  // Incoming proposal
  incomingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 12,
    padding: 12,
  },
  incomingText: {
    flex: 1,
    color: "#1E40AF",
    fontWeight: "800",
    fontSize: 13,
    lineHeight: 18,
  },

  // iOS picker
  iosPickerWrap: {
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#fff",
  },

  // Toggle picker button
  togglePickerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignSelf: "flex-start",
  },
  togglePickerBtnText: {
    color: PRIMARY,
    fontWeight: "800",
    fontSize: 13,
  },

  // Propose button (blue)
  proposeBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  proposeBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 14,
  },

  // Accept button (green)
  acceptBtn: {
    flex: 1,
    backgroundColor: GREEN,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  acceptBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 13,
  },

  // Reject / counter button (outlined)
  rejectBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: "#FECACA",
    backgroundColor: "#FFF1F2",
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  rejectBtnText: {
    color: "#9F1239",
    fontWeight: "900",
    fontSize: 13,
  },

  acceptRejectRow: {
    flexDirection: "row",
    gap: 10,
  },

  // Repropose flow actions
  reproposeActions: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  changeBtn: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#F9FAFB",
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignSelf: "flex-start",
  },
  changeBtnText: {
    color: TEXT,
    fontWeight: "800",
    fontSize: 13,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  cancelBtnText: {
    color: MUTED,
    fontWeight: "800",
    fontSize: 13,
  },

  disabled: { opacity: 0.6 },
});
