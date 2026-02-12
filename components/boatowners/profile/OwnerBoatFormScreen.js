import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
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
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { supabase } from "../../../supabase";
import { addBoat, getBoat, updateBoat } from "../../../services/boatsService";
import styles from "../../../styles/boatowners/profile/boatFormStyles";

/* ---- helpers ---- */
const normalizeSpaces = (s) => String(s ?? "").replace(/\s+/g, " ").trim();

const toFloatOrNull = (v) => {
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

const toIntOrNull = (v) => {
  const raw = String(v ?? "").trim();
  if (!raw) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};

const clamp = (n, min, max) => Math.min(Math.max(n, min), max);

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

  // ✅ validation
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});

  // ✅ scroll to first error
  const scrollRef = useRef(null);
  const yMapRef = useRef({}); // { field: y }

  const setFieldY = (field) => (e) => {
    yMapRef.current[field] = e?.nativeEvent?.layout?.y ?? 0;
  };

  const scrollToField = (field) => {
    const y = yMapRef.current?.[field];
    if (typeof y === "number" && scrollRef.current?.scrollTo) {
      // lille offset så label/felt ikke ligger helt oppe under titel
      scrollRef.current.scrollTo({ y: Math.max(0, y - 18), animated: true });
    }
  };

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

        // reset validation
        setErrors({});
        setTouched({});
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

  const payload = useMemo(() => {
    // vi gemmer null for tomme numeric felter (bedre end 0 i praksis)
    const len = toFloatOrNull(length);
    const wid = toFloatOrNull(width);
    const dra = toFloatOrNull(draft);
    const yr = toIntOrNull(year);
    const spd = toFloatOrNull(avgSpeed);
    const fuel = toFloatOrNull(fuelConsumption);

    return {
      name: normalizeSpaces(name),
      model: normalizeSpaces(model) || null,
      type: type || "sailboat",
      length: len, // null hvis tom
      width: wid,
      draft: dra,
      year: yr,
      avg_speed: spd,
      fuel_consumption: fuel,
      free_harbor: !!freeHarbor,
    };
  }, [name, model, type, length, width, draft, year, avgSpeed, fuelConsumption, freeHarbor]);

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
    setErrors({});
    setTouched({});
  };

const validate = useCallback(() => {
  const next = {};

  // ✅ required
  if (!payload.name) next.name = "Skriv bådens navn.";
  if (!payload.model) next.model = "Skriv bådens model.";
  if (!payload.type) next.type = "Vælg bådtype.";

  if (payload.length == null) next.length = "Angiv længde i meter.";
  else if (!(payload.length > 0 && payload.length <= 200))
    next.length = "Længde skal være mellem 0 og 200 m.";

  if (payload.width == null) next.width = "Angiv bredde i meter.";
  else if (!(payload.width > 0 && payload.width <= 60))
    next.width = "Bredde skal være mellem 0 og 60 m.";

  // ✅ optional (kun hvis udfyldt)
  if (payload.draft != null && !(payload.draft >= 0 && payload.draft <= 20))
    next.draft = "Dybgang skal være mellem 0 og 20 m.";

  if (payload.year != null) {
    const nowY = new Date().getFullYear();
    if (!(payload.year >= 1800 && payload.year <= nowY + 1))
      next.year = `Årgang skal være mellem 1800 og ${nowY + 1}.`;
  }

  if (payload.avg_speed != null && !(payload.avg_speed >= 0 && payload.avg_speed <= 80))
    next.avgSpeed = "Gennemsnitsfart skal være mellem 0 og 80 knob.";

  if (payload.fuel_consumption != null && !(payload.fuel_consumption >= 0 && payload.fuel_consumption <= 1000))
    next.fuelConsumption = "Brændstofforbrug skal være mellem 0 og 1000 L/t.";

  setErrors(next);
  return next;
}, [payload]);

  const markTouched = (k) => setTouched((t) => ({ ...t, [k]: true }));

  const handleSave = async () => {
    // mark all as touched (så fejl vises)
    setTouched({
      name: true,
      model: true,
      type: true,
      length: true,
      width: true,
      draft: true,
      year: true,
      avgSpeed: true,
      fuelConsumption: true,
      freeHarbor: true,
    });

    const v = validate();
    const firstKey = Object.keys(v)[0];
    if (firstKey) {
      scrollToField(firstKey === "avgSpeed" ? "avgSpeed" : firstKey);
      return;
    }

    try {
      setSaving(true);
      if (!ownerId) throw new Error("Ikke logget ind.");

      // ✅ sørg for at length osv. ikke bliver null hvis din DB kræver number:
      // hvis din DB kræver tal, kan du i stedet sætte 0 her.
      const safePayload = {
        ...payload,
        length: payload.length ?? 0,
        width: payload.width ?? 0,
        draft: payload.draft ?? 0,
        avg_speed: payload.avg_speed ?? 0,
        fuel_consumption: payload.fuel_consumption ?? 0,
      };

      if (isEdit) {
        await updateBoat(ownerId, boatId, safePayload);
      } else {
        await addBoat(ownerId, safePayload);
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
    // scroll to top for new entry
    scrollRef.current?.scrollTo?.({ y: 0, animated: true });
  };

  const showError = (key) => touched?.[key] && errors?.[key];

const canSave = useMemo(() => {
  if (saving) return false;

  if (!normalizeSpaces(name)) return false;
  if (!normalizeSpaces(model)) return false;

  const len = toFloatOrNull(length);
  const wid = toFloatOrNull(width);

  if (len == null || !(len > 0)) return false;
  if (wid == null || !(wid > 0)) return false;

  return true;
}, [saving, name, model, length, width]);

  if (loadingBoat) {
    return (
      <View style={[styles.screen, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator />
        <Text style={{ marginTop: 10 }}>Henter båd…</Text>
      </View>
    );
  }

  const topError = Object.keys(errors)[0];

  return (
    <>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.title}>{title}</Text>

          {/* ✅ error summary */}
          {topError ? (
            <View style={styles.errorBanner} onLayout={setFieldY("__topError")}>
              <Text style={styles.errorBannerTitle}>Mangler oplysninger</Text>
              <Text style={styles.errorBannerText}>{errors[topError]}</Text>
              <TouchableOpacity
                style={styles.errorBannerBtn}
                onPress={() => scrollToField(topError)}
                activeOpacity={0.9}
              >
                <Text style={styles.errorBannerBtnText}>Vis hvor</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Name */}
          <View onLayout={setFieldY("name")}>
            <TextInput
              style={[styles.input, showError("name") ? styles.inputError : null]}
              placeholder="Navn på båden *"
              placeholderTextColor="#9CA3AF"
              value={name}
              onChangeText={(t) => setName(t)}
              onBlur={() => {
                markTouched("name");
                validate();
              }}
              editable={!saving}
              returnKeyType="next"
            />
            {showError("name") ? <Text style={styles.errorText}>{errors.name}</Text> : null}
          </View>

          <View onLayout={setFieldY("model")}>
  <TextInput
    style={[styles.input, showError("model") ? styles.inputError : null]}
    placeholder="Model *"
    placeholderTextColor="#9CA3AF"
    value={model}
    onChangeText={setModel}
    onBlur={() => {
      markTouched("model");
      validate();
    }}
    editable={!saving}
    returnKeyType="next"
  />
  {showError("model") ? <Text style={styles.errorText}>{errors.model}</Text> : null}
</View>


          {/* Type */}
          <View onLayout={setFieldY("type")}>
            <View style={styles.typeRow}>
              <TouchableOpacity
                style={[styles.typeBtn, type === "sailboat" ? styles.typeBtnActive : styles.typeBtnInactive]}
                onPress={() => {
                  setType("sailboat");
                  markTouched("type");
                }}
                disabled={saving}
                activeOpacity={0.9}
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
                style={[styles.typeBtn, type === "motorboat" ? styles.typeBtnActive : styles.typeBtnInactive]}
                onPress={() => {
                  setType("motorboat");
                  markTouched("type");
                }}
                disabled={saving}
                activeOpacity={0.9}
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

            {showError("type") ? <Text style={styles.errorText}>{errors.type}</Text> : null}
          </View>

          {/* Length */}
          <View onLayout={setFieldY("length")}>
            <TextInput
              style={[styles.input, showError("length") ? styles.inputError : null]}
              placeholder="Længde (m) *"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={length}
              onChangeText={setLength}
              onBlur={() => {
                markTouched("length");
                validate();
              }}
              editable={!saving}
              returnKeyType="next"
            />
            {showError("length") ? <Text style={styles.errorText}>{errors.length}</Text> : null}
          </View>

          {/* Width */}
          <View onLayout={setFieldY("width")}>
            <TextInput
              style={[styles.input, showError("width") ? styles.inputError : null]}
              placeholder="Bredde (m) *"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={width}
              onChangeText={setWidth}
              onBlur={() => {
                markTouched("width");
                validate();
              }}
              editable={!saving}
              returnKeyType="next"
            />
            {showError("width") ? <Text style={styles.errorText}>{errors.width}</Text> : null}
          </View>

          {/* Draft */}
          <View onLayout={setFieldY("draft")}>
            <TextInput
              style={[styles.input, showError("draft") ? styles.inputError : null]}
              placeholder="Dybgang (m)"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={draft}
              onChangeText={setDraft}
              onBlur={() => {
                markTouched("draft");
                validate();
              }}
              editable={!saving}
              returnKeyType="next"
            />
            {showError("draft") ? <Text style={styles.errorText}>{errors.draft}</Text> : null}
          </View>

          {/* Year */}
          <View onLayout={setFieldY("year")}>
            <TextInput
              style={[styles.input, showError("year") ? styles.inputError : null]}
              placeholder="Årgang"
              placeholderTextColor="#9CA3AF"
              keyboardType="number-pad"
              value={year}
              onChangeText={setYear}
              onBlur={() => {
                markTouched("year");
                validate();
              }}
              editable={!saving}
              returnKeyType="next"
            />
            {showError("year") ? <Text style={styles.errorText}>{errors.year}</Text> : null}
          </View>

          {/* Avg speed */}
          <View onLayout={setFieldY("avgSpeed")}>
            <TextInput
              style={[styles.input, showError("avgSpeed") ? styles.inputError : null]}
              placeholder="Gennemsnitsfart (knob)"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={avgSpeed}
              onChangeText={setAvgSpeed}
              onBlur={() => {
                markTouched("avgSpeed");
                validate();
              }}
              editable={!saving}
              returnKeyType="next"
            />
            {showError("avgSpeed") ? <Text style={styles.errorText}>{errors.avgSpeed}</Text> : null}
          </View>

          {/* Fuel */}
          <View onLayout={setFieldY("fuelConsumption")}>
            <TextInput
              style={[styles.input, showError("fuelConsumption") ? styles.inputError : null]}
              placeholder="Brændstofforbrug (L/t)"
              placeholderTextColor="#9CA3AF"
              keyboardType="decimal-pad"
              value={fuelConsumption}
              onChangeText={setFuelConsumption}
              onBlur={() => {
                markTouched("fuelConsumption");
                validate();
              }}
              editable={!saving}
              returnKeyType="done"
            />
            {showError("fuelConsumption") ? (
              <Text style={styles.errorText}>{errors.fuelConsumption}</Text>
            ) : null}
          </View>

          {/* Switch */}
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>Frihavns mærke?</Text>
            <Switch value={freeHarbor} onValueChange={setFreeHarbor} disabled={saving} />
          </View>

          {/* Save */}
          <TouchableOpacity
            style={[styles.saveBtn, (!canSave || saving) && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={!canSave || saving}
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

          <Text style={styles.requiredHint}>Felter med * skal udfyldes</Text>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ✅ Success modal */}
      <Modal visible={successVisible} transparent animationType="fade" onRequestClose={closeAndGoBack}>
        <Pressable style={styles.modalBackdrop} onPress={closeAndGoBack}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalBadge}>
              <Text style={styles.modalBadgeText}>✓</Text>
            </View>

            <Text style={styles.modalTitle}>Båd gemt</Text>
            <Text style={styles.modalSubtitle}>
              {payload?.name ? `“${payload.name}” er gemt på din konto.` : "Din båd er gemt."}
            </Text>

            <View style={styles.modalBtnRow}>
              {!isEdit ? (
                <TouchableOpacity
                  style={styles.modalSecondaryBtn}
                  onPress={addAnother}
                  activeOpacity={0.9}
                >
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
