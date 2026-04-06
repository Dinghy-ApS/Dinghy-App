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
  KeyboardAvoidingView,
  Platform,
  ActionSheetIOS,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { supabase } from "../../../supabase";
import { addBoat, getBoat, updateBoat, uploadBoatImage, removeBoatImage } from "../../../services/boatsService";
import DinghyAlert from "../../../services/DinghyAlert";
import BoatImage from "../../shared/boats/BoatImage";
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

const STEPS = ["Grundlæggende", "Mål & specs", "Motor", "Gem"];

/* ---- Step progress bar ---- */
function StepBar({ step, total }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: i <= step ? "#2563EB" : "#E5E7EB",
            }}
          />
        ))}
      </View>
      <Text style={{ fontSize: 12, color: "#6B7280", marginTop: 6 }}>
        Trin {step + 1} af {total} — {STEPS[step]}
      </Text>
    </View>
  );
}

/* ---- Section label ---- */
function SectionLabel({ text }) {
  return (
    <Text style={{ fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 6, marginTop: 10, paddingHorizontal: 2 }}>
      {text}
    </Text>
  );
}

export default function OwnerBoatFormScreen({ navigation, route }) {
  const boatId = route?.params?.boatId || null;
  const isEdit = !!boatId;

  const [step, setStep] = useState(0);
  const scrollRef = useRef(null);

  const [ownerId, setOwnerId] = useState(null);

  // Step 0 — Basic
  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [type, setType] = useState("sailboat");

  // Step 1 — Dimensions
  const [length, setLength] = useState("");
  const [width, setWidth] = useState("");
  const [draft, setDraft] = useState("");
  const [year, setYear] = useState("");
  const [hullMaterial, setHullMaterial] = useState("");
  const [freeHarbor, setFreeHarbor] = useState(false);

  // Step 2 — Engine & fuel
  const [engineBrand, setEngineBrand] = useState("");
  const [engineType, setEngineType] = useState("");
  const [engineYear, setEngineYear] = useState("");
  const [engineHours, setEngineHours] = useState("");
  const [fuelType, setFuelType] = useState("");
  const [avgSpeed, setAvgSpeed] = useState("");
  const [fuelConsumption, setFuelConsumption] = useState("");

  // Step 3 — Identification
  const [callSign, setCallSign] = useState("");
  const [mmsi, setMmsi] = useState("");

  // Image
  const [existingImagePath, setExistingImagePath] = useState(null);
  const [selectedImageUri, setSelectedImageUri] = useState(null);
  const [removeImagePending, setRemoveImagePending] = useState(false);

  const [saving, setSaving] = useState(false);
  const [loadingBoat, setLoadingBoat] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [stepErrors, setStepErrors] = useState({});

  // Vessel lookup
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupMoreLoading, setLookupMoreLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState(null); // { found, vessels?, total, hasMore, reason? }
  const [lookupApplied, setLookupApplied] = useState(false);
  const [selectedVesselIdx, setSelectedVesselIdx] = useState(0);
  const [vesselDetails, setVesselDetails] = useState(null);   // enriched details for selected vessel
  const [detailsLoading, setDetailsLoading] = useState(false);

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
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!isEdit || !ownerId) return;
      try {
        setLoadingBoat(true);
        const b = await getBoat(ownerId, boatId);
        if (!alive || !b) return;

        setName(b?.name || "");
        setModel(b?.model || "");
        setType(b?.type || "sailboat");
        setLength(b?.length != null ? String(b.length) : "");
        setWidth(b?.width != null ? String(b.width) : "");
        setDraft(b?.draft != null ? String(b.draft) : "");
        setYear(b?.year != null ? String(b.year) : "");
        setHullMaterial(b?.hull_material || "");
        setFreeHarbor(!!b?.free_harbor);
        setEngineBrand(b?.engine_brand || "");
        setEngineType(b?.engine_type || "");
        setEngineYear(b?.engine_year != null ? String(b.engine_year) : "");
        setEngineHours(b?.engine_hours != null ? String(b.engine_hours) : "");
        setFuelType(b?.fuel_type || "");
        setAvgSpeed(b?.avg_speed != null ? String(b.avg_speed) : "");
        setFuelConsumption(b?.fuel_consumption != null ? String(b.fuel_consumption) : "");
        setCallSign(b?.call_sign || "");
        setMmsi(b?.mmsi || "");
        setExistingImagePath(b?.image_path || null);
        setSelectedImageUri(null);
        setRemoveImagePending(false);
        setStepErrors({});
      } catch (e) {
        DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente båden.", { type: "danger" });
      } finally {
        if (alive) setLoadingBoat(false);
      }
    })();
    return () => { alive = false; };
  }, [isEdit, ownerId, boatId]);

  const payload = useMemo(() => ({
    name: normalizeSpaces(name),
    model: normalizeSpaces(model) || null,
    type: type || "sailboat",
    length: toFloatOrNull(length),
    width: toFloatOrNull(width),
    draft: toFloatOrNull(draft),
    year: toIntOrNull(year),
    hull_material: normalizeSpaces(hullMaterial) || null,
    free_harbor: !!freeHarbor,
    engine_brand: normalizeSpaces(engineBrand) || null,
    engine_type: normalizeSpaces(engineType) || null,
    engine_year: toIntOrNull(engineYear),
    engine_hours: toIntOrNull(engineHours),
    fuel_type: normalizeSpaces(fuelType) || null,
    avg_speed: toFloatOrNull(avgSpeed),
    fuel_consumption: toFloatOrNull(fuelConsumption),
    call_sign: normalizeSpaces(callSign) || null,
    mmsi: normalizeSpaces(mmsi) || null,
  }), [name, model, type, length, width, draft, year, hullMaterial, freeHarbor,
       engineBrand, engineType, engineYear, engineHours, fuelType, avgSpeed, fuelConsumption,
       callSign, mmsi]);

  /* ---- Per-step validation ---- */
  const validateStep = useCallback((s) => {
    const errs = {};
    if (s === 0) {
      if (!payload.name) errs.name = "Skriv bådens navn.";
      if (!payload.model) errs.model = "Skriv bådens model.";
    }
    if (s === 1) {
      if (payload.length == null) errs.length = "Angiv længde i meter.";
      else if (!(payload.length > 0 && payload.length <= 200)) errs.length = "Skal være mellem 0 og 200 m.";
      if (payload.width == null) errs.width = "Angiv bredde i meter.";
      else if (!(payload.width > 0 && payload.width <= 60)) errs.width = "Skal være mellem 0 og 60 m.";
      if (payload.draft != null && !(payload.draft >= 0 && payload.draft <= 20))
        errs.draft = "Skal være mellem 0 og 20 m.";
      if (payload.year != null) {
        const nowY = new Date().getFullYear();
        if (!(payload.year >= 1800 && payload.year <= nowY + 1))
          errs.year = `Skal være mellem 1800 og ${nowY + 1}.`;
      }
    }
    if (s === 2) {
      if (payload.avg_speed != null && !(payload.avg_speed >= 0 && payload.avg_speed <= 80))
        errs.avgSpeed = "Skal være mellem 0 og 80 knob.";
      if (payload.fuel_consumption != null && !(payload.fuel_consumption >= 0 && payload.fuel_consumption <= 1000))
        errs.fuelConsumption = "Skal være mellem 0 og 1000 L/t.";
    }
    return errs;
  }, [payload]);

  const goNext = useCallback(() => {
    const errs = validateStep(step);
    if (Object.keys(errs).length > 0) {
      setStepErrors(errs);
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    setStepErrors({});
    setStep((s) => s + 1);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [step, validateStep]);

  const goPrev = useCallback(() => {
    setStepErrors({});
    setStep((s) => s - 1);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, []);

  /* ---- Image ---- */
  const displayedImageValue = useMemo(() => {
    if (selectedImageUri) return selectedImageUri;
    if (removeImagePending) return null;
    return existingImagePath || null;
  }, [selectedImageUri, removeImagePending, existingImagePath]);

  async function pickImageFromLibrary() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      DinghyAlert.show("Tilladelse mangler", "Giv adgang til billeder for at vælge et bådbillede.", { type: "warning" });
      return null;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
    });
    if (res.canceled) return null;
    return res.assets?.[0]?.uri || null;
  }

  async function takePhoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      DinghyAlert.show("Tilladelse kræves", "Du skal give adgang til kameraet.", { type: "warning" });
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.9 });
    if (res.canceled) return null;
    return res.assets?.[0]?.uri || null;
  }

  const onSelectBoatImage = useCallback(async () => {
    if (saving) return;
    const chooseCamera = async () => {
      const uri = await takePhoto();
      if (!uri) return;
      setSelectedImageUri(uri);
      setRemoveImagePending(false);
    };
    const chooseLibrary = async () => {
      const uri = await pickImageFromLibrary();
      if (!uri) return;
      setSelectedImageUri(uri);
      setRemoveImagePending(false);
    };
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ["Tag billede", "Vælg fra arkiv", "Annullér"], cancelButtonIndex: 2 },
        (btn) => { if (btn === 0) chooseCamera(); else if (btn === 1) chooseLibrary(); }
      );
      return;
    }
    DinghyAlert.custom({
      title: "Vælg kilde",
      actions: [
        { label: "Tag billede", onPress: chooseCamera },
        { label: "Vælg fra arkiv", onPress: chooseLibrary },
        { label: "Annullér", style: "cancel", onPress: () => {} },
      ],
    });
  }, [saving]);

  const onRemoveBoatImage = useCallback(() => {
    if (saving || (!displayedImageValue && !existingImagePath)) return;
    setSelectedImageUri(null);
    setRemoveImagePending(true);
  }, [saving, displayedImageValue, existingImagePath]);

  /* ---- Save ---- */
  const handleSave = async () => {
    // Final validation across all steps
    for (let s = 0; s < STEPS.length; s++) {
      const errs = validateStep(s);
      if (Object.keys(errs).length > 0) {
        setStep(s);
        setStepErrors(errs);
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
    }

    let uploadedImagePath = null;
    const oldImagePath = existingImagePath || null;

    try {
      setSaving(true);
      if (!ownerId) throw new Error("Ikke logget ind.");

      if (selectedImageUri) {
        const uploaded = await uploadBoatImage({ ownerId, localUri: selectedImageUri });
        uploadedImagePath = uploaded?.image_path || null;
        if (!uploadedImagePath) throw new Error("Upload lykkedes ikke.");
      }

      const safePayload = {
        ...payload,
        length: payload.length ?? 0,
        width: payload.width ?? 0,
        draft: payload.draft ?? 0,
        avg_speed: payload.avg_speed ?? 0,
        fuel_consumption: payload.fuel_consumption ?? 0,
      };

      if (uploadedImagePath) safePayload.image_path = uploadedImagePath;
      else if (removeImagePending) safePayload.image_path = null;

      if (isEdit) {
        await updateBoat(ownerId, boatId, safePayload);
      } else {
        await addBoat(ownerId, safePayload);
      }

      const replacedImage = oldImagePath && uploadedImagePath && oldImagePath !== uploadedImagePath;
      const removedImage = oldImagePath && removeImagePending && !uploadedImagePath;
      if (replacedImage || removedImage) {
        try { await removeBoatImage(oldImagePath); } catch {}
      }

      if (uploadedImagePath) {
        setExistingImagePath(uploadedImagePath);
        setSelectedImageUri(null);
      } else if (removeImagePending) {
        setExistingImagePath(null);
      }
      setRemoveImagePending(false);
      setSuccessVisible(true);
    } catch (e) {
      if (uploadedImagePath) { try { await removeBoatImage(uploadedImagePath); } catch {} }
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke gemme båden. Prøv igen.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  };

  /* ---- Vessel lookup ---- */
  const handleLookup = useCallback(async () => {
    const q = lookupQuery.trim();
    if (!q) return;
    setLookupLoading(true);
    setLookupResult(null);
    setLookupApplied(false);
    setSelectedVesselIdx(0);
    setLookupMoreLoading(false);
    setVesselDetails(null);
    try {
      const { data, error } = await supabase.functions.invoke("lookup-vessel", {
        body: { query: q },
      });
      if (error) throw error;
      const result = data ?? { ok: false, found: false, reason: "Intet svar" };
      setLookupResult(result);
      // Auto-fetch details for first result
      if (result.found && result.vessels?.[0]?.skibId) {
        const firstId = result.vessels[0].skibId;
        setDetailsLoading(true);
        supabase.functions.invoke("lookup-vessel", { body: { skibId: firstId } })
          .then(({ data: det }) => { if (det?.ok && det?.details) setVesselDetails(det.details); })
          .catch(() => {})
          .finally(() => setDetailsLoading(false));
      }
    } catch (e) {
      setLookupResult({ ok: false, found: false, reason: e?.message || "Kunne ikke kontakte serveren" });
    } finally {
      setLookupLoading(false);
    }
  }, [lookupQuery]);

  const selectVessel = useCallback(async (idx) => {
    setSelectedVesselIdx(idx);
    const vessel = lookupResult?.vessels?.[idx];
    if (!vessel?.skibId) return;
    setDetailsLoading(true);
    setVesselDetails(null);
    try {
      const { data } = await supabase.functions.invoke("lookup-vessel", {
        body: { skibId: vessel.skibId },
      });
      if (data?.ok && data?.details) setVesselDetails(data.details);
    } catch {
      // silently ignore — search data is still shown
    } finally {
      setDetailsLoading(false);
    }
  }, [lookupResult]);

  const handleLoadMore = useCallback(async () => {
    if (!lookupResult?.hasMore || lookupMoreLoading) return;
    setLookupMoreLoading(true);
    try {
      const nextSkip = lookupResult.vessels?.length ?? 0;
      const { data, error } = await supabase.functions.invoke("lookup-vessel", {
        body: { query: lookupQuery.trim(), skip: nextSkip },
      });
      if (error) throw error;
      if (data?.found && data?.vessels?.length) {
        setLookupResult((prev) => ({
          ...prev,
          ...data,
          vessels: [...(prev?.vessels ?? []), ...data.vessels],
        }));
      }
    } catch {
      // silently ignore load-more errors
    } finally {
      setLookupMoreLoading(false);
    }
  }, [lookupResult, lookupMoreLoading, lookupQuery]);

  const applyLookupResult = useCallback((vessel) => {
    const v = vessel ?? lookupResult?.vessels?.[selectedVesselIdx];
    if (!v) return;
    // Merge details (richer) on top of search data
    const d = vesselDetails ?? {};
    if (d.name ?? v.name)              setName(d.name ?? v.name);
    if (v.model)                       setModel(v.model);
    const boatType = d.type ?? v.type;
    if (boatType === "sailboat" || boatType === "motorboat") setType(boatType);
    const yr = d.year ?? v.year;
    if (yr)                            setYear(String(yr));
    const len = d.length ?? v.length;
    if (len)                           setLength(String(len));
    const wid = d.width ?? v.width;
    if (wid)                           setWidth(String(wid));
    const dft = d.draft ?? v.draft;
    if (dft)                           setDraft(String(dft));
    const hull = d.hull_material ?? v.hull_material;
    if (hull)                          setHullMaterial(hull);
    if (d.call_sign ?? v.call_sign)    setCallSign(d.call_sign ?? v.call_sign);
    if (v.mmsi)                        setMmsi(v.mmsi);
    if (d.engine_brand ?? v.engine_brand) setEngineBrand(d.engine_brand ?? v.engine_brand);
    if (d.engine_type  ?? v.engine_type)  setEngineType(d.engine_type  ?? v.engine_type);
    if (d.fuel_type    ?? v.fuel_type)    setFuelType(d.fuel_type    ?? v.fuel_type);
    setLookupApplied(true);
  }, [lookupResult, selectedVesselIdx, vesselDetails]);

  const closeAndGoBack = () => {
    setSuccessVisible(false);
    navigation.goBack();
  };

  const showErr = (key) => stepErrors[key];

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
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        {/* Progress bar — outside scroll so it stays fixed at top */}
        <StepBar step={step} total={STEPS.length} />

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
        >
          {/* Step error banner */}
          {Object.keys(stepErrors).length > 0 && (
            <View style={[styles.errorBanner, { marginBottom: 12 }]}>
              <Text style={styles.errorBannerTitle}>Udfyld følgende</Text>
              {Object.values(stepErrors).map((msg, i) => (
                <Text key={i} style={styles.errorBannerText}>• {msg}</Text>
              ))}
            </View>
          )}

          {/* ── STEP 0: Grundlæggende ── */}
          {step === 0 && (
            <View>
              <Text style={styles.title}>{isEdit ? "Redigér båd" : "Tilføj en båd"}</Text>
              <Text style={{ color: "#6B7280", fontSize: 14, marginBottom: 16, marginTop: -4 }}>
                Start med de vigtigste oplysninger om din båd.
              </Text>

              {/* ── Auto-lookup card ── */}
              {!lookupApplied && (
                <View style={{
                  backgroundColor: "#F0F7FF",
                  borderRadius: 12,
                  padding: 14,
                  marginBottom: 20,
                  borderWidth: 1,
                  borderColor: "#BFDBFE",
                }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
                    <Ionicons name="sparkles-outline" size={18} color="#2563EB" />
                    <Text style={{ fontWeight: "700", fontSize: 15, color: "#1D4ED8" }}>
                      Hent oplysninger automatisk
                    </Text>
                  </View>
                  <Text style={{ color: "#3B82F6", fontSize: 13, marginBottom: 12 }}>
                    Indtast bådnavn, kaldssignal (fx OX1234) eller MMSI — vi slår op i Søfartsstyrelsens register og udfylder formularen for dig.
                  </Text>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <TextInput
                      style={[styles.input, { flex: 1, marginBottom: 0, backgroundColor: "#fff" }]}
                      placeholder="Bådnavn, kaldssignal eller MMSI"
                      placeholderTextColor="#9CA3AF"
                      value={lookupQuery}
                      onChangeText={setLookupQuery}
                      autoCapitalize="characters"
                      editable={!lookupLoading}
                      returnKeyType="search"
                      onSubmitEditing={handleLookup}
                    />
                    <TouchableOpacity
                      onPress={handleLookup}
                      disabled={lookupLoading || !lookupQuery.trim()}
                      style={{
                        backgroundColor: lookupQuery.trim() ? "#2563EB" : "#93C5FD",
                        borderRadius: 10,
                        paddingHorizontal: 14,
                        justifyContent: "center",
                        alignItems: "center",
                        minWidth: 48,
                      }}
                      activeOpacity={0.85}
                    >
                      {lookupLoading
                        ? <ActivityIndicator color="#fff" size="small" />
                        : <Ionicons name="search" size={18} color="#fff" />}
                    </TouchableOpacity>
                  </View>

                  {/* Result — not found */}
                  {lookupResult && !lookupResult.found && (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
                      <Ionicons name="alert-circle-outline" size={16} color="#6B7280" />
                      <Text style={{ color: "#6B7280", fontSize: 13 }}>
                        {lookupResult.reason ?? "Ingen resultater fundet."}
                      </Text>
                    </View>
                  )}

                  {/* Result — vessel list (1 or more) */}
                  {lookupResult?.found && lookupResult.vessels?.length > 0 && (() => {
                    const vessels = lookupResult.vessels;
                    const selectedVessel = vessels[selectedVesselIdx] ?? vessels[0];
                    const multipleResults = lookupResult.total > 1;

                    // Merge details (richer) on top of search data for display
                    const d = vesselDetails ?? {};
                    const displayFields = [
                      ["Navn",           selectedVessel.name],
                      ["Kaldssignal",    selectedVessel.call_sign],
                      ["IMO-nummer",     selectedVessel.imo],
                      ["Registernummer", selectedVessel.register_number],
                      ["Havnenummer",    selectedVessel.harbour_number],
                      ["Hjemsted",       d.homeport ?? selectedVessel.homeport],
                      ["Byggeår",        d.year ?? selectedVessel.year],
                      ["Byggenummer",    d.build_number],
                      ["Værft",          d.shipyard],
                      ["Længde overalt", (d.length ?? selectedVessel.length) != null ? `${d.length ?? selectedVessel.length} m` : null],
                      ["Bredde",         (d.width  ?? selectedVessel.width)  != null ? `${d.width  ?? selectedVessel.width} m`  : null],
                      ["Dybgang",        (d.draft  ?? selectedVessel.draft)  != null ? `${d.draft  ?? selectedVessel.draft} m`  : null],
                      ["Skrogmateriale",   d.hull_material],
                      ["Anvendelsestype", d.application_type],
                      ["Bruttotonnage",   (d.gross_tonnage ?? selectedVessel.gross_tonnage) != null ? `${d.gross_tonnage ?? selectedVessel.gross_tonnage} BT` : null],
                      ["Nettotonnage",    (d.net_tonnage   ?? selectedVessel.net_tonnage)   != null ? `${d.net_tonnage   ?? selectedVessel.net_tonnage} NT`   : null],
                    ].filter(([, val]) => val != null && val !== "");

                    return (
                      <View style={{ marginTop: 12 }}>
                        {/* Pick list — shown when multiple results */}
                        {multipleResults && (
                          <View style={{ marginBottom: 8 }}>
                            <Text style={{ color: "#374151", fontSize: 13, fontWeight: "600", marginBottom: 6 }}>
                              {lookupResult.total} fartøjer fundet — vælg det rigtige:
                            </Text>
                            {vessels.map((v, i) => {
                              const sel = i === selectedVesselIdx;
                              const isDeleted = v.status === "udslettet";
                              return (
                                <TouchableOpacity
                                  key={i}
                                  onPress={() => selectVessel(i)}
                                  activeOpacity={0.8}
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    backgroundColor: sel ? "#EFF6FF" : "#fff",
                                    borderRadius: 8,
                                    borderWidth: 1,
                                    borderColor: sel ? "#2563EB" : "#E5E7EB",
                                    paddingHorizontal: 12,
                                    paddingVertical: 10,
                                    marginBottom: 6,
                                    opacity: isDeleted ? 0.5 : 1,
                                  }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontWeight: "600", fontSize: 13, color: "#111827" }}>
                                      {v.name ?? "—"}
                                    </Text>
                                    <Text style={{ fontSize: 12, color: "#6B7280" }}>
                                      {[v.call_sign, v.imo ? `IMO ${v.imo}` : null, isDeleted ? "Udslettet" : null]
                                        .filter(Boolean).join(" · ")}
                                    </Text>
                                  </View>
                                  {sel && <Ionicons name="checkmark-circle" size={18} color="#2563EB" />}
                                </TouchableOpacity>
                              );
                            })}

                            {/* Load more */}
                            {lookupResult.hasMore && (
                              <TouchableOpacity
                                onPress={handleLoadMore}
                                disabled={lookupMoreLoading}
                                style={{ alignItems: "center", paddingVertical: 8 }}
                                activeOpacity={0.7}
                              >
                                {lookupMoreLoading
                                  ? <ActivityIndicator size="small" color="#2563EB" />
                                  : <Text style={{ color: "#2563EB", fontSize: 13, fontWeight: "600" }}>
                                      Vis flere ({lookupResult.total - vessels.length} tilbage)
                                    </Text>
                                }
                              </TouchableOpacity>
                            )}
                          </View>
                        )}

                        {/* Detail card for selected vessel */}
                        <View style={{ backgroundColor: "#fff", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#BFDBFE" }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
                            <Ionicons name="checkmark-circle" size={17} color="#16A34A" />
                            <Text style={{ fontWeight: "700", fontSize: 14, color: "#15803D" }}>
                              {multipleResults ? selectedVessel.name ?? "Valgt fartøj" : "Fartøj fundet i register"}
                            </Text>
                            {detailsLoading && <ActivityIndicator size="small" color="#2563EB" style={{ marginLeft: 4 }} />}
                          </View>

                          {displayFields.map(([label, val]) => (
                            <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 }}>
                              <Text style={{ color: "#6B7280", fontSize: 13 }}>{label}</Text>
                              <Text style={{ color: "#111827", fontSize: 13, fontWeight: "500", flexShrink: 1, textAlign: "right", marginLeft: 12 }}>
                                {String(val)}
                              </Text>
                            </View>
                          ))}

                          {displayFields.length === 0 && !detailsLoading && (
                            <Text style={{ color: "#9CA3AF", fontSize: 13 }}>Ingen yderligere oplysninger i registret.</Text>
                          )}

                          <TouchableOpacity
                            onPress={() => applyLookupResult(selectedVessel)}
                            style={{ backgroundColor: "#2563EB", borderRadius: 8, paddingVertical: 10, alignItems: "center", marginTop: 10 }}
                            activeOpacity={0.9}
                          >
                            <Text style={{ color: "#fff", fontWeight: "700", fontSize: 14 }}>Anvend oplysninger</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })()}
                </View>
              )}

              {/* Applied confirmation */}
              {lookupApplied && (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#F0FDF4", borderRadius: 10, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: "#BBF7D0" }}>
                  <Ionicons name="checkmark-circle" size={18} color="#16A34A" />
                  <Text style={{ color: "#15803D", fontSize: 13, flex: 1 }}>
                    Oplysninger indsat — gennemgå og ret om nødvendigt.
                  </Text>
                  <TouchableOpacity onPress={() => { setLookupApplied(false); setLookupResult(null); setLookupQuery(""); }}>
                    <Ionicons name="close-circle-outline" size={18} color="#6B7280" />
                  </TouchableOpacity>
                </View>
              )}

              {/* Image */}
              <SectionLabel text="Billede (valgfrit)" />
              <TouchableOpacity
                style={styles.imagePreviewCard}
                onPress={onSelectBoatImage}
                disabled={saving}
                activeOpacity={0.9}
              >
                <BoatImage
                  value={displayedImageValue}
                  imageStyle={styles.boatImage}
                  placeholderStyle={styles.boatImagePlaceholder}
                  placeholderText="Tryk for at tilføje et billede"
                />
              </TouchableOpacity>
              <View style={styles.imageActionsRow}>
                <TouchableOpacity style={styles.imageActionBtn} onPress={onSelectBoatImage} disabled={saving} activeOpacity={0.9}>
                  <Text style={styles.imageActionBtnText}>{displayedImageValue ? "Skift billede" : "Vælg billede"}</Text>
                </TouchableOpacity>
                {(displayedImageValue || (existingImagePath && !removeImagePending)) && (
                  <TouchableOpacity style={[styles.imageActionBtn, styles.imageActionDanger]} onPress={onRemoveBoatImage} disabled={saving} activeOpacity={0.9}>
                    <Text style={[styles.imageActionBtnText, styles.imageActionDangerText]}>Fjern billede</Text>
                  </TouchableOpacity>
                )}
              </View>
              {removeImagePending && (
                <Text style={styles.imagePendingRemove}>Billedet fjernes, når du gemmer båden.</Text>
              )}

              {/* Name */}
              <SectionLabel text="Navn *" />
              <TextInput
                style={[styles.input, showErr("name") ? styles.inputError : null]}
                placeholder="Navn på båden"
                placeholderTextColor="#9CA3AF"
                value={name}
                onChangeText={setName}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("name") && <Text style={styles.errorText}>{stepErrors.name}</Text>}

              {/* Model */}
              <SectionLabel text="Model *" />
              <TextInput
                style={[styles.input, showErr("model") ? styles.inputError : null]}
                placeholder="fx Bavaria 34, Beneteau Oceanis 40"
                placeholderTextColor="#9CA3AF"
                value={model}
                onChangeText={setModel}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("model") && <Text style={styles.errorText}>{stepErrors.model}</Text>}

              {/* Type */}
              <SectionLabel text="Bådtype *" />
              <View style={styles.typeRow}>
                {[
                  { key: "sailboat", label: "Sejlbåd", icon: "flag-outline" },
                  { key: "motorboat", label: "Motorbåd", icon: "speedometer-outline" },
                ].map(({ key, label, icon }) => (
                  <TouchableOpacity
                    key={key}
                    style={[
                      styles.typeBtn,
                      type === key ? styles.typeBtnActive : styles.typeBtnInactive,
                      { flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center" },
                    ]}
                    onPress={() => setType(key)}
                    disabled={saving}
                    activeOpacity={0.9}
                  >
                    <Ionicons
                      name={icon}
                      size={16}
                      color={type === key ? "#fff" : "#6B7280"}
                    />
                    <Text style={[styles.typeBtnText, type === key ? styles.typeBtnTextActive : styles.typeBtnTextInactive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.requiredHint}>* Felter skal udfyldes</Text>
            </View>
          )}

          {/* ── STEP 1: Mål & specs ── */}
          {step === 1 && (
            <View>
              <Text style={styles.title}>Mål & specifikationer</Text>
              <Text style={{ color: "#6B7280", fontSize: 14, marginBottom: 16, marginTop: -4 }}>
                Længde og bredde er påkrævet — resten er valgfrit.
              </Text>

              <SectionLabel text="Længde (m) *" />
              <TextInput
                style={[styles.input, showErr("length") ? styles.inputError : null]}
                placeholder="fx 10.5"
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
                value={length}
                onChangeText={setLength}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("length") && <Text style={styles.errorText}>{stepErrors.length}</Text>}

              <SectionLabel text="Bredde (m) *" />
              <TextInput
                style={[styles.input, showErr("width") ? styles.inputError : null]}
                placeholder="fx 3.5"
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
                value={width}
                onChangeText={setWidth}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("width") && <Text style={styles.errorText}>{stepErrors.width}</Text>}

              <SectionLabel text="Dybgang (m)" />
              <TextInput
                style={[styles.input, showErr("draft") ? styles.inputError : null]}
                placeholder="fx 1.8"
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
                value={draft}
                onChangeText={setDraft}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("draft") && <Text style={styles.errorText}>{stepErrors.draft}</Text>}

              <SectionLabel text="Byggeår" />
              <TextInput
                style={[styles.input, showErr("year") ? styles.inputError : null]}
                placeholder="fx 2005"
                placeholderTextColor="#9CA3AF"
                keyboardType="number-pad"
                value={year}
                onChangeText={setYear}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("year") && <Text style={styles.errorText}>{stepErrors.year}</Text>}

              <SectionLabel text="Skrogmateriale" />
              <TextInput
                style={styles.input}
                placeholder="fx GRP, aluminium, stål, træ"
                placeholderTextColor="#9CA3AF"
                value={hullMaterial}
                onChangeText={setHullMaterial}
                editable={!saving}
                returnKeyType="done"
              />

              <View style={[styles.switchRow, { marginTop: 14 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.switchLabel}>Frihavns mærke</Text>
                  <Text style={{ fontSize: 12, color: "#9CA3AF", marginTop: 2 }}>Båden er registreret med frihavns mærke</Text>
                </View>
                <Switch value={freeHarbor} onValueChange={setFreeHarbor} disabled={saving} />
              </View>
            </View>
          )}

          {/* ── STEP 2: Motor & brændstof ── */}
          {step === 2 && (
            <View>
              <Text style={styles.title}>Motor & brændstof</Text>
              <Text style={{ color: "#6B7280", fontSize: 14, marginBottom: 16, marginTop: -4 }}>
                Jo mere du udfylder, jo bedre AI-serviceforslag får du.
              </Text>

              <SectionLabel text="Motormærke" />
              <TextInput
                style={styles.input}
                placeholder="fx Volvo Penta, Yanmar, Nanni"
                placeholderTextColor="#9CA3AF"
                value={engineBrand}
                onChangeText={setEngineBrand}
                editable={!saving}
                returnKeyType="next"
              />

              <SectionLabel text="Motormodel / type" />
              <TextInput
                style={styles.input}
                placeholder="fx D2-55, 4JH4, Beta 50"
                placeholderTextColor="#9CA3AF"
                value={engineType}
                onChangeText={setEngineType}
                editable={!saving}
                returnKeyType="next"
              />

              <SectionLabel text="Motorårgang" />
              <TextInput
                style={styles.input}
                placeholder="fx 2010"
                placeholderTextColor="#9CA3AF"
                keyboardType="number-pad"
                value={engineYear}
                onChangeText={setEngineYear}
                editable={!saving}
                returnKeyType="next"
              />

              <SectionLabel text="Motortimer" />
              <TextInput
                style={styles.input}
                placeholder="fx 450"
                placeholderTextColor="#9CA3AF"
                keyboardType="number-pad"
                value={engineHours}
                onChangeText={setEngineHours}
                editable={!saving}
                returnKeyType="next"
              />

              <SectionLabel text="Brændstoftype" />
              <TextInput
                style={styles.input}
                placeholder="fx diesel, benzin, el"
                placeholderTextColor="#9CA3AF"
                value={fuelType}
                onChangeText={setFuelType}
                editable={!saving}
                returnKeyType="next"
              />

              <SectionLabel text="Gennemsnitsfart (knob)" />
              <TextInput
                style={[styles.input, showErr("avgSpeed") ? styles.inputError : null]}
                placeholder="fx 6.5"
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
                value={avgSpeed}
                onChangeText={setAvgSpeed}
                editable={!saving}
                returnKeyType="next"
              />
              {showErr("avgSpeed") && <Text style={styles.errorText}>{stepErrors.avgSpeed}</Text>}

              <SectionLabel text="Brændstofforbrug (L/t)" />
              <TextInput
                style={[styles.input, showErr("fuelConsumption") ? styles.inputError : null]}
                placeholder="fx 3.5"
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
                value={fuelConsumption}
                onChangeText={setFuelConsumption}
                editable={!saving}
                returnKeyType="done"
              />
              {showErr("fuelConsumption") && <Text style={styles.errorText}>{stepErrors.fuelConsumption}</Text>}

              <View style={{ backgroundColor: "#F0F7FF", borderRadius: 10, padding: 12, marginTop: 16, flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
                <Ionicons name="information-circle-outline" size={18} color="#2563EB" style={{ marginTop: 1 }} />
                <Text style={{ color: "#1D4ED8", fontSize: 13, flex: 1 }}>
                  Alle motorfelter er valgfrie, men hjælper os med at foreslå de rette serviceintervaller.
                </Text>
              </View>
            </View>
          )}

          {/* ── STEP 3: Gem ── */}
          {step === 3 && (
            <View>
              <Text style={styles.title}>{isEdit ? "Gem ændringer" : "Klar til at gemme"}</Text>
              <Text style={{ color: "#6B7280", fontSize: 14, marginBottom: 24, marginTop: -4 }}>
                {isEdit ? "Tryk nedenfor for at gemme dine ændringer." : "Alt ser godt ud — tryk nedenfor for at tilføje båden."}
              </Text>

              {/* Save button on last step */}
              <TouchableOpacity
                style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                onPress={handleSave}
                disabled={saving}
                activeOpacity={0.9}
              >
                {saving ? (
                  <View style={styles.saveBtnInner}>
                    <ActivityIndicator color="#fff" />
                    <Text style={styles.saveBtnText}>Gemmer…</Text>
                  </View>
                ) : (
                  <Text style={styles.saveBtnText}>{isEdit ? "Gem ændringer" : "Gem båd"}</Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        {/* ── Wizard navigation ── */}
        <View style={{
          flexDirection: "row",
          paddingHorizontal: 16,
          paddingVertical: 12,
          paddingBottom: Platform.OS === "ios" ? 24 : 12,
          borderTopWidth: 1,
          borderTopColor: "#F3F4F6",
          backgroundColor: "#fff",
          gap: 10,
        }}>
          {step > 0 && (
            <TouchableOpacity
              onPress={goPrev}
              disabled={saving}
              style={{
                flex: 1,
                paddingVertical: 13,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: "#D1D5DB",
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 6,
              }}
              activeOpacity={0.9}
            >
              <Ionicons name="arrow-back-outline" size={18} color="#374151" />
              <Text style={{ color: "#374151", fontWeight: "600", fontSize: 15 }}>Tilbage</Text>
            </TouchableOpacity>
          )}

          {step < STEPS.length - 1 && (
            <TouchableOpacity
              onPress={goNext}
              disabled={saving}
              style={{
                flex: 2,
                paddingVertical: 13,
                borderRadius: 10,
                backgroundColor: "#2563EB",
                alignItems: "center",
                flexDirection: "row",
                justifyContent: "center",
                gap: 6,
              }}
              activeOpacity={0.9}
            >
              <Text style={{ color: "#fff", fontWeight: "600", fontSize: 15 }}>Næste</Text>
              <Ionicons name="arrow-forward-outline" size={18} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Success modal */}
      <Modal visible={successVisible} transparent animationType="fade" onRequestClose={closeAndGoBack}>
        <Pressable style={styles.modalBackdrop} onPress={closeAndGoBack}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <View style={styles.modalBadge}>
              <Text style={styles.modalBadgeText}>✓</Text>
            </View>
            <Text style={styles.modalTitle}>Båd gemt</Text>
            <Text style={styles.modalSubtitle}>
              {payload?.name ? `"${payload.name}" er gemt på din konto.` : "Din båd er gemt."}
            </Text>
            <View style={styles.modalBtnRow}>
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
