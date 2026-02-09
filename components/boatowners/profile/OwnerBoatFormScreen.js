// components/boatowners/profile/OwnerBoatFormScreen.js
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
  Modal,
  Pressable,
  Alert,
} from "react-native";
import { supabase } from "../../../supabase";
import { addBoat, getBoat, updateBoat } from "../../../services/boatsService";
import styles from "../../../styles/boatowners/profile/boatFormStyles";

/* ---- helpers ---- */
const toFloatOrZero = (v) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};
const toIntOrNull = (v) => {
  const n = parseInt(String(v ?? "").trim(), 10);
  return Number.isFinite(n) ? n : null;
};

export default function OwnerBoatFormScreen({ navigation, route }) {
  const boatId = route?.params?.boatId || null;
  const isEdit = !!boatId;

  const [ownerId, setOwnerId] = useState(null);

  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [type, setType] = useState("sailboat");
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [draft, setDraft] = useState("");
  const [year, setYear] = useState("");
  const [avgSpeed, setAvgSpeed] = useState("");
  const [fuelConsumption, setFuelConsumption] = useState("");
  const [freeHarbor, setFreeHarbor] = useState(false);

  const [saving, setSaving] = useState(false);
  const [loadingBoat, setLoadingBoat] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        if (!alive) return;
        setOwnerId(data?.user?.id || null);
      } catch {
        if (!alive) return;
        setOwnerId(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // load boat if edit
  useEffect(() => {
    let alive = true;

    (async () => {
      if (!isEdit || !ownerId) return;

      try {
        setLoadingBoat(true);
        const b = await getBoat(ownerId, boatId);
        if (!alive) return;
        if (!b) return;

        setName(b?.name || "");
        setModel(b?.model || "");
        setType(b?.type || "sailboat");
        setLength(b?.length != null ? String(b.length) : "");
        setWidth(b?.width != null ? String(b.width) : "");
        setDraft(b?.draft != null ? String(b.draft) : "");
        setYear(b?.year != null ? String(b.year) : "");
        setAvgSpeed(b?.avg_speed != null ? String(b.avg_speed) : "");
        setFuelConsumption(b?.fuel_consumption != null ? String(b.fuel_consumption) : "");
        setFreeHarbor(!!b?.free_harbor);
      } catch (e) {
        Alert.alert("Fejl", e?.message || "Kunne ikke hente båden.");
      } finally {
        if (alive) setLoadingBoat(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [isEdit, ownerId, boatId]);

  const title = isEdit ? "Redigér båd" : "Tilføj en båd";

  const payload = useMemo(
    () => ({
      name: name.trim(),
      model: model.trim() || null,
      type: type || "sailboat",
      length: toFloatOrZero(length),
      width: toFloatOrZero(width),
      draft: toFloatOrZero(draft),
      year: toIntOrNull(year),
      avg_speed: toFloatOrZero(avgSpeed),
      fuel_consumption: toFloatOrZero(fuelConsumption),
      free_harbor: !!freeHarbor,
    }),
    [name, model, type, length, width, draft, year, avgSpeed, fuelConsumption, freeHarbor]
  );

  const resetForm = () => {
    setName("");
    setModel("");
    setType("sailboat");
    setLength("");
    setWidth("");
    setDraft("");
    setYear("");
    setAvgSpeed("");
    setFuelConsumption("");
    setFreeHarbor(false);
  };

  const handleSave = async () => {
    if (!payload.name) return;

    try {
      setSaving(true);
      if (!ownerId) throw new Error("Ikke logget ind.");

      if (isEdit) {
        await updateBoat(ownerId, boatId, payload);
      } else {
        await addBoat(ownerId, payload);
      }

      setSuccessVisible(true);
    } catch (e) {
      console.error("[OwnerBoatForm] save error:", e);
      Alert.alert("Fejl", e?.message || "Kunne ikke gemme båden. Prøv igen.");
    } finally {
      setSaving(false);
    }
  };

  const closeAndGoBack = () => {
    setSuccessVisible(false);
    navigation.goBack();
  };

  const addAnother = () => {
    setSuccessVisible(false);
    resetForm();
  };

  if (loadingBoat) {
    return (
      <View style={[styles.screen, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator />
        <Text style={{ marginTop: 10 }}>Henter båd…</Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{title}</Text>

        <TextInput
          style={styles.input}
          placeholder="Navn på båden"
          placeholderTextColor="#9CA3AF"
          value={(name ?? "").replace(/\s+/g, " ")} // eller bare (name ?? "")
          onChangeText={(t) => setName(t)}          // behold som normalt
          editable={!saving}
        />
        <TextInput
          style={styles.input}
          placeholder="Model"
          value={model}
          onChangeText={setModel}
          editable={!saving}
        />

        <View style={styles.typeRow}>
          <TouchableOpacity
            style={[
              styles.typeBtn,
              type === "sailboat" ? styles.typeBtnActive : styles.typeBtnInactive,
            ]}
            onPress={() => setType("sailboat")}
            disabled={saving}
          >
            <Text
              style={[
                styles.typeBtnText,
                type === "sailboat" ? styles.typeBtnTextActive : styles.typeBtnTextInactive,
              ]}
            >
              Sejlbåd
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.typeBtn,
              type === "motorboat" ? styles.typeBtnActive : styles.typeBtnInactive,
            ]}
            onPress={() => setType("motorboat")}
            disabled={saving}
          >
            <Text
              style={[
                styles.typeBtnText,
                type === "motorboat" ? styles.typeBtnTextActive : styles.typeBtnTextInactive,
              ]}
            >
              Motorbåd
            </Text>
          </TouchableOpacity>
        </View>

        <TextInput
          style={styles.input}
          placeholder="Længde (m)"
          keyboardType="numeric"
          value={length}
          onChangeText={setLength}
          editable={!saving}
        />
        <TextInput
          style={styles.input}
          placeholder="Bredde (m)"
          keyboardType="numeric"
          value={width}
          onChangeText={setWidth}
          editable={!saving}
        />
        <TextInput
          style={styles.input}
          placeholder="Dybgang (m)"
          keyboardType="numeric"
          value={draft}
          onChangeText={setDraft}
          editable={!saving}
        />
        <TextInput
          style={styles.input}
          placeholder="Årgang"
          keyboardType="numeric"
          value={year}
          onChangeText={setYear}
          editable={!saving}
        />
        <TextInput
          style={styles.input}
          placeholder="Gennemsnitsfart (knob)"
          keyboardType="numeric"
          value={avgSpeed}
          onChangeText={setAvgSpeed}
          editable={!saving}
        />
        <TextInput
          style={styles.input}
          placeholder="Brændstofforbrug (L/t)"
          keyboardType="numeric"
          value={fuelConsumption}
          onChangeText={setFuelConsumption}
          editable={!saving}
        />

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Frihavns mærke?</Text>
          <Switch value={freeHarbor} onValueChange={setFreeHarbor} disabled={saving} />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={saving}
          activeOpacity={0.9}
        >
          {saving ? (
            <View style={styles.saveBtnInner}>
              <ActivityIndicator />
              <Text style={styles.saveBtnText}>Gemmer…</Text>
            </View>
          ) : (
            <Text style={styles.saveBtnText}>{isEdit ? "Gem ændringer" : "Gem båd"}</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      {/* ✅ Success modal */}
      <Modal visible={successVisible} transparent animationType="fade" onRequestClose={closeAndGoBack}>
        <Pressable style={styles.modalBackdrop} onPress={closeAndGoBack}>
          <Pressable style={styles.modalCard} onPress={() => { }}>
            <View style={styles.modalBadge}>
              <Text style={styles.modalBadgeText}>✓</Text>
            </View>

            <Text style={styles.modalTitle}>Båd gemt</Text>
            <Text style={styles.modalSubtitle}>
              {payload?.name ? `“${payload.name}” er gemt på din konto.` : "Din båd er gemt."}
            </Text>

            <View style={styles.modalBtnRow}>
              {!isEdit ? (
                <TouchableOpacity style={styles.modalSecondaryBtn} onPress={addAnother} activeOpacity={0.9}>
                  <Text style={styles.modalSecondaryText}>Tilføj en mere</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity style={styles.modalPrimaryBtn} onPress={closeAndGoBack} activeOpacity={0.9}>
                <Text style={styles.modalPrimaryText}>Fortsæt</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
