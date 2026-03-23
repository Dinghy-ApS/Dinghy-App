// /components/boatowners/servicebook/OwnerLogRepairScreen.js
import React, { useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useRoute, useNavigation } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import { createManualServiceEntry, suggestNextServiceDate } from "../../../services/servicebook";
import styles, { colors } from "../../../styles/boatowners/servicebook/serviceBookStyles";
import DinghyAlert from "../../../services/DinghyAlert";

const CATEGORIES = [
  { id: "engine",   label: "Motor",      icon: "speedometer-outline" },
  { id: "hull",     label: "Skrog",      icon: "boat-outline" },
  { id: "electrical", label: "El",       icon: "flash-outline" },
  { id: "rigging",  label: "Rig",        icon: "git-branch-outline" },
  { id: "winter",   label: "Vinter",     icon: "snow-outline" },
  { id: "plumbing", label: "Vand & gas", icon: "water-outline" },
  { id: "nav",      label: "Elektronik", icon: "navigate-outline" },
  { id: "cleaning", label: "Rengøring",  icon: "sparkles-outline" },
  { id: "misc",     label: "Diverse",    icon: "construct-outline" },
];

const UNITS = ["stk", "liter", "kg", "m", "set", "par", "ml"];

let _matId = 0;
function newMat() {
  return { _id: ++_matId, product_name: "", brand: "", qty: "", unit: "stk" };
}

function toYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmtDateDisplay(d) {
  return new Intl.DateTimeFormat("da-DK", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

/** ---------- Material row ---------- */
function MaterialRow({ mat, onChange, onRemove, isOnly }) {
  return (
    <View style={matRowWrap}>
      {/* Product name */}
      <View style={{ flex: 1, gap: 8 }}>
        <TextInput
          value={mat.product_name}
          onChangeText={(v) => onChange({ ...mat, product_name: v })}
          placeholder="Produkt / dele-navn *"
          placeholderTextColor={colors.muted}
          style={fieldSm}
          autoCapitalize="sentences"
          maxLength={80}
        />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            value={mat.brand}
            onChangeText={(v) => onChange({ ...mat, brand: v })}
            placeholder="Mærke (valgfri)"
            placeholderTextColor={colors.muted}
            style={[fieldSm, { flex: 1 }]}
            autoCapitalize="words"
            maxLength={40}
          />
          <TextInput
            value={mat.qty}
            onChangeText={(v) => onChange({ ...mat, qty: v })}
            placeholder="Antal"
            placeholderTextColor={colors.muted}
            style={[fieldSm, { width: 56 }]}
            keyboardType="decimal-pad"
          />
          {/* Unit picker (simple cycle) */}
          <Pressable
            onPress={() => {
              const i = UNITS.indexOf(mat.unit);
              onChange({ ...mat, unit: UNITS[(i + 1) % UNITS.length] });
            }}
            style={[fieldSm, { width: 52, alignItems: "center", justifyContent: "center" }]}
          >
            <Text style={{ color: colors.text, fontWeight: "900", fontSize: 13 }}>{mat.unit}</Text>
          </Pressable>
        </View>
      </View>

      {/* Remove button */}
      {!isOnly && (
        <Pressable onPress={onRemove} hitSlop={8} style={{ padding: 6, alignSelf: "flex-start" }}>
          <Ionicons name="close-circle" size={22} color={colors.muted} />
        </Pressable>
      )}
    </View>
  );
}

/** ---------- Screen ---------- */
export default function OwnerLogRepairScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();

  const boatId   = route?.params?.boatId;
  const boatName = route?.params?.boatName || "Båd";

  const [title,          setTitle]          = useState("");
  const [date,           setDate]           = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [category,       setCategory]       = useState("misc");
  const [notes,          setNotes]          = useState("");
  const [amountStr,      setAmountStr]      = useState("");
  const [materials,      setMaterials]      = useState([newMat()]);
  const [showNextDue,    setShowNextDue]    = useState(false);
  const [nextDueDate,    setNextDueDate]    = useState(null); // Date | null
  const [saving,         setSaving]         = useState(false);

  const handleDateChange = useCallback((_event, selected) => {
    if (Platform.OS === "android") setShowDatePicker(false);
    if (selected) setDate(selected);
  }, []);

  const handleNextDueDateChange = useCallback((_event, selected) => {
    if (Platform.OS === "android") setShowNextDue(false);
    if (selected) setNextDueDate(selected);
  }, []);

  const addMaterial = useCallback(() => {
    setMaterials((prev) => [...prev, newMat()]);
  }, []);

  const updateMaterial = useCallback((updated) => {
    setMaterials((prev) => prev.map((m) => (m._id === updated._id ? updated : m)));
  }, []);

  const removeMaterial = useCallback((id) => {
    setMaterials((prev) => prev.filter((m) => m._id !== id));
  }, []);

  const handleSave = useCallback(async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      DinghyAlert.show("Mangler titel", "Skriv hvad der blev lavet.", { type: "danger" });
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.id) throw new Error("Ikke logget ind");

      const amountNum = parseFloat(amountStr.replace(",", ".").replace(/[^\d.]/g, ""));
      const amountMinor = Number.isFinite(amountNum) && amountNum > 0
        ? Math.round(amountNum * 100)
        : null;

      const entry = await createManualServiceEntry({
        boatId,
        ownerId:      user.id,
        title:        trimmedTitle,
        entryDate:    toYMD(date),
        categoryRoot: category,
        workNotes:    notes.trim() || null,
        nextDueDate:  nextDueDate ? toYMD(nextDueDate) : null,
        amountMinor,
        materials:    materials.filter((m) => m.product_name.trim()),
      });

      // Gå tilbage med det samme — AI-forslaget kører i baggrunden
      navigation.goBack();

      // Kun kald OpenAI hvis brugeren ikke selv har sat næste service-dato
      if (!nextDueDate && entry?.id) {
        void suggestNextServiceDate(entry.id);
      }
    } catch (e) {
      console.error(e);
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke gemme.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [boatId, title, date, category, notes, materials, nextDueDate, navigation]);

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
          <Text style={styles.title}>Log reparation</Text>
          <Text style={styles.subtitle}>{boatName}</Text>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── Titel ── */}
          <Text style={fieldLabel}>Hvad blev lavet? *</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="f.eks. Olieskift motor, Anoder skiftet…"
            placeholderTextColor={colors.muted}
            style={[field, { marginBottom: 16 }]}
            autoCapitalize="sentences"
            returnKeyType="next"
            maxLength={120}
          />

          {/* ── Dato ── */}
          <Text style={fieldLabel}>Dato</Text>
          <Pressable
            onPress={() => setShowDatePicker(true)}
            style={[field, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: showDatePicker && Platform.OS === "ios" ? 0 : 16 }]}
          >
            <Text style={{ color: colors.text, fontWeight: "700" }}>{fmtDateDisplay(date)}</Text>
            <Ionicons name="calendar-outline" size={20} color={colors.muted} />
          </Pressable>

          {showDatePicker && (
            <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === "ios" ? "inline" : "default"}
              maximumDate={new Date()}
              onChange={handleDateChange}
              locale="da-DK"
              style={{ marginBottom: 4 }}
            />
          )}
          {showDatePicker && Platform.OS === "ios" && (
            <Pressable onPress={() => setShowDatePicker(false)} style={{ alignSelf: "flex-end", marginBottom: 16 }}>
              <Text style={{ color: colors.primary, fontWeight: "900" }}>OK</Text>
            </Pressable>
          )}

          {/* ── Kategori ── */}
          <Text style={fieldLabel}>Kategori</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
            {CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategory(c.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* ── Pris ── */}
          <Text style={fieldLabel}>Pris (kr) – valgfri</Text>
          <TextInput
            value={amountStr}
            onChangeText={setAmountStr}
            placeholder="f.eks. 1200"
            placeholderTextColor={colors.muted}
            style={[field, { marginBottom: 16 }]}
            keyboardType="decimal-pad"
            returnKeyType="next"
          />

          {/* ── Materialer ── */}
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <Text style={fieldLabel}>Brugte materialer</Text>
            <Pressable onPress={addMaterial} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Ionicons name="add-circle-outline" size={18} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: "900", fontSize: 13 }}>Tilføj</Text>
            </Pressable>
          </View>

          {materials.map((m) => (
            <MaterialRow
              key={m._id}
              mat={m}
              onChange={updateMaterial}
              onRemove={() => removeMaterial(m._id)}
              isOnly={materials.length === 1}
            />
          ))}

          {/* ── Noter ── */}
          <Text style={[fieldLabel, { marginTop: 16 }]}>Beskrivelse / noter – valgfri</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Hvem udførte arbejdet, særlige bemærkninger…"
            placeholderTextColor={colors.muted}
            style={[field, { height: 90, textAlignVertical: "top", marginBottom: 16 }]}
            multiline
            autoCapitalize="sentences"
          />

          {/* ── Næste service ── */}
          <Pressable
            onPress={() => { setShowNextDue((p) => !p); if (!nextDueDate) setNextDueDate(new Date()); }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: showNextDue ? 8 : 24 }}
          >
            <Ionicons
              name={showNextDue ? "chevron-down" : "chevron-forward"}
              size={16}
              color={colors.muted}
            />
            <Text style={{ color: colors.muted, fontWeight: "800" }}>
              {nextDueDate ? `Næste service: ${fmtDateDisplay(nextDueDate)}` : "Tilføj næste service-dato (valgfri)"}
            </Text>
          </Pressable>

          {showNextDue && (
            <>
              <DateTimePicker
                value={nextDueDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "inline" : "default"}
                minimumDate={new Date()}
                onChange={handleNextDueDateChange}
                locale="da-DK"
                style={{ marginBottom: 4 }}
              />
              <View style={{ flexDirection: "row", gap: 12, marginBottom: 24 }}>
                <Pressable
                  onPress={() => setShowNextDue(false)}
                  style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}
                >
                  <Text style={{ fontWeight: "900", color: colors.text }}>OK</Text>
                </Pressable>
                {!!nextDueDate && (
                  <Pressable
                    onPress={() => { setNextDueDate(null); setShowNextDue(false); }}
                    style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 999 }}
                  >
                    <Text style={{ fontWeight: "900", color: colors.muted }}>Fjern</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}

          {/* ── Gem ── */}
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={[styles.ctaBtn, { opacity: saving ? 0.6 : 1 }]}
          >
            <Text style={styles.ctaText}>{saving ? "Gemmer…" : "GEM REPARATION"}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** ---------- Local styles ---------- */
const field = {
  backgroundColor: "#fff",
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 14,
  paddingHorizontal: 14,
  paddingVertical: 13,
  fontSize: 15,
  color: colors.text,
  fontWeight: "700",
};

const fieldSm = {
  backgroundColor: "#fff",
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 10,
  paddingHorizontal: 10,
  paddingVertical: 10,
  fontSize: 14,
  color: colors.text,
  fontWeight: "700",
};

const fieldLabel = {
  fontSize: 13,
  fontWeight: "900",
  color: colors.text,
  marginBottom: 8,
  letterSpacing: 0.3,
};

const matRowWrap = {
  flexDirection: "row",
  gap: 8,
  alignItems: "flex-start",
  backgroundColor: "#fff",
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 14,
  padding: 12,
  marginBottom: 10,
};
