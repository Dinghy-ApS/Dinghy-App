// components/mechanics/requests/requestsfeed/JobsSearchModal.js
import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Keyboard,
} from "react-native";

import styles from "../../../../styles/mechanics/requests/requestsfeed/jobsFeedStyles";

const ROOT_ICON = {
  engine: "🛠️",
  electrical: "⚡️",
  hull: "🧽",
  rigging: "⛵️",
  winter: "❄️",
  plumbing: "🚰",
  nav: "📟",
  cleaning: "🧼",
  misc: "🧰",
};

const DEFAULTS = {
  where: "",
  flexOnly: false,
  deadlineYmd: "",
  rootIds: [],
};

function toggleInArray(arr, value) {
  const s = new Set(Array.isArray(arr) ? arr : []);
  if (s.has(value)) s.delete(value);
  else s.add(value);
  return Array.from(s);
}

export default function JobsSearchModal({
  visible,
  value,
  onClose,
  onApply,
  onClear,
  suggestedPlaces = [],
  rootLabels = {},
}) {
  const [draft, setDraft] = useState(DEFAULTS);
  const [dateOpen, setDateOpen] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraft({ ...DEFAULTS, ...(value || {}) });
      setDateOpen(false);
    }
  }, [visible, value]);

  const rootOptions = useMemo(() => {
    const ids = Object.keys(rootLabels || {});
    const unique = Array.from(new Set(ids));
    unique.sort((a, b) => String(rootLabels[a]).localeCompare(String(rootLabels[b]), "da"));
    return unique.map((id) => ({
      id,
      label: rootLabels[id] || id,
      icon: ROOT_ICON[id] || "🧰",
    }));
  }, [rootLabels]);

  const summaryWhere = draft.where?.trim() ? draft.where.trim() : "Hvor som helst";
  const summaryWhen = draft.flexOnly
    ? "Fleksibel"
    : draft.deadlineYmd?.trim()
    ? draft.deadlineYmd.trim()
    : "Når som helst";
  const summaryTypes =
    Array.isArray(draft.rootIds) && draft.rootIds.length > 0
      ? `${draft.rootIds.length} typer`
      : "Alle opgaver";

  const resetDraft = () => setDraft(DEFAULTS);

  return (
    <Modal
      visible={!!visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.modalOverlay} onPress={onClose} />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.modalWrap}
      >
        <View style={styles.modalSheet}>
          {/* Top bar */}
          <View style={styles.modalTopBar}>
            <View style={{ flex: 1 }} />
            <TouchableOpacity
              onPress={onClose}
              style={styles.modalCloseBtn}
              activeOpacity={0.85}
            >
              <Text style={styles.modalCloseText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Summary header (Airbnb-ish) */}
          <View style={styles.modalSummary}>
            <Text style={styles.modalSummaryTitle}>Søg</Text>
            <Text style={styles.modalSummarySub} numberOfLines={1}>
              {summaryWhere} • {summaryWhen} • {summaryTypes}
            </Text>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* WHERE */}
            <View style={styles.modalCard}>
              <Text style={styles.modalCardTitle}>Hvor?</Text>

              <View style={styles.modalInputRow}>
                <Text style={styles.modalInputIcon}>🔎</Text>
                <TextInput
                  value={draft.where}
                  onChangeText={(t) => setDraft((p) => ({ ...p, where: t }))}
                  placeholder="Søg destinationer / områder"
                  placeholderTextColor="#9CA3AF"
                  style={styles.modalInput}
                  returnKeyType="search"
                  onSubmitEditing={Keyboard.dismiss}
                />
                {!!draft.where?.trim() && (
                  <TouchableOpacity
                    onPress={() => setDraft((p) => ({ ...p, where: "" }))}
                    style={styles.modalMiniClear}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.modalMiniClearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>

              {!!suggestedPlaces?.length && (
                <View style={styles.modalSuggestBlock}>
                  <Text style={styles.modalSuggestTitle}>Foreslåede destinationer</Text>

                  {/* “I nærheden” */}
                  <TouchableOpacity
                    style={styles.modalSuggestRow}
                    activeOpacity={0.85}
                    onPress={() => setDraft((p) => ({ ...p, where: "" }))}
                  >
                    <View style={styles.modalSuggestIconBox}>
                      <Text style={styles.modalSuggestIcon}>📍</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modalSuggestMain}>I nærheden</Text>
                      <Text style={styles.modalSuggestSub}>Bruger din radius fra filtre</Text>
                    </View>
                  </TouchableOpacity>

                  {suggestedPlaces.slice(0, 5).map((label) => (
                    <TouchableOpacity
                      key={label}
                      style={styles.modalSuggestRow}
                      activeOpacity={0.85}
                      onPress={() => setDraft((p) => ({ ...p, where: label }))}
                    >
                      <View style={styles.modalSuggestIconBox}>
                        <Text style={styles.modalSuggestIcon}>🏙️</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.modalSuggestMain}>{label}</Text>
                        <Text style={styles.modalSuggestSub}>Populært område</Text>
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* WHEN */}
            <View style={styles.modalCard}>
              <View style={styles.modalCardHeaderRow}>
                <Text style={styles.modalCardTitle}>Hvornår?</Text>
                <TouchableOpacity
                  onPress={() => setDateOpen((v) => !v)}
                  activeOpacity={0.85}
                  style={styles.modalLinkBtn}
                >
                  <Text style={styles.modalLinkBtnText}>
                    {dateOpen ? "Skjul" : "Tilføj dato"}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalChipRow}>
                <TouchableOpacity
                  onPress={() => setDraft((p) => ({ ...p, flexOnly: !p.flexOnly, deadlineYmd: "" }))}
                  style={[styles.modalChip, draft.flexOnly && styles.modalChipOn]}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.modalChipText, draft.flexOnly && styles.modalChipTextOn]}>
                    Fleksibel
                  </Text>
                </TouchableOpacity>
              </View>

              {dateOpen && (
                <View style={styles.modalInputRow}>
                  <Text style={styles.modalInputIcon}>📅</Text>
                  <TextInput
                    value={draft.deadlineYmd}
                    onChangeText={(t) => setDraft((p) => ({ ...p, deadlineYmd: t, flexOnly: false }))}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#9CA3AF"
                    style={styles.modalInput}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="numbers-and-punctuation"
                    maxLength={10}
                  />
                  {!!draft.deadlineYmd?.trim() && (
                    <TouchableOpacity
                      onPress={() => setDraft((p) => ({ ...p, deadlineYmd: "" }))}
                      style={styles.modalMiniClear}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.modalMiniClearText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              <Text style={styles.modalHint}>
                Tip: “Fleksibel” matcher opgaver uden fast dato. Dato matcher præcist YYYY-MM-DD.
              </Text>
            </View>

            {/* TYPES */}
            <View style={styles.modalCard}>
              <Text style={styles.modalCardTitle}>Hvilke opgaver?</Text>

              <View style={styles.modalTypesGrid}>
                {rootOptions.map((r) => {
                  const on = (draft.rootIds || []).includes(r.id);
                  return (
                    <TouchableOpacity
                      key={r.id}
                      onPress={() => setDraft((p) => ({ ...p, rootIds: toggleInArray(p.rootIds, r.id) }))}
                      style={[styles.modalTypePill, on && styles.modalTypePillOn]}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.modalTypeIcon}>{r.icon}</Text>
                      <Text style={[styles.modalTypeText, on && styles.modalTypeTextOn]}>
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {!!draft.rootIds?.length && (
                <TouchableOpacity
                  style={styles.modalSmallGhost}
                  activeOpacity={0.85}
                  onPress={() => setDraft((p) => ({ ...p, rootIds: [] }))}
                >
                  <Text style={styles.modalSmallGhostText}>Ryd typer</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={{ height: 90 }} />
          </ScrollView>

          {/* Bottom bar */}
          <View style={styles.modalBottomBar}>
            <TouchableOpacity
              onPress={() => {
                resetDraft();
                onClear?.();
              }}
              activeOpacity={0.85}
              style={styles.modalClearBtn}
            >
              <Text style={styles.modalClearText}>Ryd alle</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => onApply?.(draft)}
              activeOpacity={0.9}
              style={styles.modalApplyBtn}
            >
              <Text style={styles.modalApplyText}>Søg</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
