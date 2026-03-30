// components/boatowners/requests/NewRequestScreen.js
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import Slider from "@react-native-community/slider";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import { addRequest } from "../../../services/requestsService";

import styles, { colors } from "../../../styles/boatowners/requests/newRequestStyles";
import RequestStepper from "./newRequest/RequestStepper";
import BoatStep from "./newRequest/steps/BoatStep";
import DetailsStep from "./newRequest/steps/DetailsStep";
import LogisticsStep from "./newRequest/steps/LogisticsStep";
import ServiceStep from "./newRequest/steps/ServiceStep";
import useNewRequestForm from "./newRequest/useNewRequestForm";
import { startOfDay, isPastDay } from "./newRequest/useDeadlinePicker";
import { compressImage, compressVideo } from "../../../services/media/compress";
import DinghyAlert from "../../../services/DinghyAlert";
import {
  TRANSPORT_MODES,
  getTransportModeDisplayLabel,
  normalizeTransportMode,
  ownerTransports,
} from "../../../constants/transportModes";

/* -----------------------------
   Navigation helper
------------------------------ */
function findNavigatorWithRoute(nav, routeName) {
  let n = nav;
  while (n) {
    const st = n.getState?.();
    const names = st?.routeNames || [];
    if (Array.isArray(names) && names.includes(routeName)) return n;
    n = n.getParent?.();
  }
  return null;
}

/* -----------------------------
   Upload helpers
------------------------------ */
const REQUESTS_BUCKET = "requests";
const DISTANCE_PRESETS = [10, 30, 50, 100];
const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function guessExtFromUri(uri, fallback = "jpg") {
  const clean = String(uri || "").split("?")[0];
  const ext = (clean.split(".").pop() || "").toLowerCase();
  if (!ext || ext.includes("/")) return fallback;
  if (ext === "jpeg") return "jpg";
  return ext;
}

function contentTypeFromExt(ext) {
  const e = (ext || "").toLowerCase();
  if (e === "jpg" || e === "jpeg") return "image/jpeg";
  if (e === "png") return "image/png";
  if (e === "webp") return "image/webp";
  if (e === "heic") return "image/heic";
  if (e === "mp4" || e === "m4v") return "video/mp4";
  if (e === "mov") return "video/quicktime";
  return "application/octet-stream";
}

function makeFilePath({ ownerId, requestId, ext }) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${ownerId}/${requestId}/${Date.now()}_${rand}.${ext}`;
}

async function uploadMediaToSupabase(asset, ownerId, requestId) {
  if (!asset?.uri) return null;
  if (!ownerId) throw new Error("Mangler ownerId til upload.");
  if (!requestId) throw new Error("Mangler requestId til upload.");

  const type = asset.type === "video" ? "video" : "image";

  // Compress before upload
  const uploadUri =
    type === "video"
      ? await compressVideo(asset.uri)
      : await compressImage(asset.uri);

  const ext = guessExtFromUri(uploadUri, type === "video" ? "mp4" : "jpg");
  const contentType = contentTypeFromExt(ext);
  const filePath = makeFilePath({ ownerId, requestId, ext });

  const resp = await fetch(uploadUri);
  const arrayBuffer = await resp.arrayBuffer();

  const { error } = await supabase.storage.from(REQUESTS_BUCKET).upload(filePath, arrayBuffer, {
    contentType,
    upsert: false,
    cacheControl: "3600",
  });

  if (error) throw error;

  return { path: filePath, type };
}

function prettyMediaLabel(item, index) {
  const typeLabel = item.type === "video" ? "Video" : "Billede";
  return `${typeLabel} ${index + 1}`;
}

function toPositiveIntOrNull(v) {
  const n = Number.parseInt(String(v ?? ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function normalizeOwnerOnboardingDefaults(raw) {
  const src = raw && typeof raw === "object" ? raw : {};

  const label = String(src.default_location_label || src.home_base_label || "").trim();
  let lat = toFiniteOrNull(src.default_location_lat ?? src.home_base_lat);
  let lng = toFiniteOrNull(src.default_location_lng ?? src.home_base_lng);
  if (lat === 0 && lng === 0 && (!label || label === "0.00000, 0.00000")) {
    lat = null;
    lng = null;
  }
  const hasCoords = lat != null && lng != null;

  const location = hasCoords ? { lat, lng, label } : null;

  const defaultTransportMode = normalizeTransportMode(src.default_transport_mode);

  const distanceRaw = toPositiveIntOrNull(src.default_delivery_distance_km ?? src.distance_km);

  return {
    location,
    transportMode: defaultTransportMode,
    deliveryDistanceKm: distanceRaw ?? 30,
  };
}

function compactAddressLabel(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  const parts = raw
    .split(",")
    .map((p) => String(p || "").trim())
    .filter(Boolean);
  if (!parts.length) return raw;

  const first = parts[0] || "";
  const second = parts[1] || "";
  const street =
    /\d/.test(first) ? first : /^\d+[A-Za-z]?$/.test(second) ? `${first} ${second}`.trim() : first;

  let postalCity = "";
  for (let i = 0; i < parts.length; i += 1) {
    const p = parts[i];
    if (/^\d{3,5}\s+.+/.test(p)) {
      postalCity = p;
      break;
    }
    if (/^\d{3,5}$/.test(p)) {
      const next = parts[i + 1] || "";
      postalCity = next && !/^\d+$/.test(next) && !/^region\b/i.test(next) ? `${p} ${next}` : p;
      break;
    }
  }

  let country = "";
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = parts[i];
    if (!p || /^\d/.test(p) || /^region\b/i.test(p)) continue;
    country = p;
    break;
  }

  const out = [];
  const pushUnique = (v) => {
    const s = String(v || "").trim();
    if (!s) return;
    if (out.some((x) => x.toLowerCase() === s.toLowerCase())) return;
    out.push(s);
  };

  pushUnique(street);
  pushUnique(postalCity);
  pushUnique(country);

  return out.length ? out.join(", ") : raw;
}

/* -----------------------------
   UI helper
------------------------------ */
function SectionHeader({ icon, title }) {
  return (
    <View style={styles.sectionHeaderRow}>
      <View style={styles.sectionIconWrap}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

export default function NewRequestScreen({ navigation, route }) {
  const steps = ["Service & titel", "Båd", "Detaljer", "Logistik"];
  const [submitting, setSubmitting] = useState(false);
  const {
    ownerId,
    step,
    setStep,
    loading,
    requestTitle,
    setRequestTitle,
    description,
    setDescription,
    boat: {
      boats,
      boatId,
      setBoatId,
      boatSelectorOpen,
      setBoatSelectorOpen,
    },
    service: {
      serviceQuery,
      setServiceQuery,
      serviceSearchFocused,
      setServiceSearchFocused,
      selectedServices,
      leaves,
      filteredLeaves,
      selectedServiceIds,
      selectedServiceNames,
      suggestions,
      suggestionsLoading,
      canRequestSuggestions,
      suggestionsButtonHidden,
      requestSuggestions,
      findLeafForSuggestion,
      onPickService,
      onPickSuggestion,
    },
    media: {
      mediaAssets,
      removeAsset,
      pickMediaFromLibrary,
      openCameraMenu,
    },
    address: {
      picked,
      address,
      addressInputFocused,
      setAddressInputFocused,
      addressSuggestions,
      addressSuggestLoading,
      addressSuggestError,
      transportMode,
      setTransportMode,
      deliveryDistanceKm,
      setDeliveryDistanceKm,
      addressInputRef,
      pickedDisplayLabel,
      deliveryDistanceValue,
      applyAddressSuggestion,
      onChangeAddress,
      openMap,
    },
    deadline: {
      selectedOption,
      setSelectedOption,
      date,
      setDate,
      showDatePicker,
      setShowDatePicker,
      minDate,
      formattedDateLong,
      onChangeDate,
    },
    resetForm,
  } = useNewRequestForm({ navigation, route });

  const scrollRef = useRef(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [step]);

  const goToMyBoats = useCallback(() => {
    const navWithBoats = findNavigatorWithRoute(navigation, "OwnerBoats");
    if (navWithBoats) {
      navWithBoats.navigate("OwnerBoats", { from: "NewRequest" });
      return;
    }
    navigation.navigate("OwnerBoats", { from: "NewRequest" });
  }, [navigation]);

  /* Validation */
  const validateStep = useCallback(
    (idx) => {
      // step 0: Service & titel — requires at least one service
      if (idx === 0) return selectedServices.length > 0;

      // step 1: Båd — requires a boat selected
      if (idx === 1) return !!boatId;

      // step 2: Detaljer — no required fields
      if (idx === 2) return true;

      // step 3: Logistik — requires coords, transport valid, date valid
      if (idx === 3) {
        const hasCoords = toFiniteOrNull(picked?.lat) != null && toFiniteOrNull(picked?.lng) != null;
        if (!hasCoords) return false;
        if (ownerTransports(transportMode) && !deliveryDistanceValue) return false;
        if (selectedOption !== "Fleksibel") {
          if (!date) return false;
          if (isPastDay(date)) return false;
        }
        return true;
      }

      return true;
    },
    [
      picked,
      boatId,
      transportMode,
      deliveryDistanceValue,
      selectedServices.length,
      selectedOption,
      date,
    ]
  );

  const next = () => {
    if (step === 0) {
      if (selectedServices.length === 0) {
        return DinghyAlert.show("Tjek trin 1", "Vælg mindst én service.", { type: "info" });
      }
    }

    if (step === 1) {
      if (boats.length === 0) {
        return DinghyAlert.confirm(
          "Tilføj en båd",
          "For at oprette en serviceopgave skal du først tilføje en båd under Mine både.",
          {
            confirmLabel: "Gå til Mine både",
            onConfirm: goToMyBoats,
          }
        );
      }
      if (!boatId) return DinghyAlert.show("Tjek trin 2", "Vælg en båd.", { type: "info" });
    }

    // step 2 has no required fields — always passes

    if (step === 3) {
      const hasCoords = toFiniteOrNull(picked?.lat) != null && toFiniteOrNull(picked?.lng) != null;
      if (!hasCoords) return DinghyAlert.show("Tjek trin 4", "Vælg en placering (adresse eller kort).", { type: "info" });
      if (ownerTransports(transportMode) && !deliveryDistanceValue) {
        return DinghyAlert.show("Tjek trin 4", "Angiv hvor langt du maksimalt afleverer båden (km).", { type: "info" });
      }
      if (selectedOption !== "Fleksibel" && isPastDay(date)) {
        return DinghyAlert.show("Tjek trin 4", "Du kan ikke vælge en dato der er gået. Vælg i dag eller frem.", { type: "warning" });
      }
    }

    if (step <= steps.length - 1) setStep(step + 1);
  };

  const prev = () => {
    if (step > 0) setStep(step - 1);
  };

  const jumpBackTo = (idx) => {
    if (idx < step) setStep(idx);
  };

  /* Submit */
  const handleSave = async () => {
    if (!boatId) return DinghyAlert.show("Fejl", "Vælg en båd først.", { type: "danger" });
    if (selectedServices.length === 0) return DinghyAlert.show("Fejl", "Vælg mindst én service.", { type: "danger" });
    const pickedLat = toFiniteOrNull(picked?.lat);
    const pickedLng = toFiniteOrNull(picked?.lng);
    if (pickedLat == null || pickedLng == null) {
      return DinghyAlert.show("Vælg placering", "Vælg en placering (adresse eller kort).", { type: "info" });
    }
    if (ownerTransports(transportMode) && !deliveryDistanceValue) {
      return DinghyAlert.show("Fejl", "Angiv hvor langt du maksimalt afleverer båden (km).", { type: "danger" });
    }

    // ✅ blokér fortids-dato ved submit (double safety)
    if (selectedOption !== "Fleksibel") {
      if (isPastDay(date)) {
        return DinghyAlert.show("Ugyldig dato", "Du kan ikke oprette en serviceopgave til en dato der er gået.", { type: "warning" });
      }
    }

    try {
      setSubmitting(true);

      if (!ownerId) throw new Error("Ikke logget ind.");

      const location = {
        lat: pickedLat,
        lng: pickedLng,
        label: picked.label || "",
        geohash: geohashForLocation([pickedLat, pickedLng]),
      };

      // ✅ deadline = null hvis fleksibel, ellers startOfDay(dato)
      const deadlineISO =
        selectedOption === "Fleksibel" ? null : startOfDay(date).toISOString();
      const primaryService = selectedServices[0] || null;
      const mergedServiceName = selectedServiceNames.join(", ");
      const ownerDeliversBoat = ownerTransports(transportMode);
      const ownerDeliveryDistanceKm = ownerDeliversBoat ? deliveryDistanceValue : null;

      const reqPayload = {
        title: requestTitle.trim() || null,
        service_type: primaryService?.id || "",
        service_name: mergedServiceName || null,
        description: description?.trim() || "",
        deadline: deadlineISO,
        deadlineType: selectedOption,
        status: "open",
        image_url: null,
        location,
        owner_delivers_boat: ownerDeliversBoat,
        owner_delivery_distance_km: ownerDeliveryDistanceKm,
        payload: {
          title: requestTitle.trim() || null,
          service_types: selectedServices.map((s) => s.id),
          service_names: selectedServiceNames,
          services: selectedServices.map((s) => ({ id: s.id, name: s.name })),
          transport_mode: transportMode,
          owner_delivers_boat: ownerDeliversBoat,
          owner_delivery_distance_km: ownerDeliveryDistanceKm,
        },
      };

      const requestId = await addRequest(ownerId, boatId, reqPayload);
      if (!requestId) throw new Error("Kunne ikke få requestId tilbage fra addRequest.");

      // Upload medier
      let uploaded = [];
      if (mediaAssets.length > 0) {
        for (const a of mediaAssets.slice(0, MAX_MEDIA)) {
          const up = await uploadMediaToSupabase(a, ownerId, requestId);
          if (up?.path) uploaded.push(up);
        }

        const { error: updMediaErr } = await supabase
          .from("service_requests")
          .update({ media: uploaded })
          .eq("id", requestId);

        if (updMediaErr) throw updMediaErr;

        const firstImagePath = uploaded.find((x) => x.type === "image")?.path ?? null;
        if (firstImagePath) {
          const { error: updImgErr } = await supabase
            .from("service_requests")
            .update({ image_url: firstImagePath })
            .eq("id", requestId);

          if (updImgErr) throw updImgErr;
        }
      }

      DinghyAlert.show("Succes", "Opgave oprettet!", {
        type: "success",
        onPress: () => {
          resetForm();
          navigation.navigate("OwnerRoot", { screen: "OwnerJobs" });
        },
      });
    } catch (err) {
      console.error("Fejl ved oprettelse af request:", err);
      DinghyAlert.show("Fejl", err?.message || "Kunne ikke oprette opgaven.", { type: "danger" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  const canPrev = step > 0;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 84 : 0}
    >
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.headerWrap}>
          <View style={styles.headerIcon}>
            <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
          </View>
          <View style={styles.headerTextWrap}>
            <Text style={styles.header}>Opret ny serviceopgave</Text>
            <Text style={styles.headerSub}>
              Udfyld trin for trin - så matcher vi dig med den rette mekaniker.
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.card, { paddingVertical: 14 }]}
          onPress={() => navigation.navigate("WinterStorageRequest")}
          activeOpacity={0.92}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: "#EFF6FF",
                borderWidth: 1,
                borderColor: "#BFDBFE",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="snow-outline" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 15, fontWeight: "900" }}>
                Opret Vinteropbevaring
              </Text>
              <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 2 }}>
                Brug et separat flow til sæsonopbevaring, logistik, priser og dokumentation.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={styles._iconMuted.color} />
          </View>
        </TouchableOpacity>

        {/* Stepper */}
        <RequestStepper steps={steps} step={step} onJumpTo={jumpBackTo} />

        {/* STEP 0 – Service & titel */}
        {step === 0 && (
          <ServiceStep
            SectionHeader={SectionHeader}
            serviceQuery={serviceQuery}
            setServiceQuery={setServiceQuery}
            serviceSearchFocused={serviceSearchFocused}
            setServiceSearchFocused={setServiceSearchFocused}
            selectedServices={selectedServices}
            leaves={leaves}
            filteredLeaves={filteredLeaves}
            selectedServiceIds={selectedServiceIds}
            suggestions={suggestions}
            suggestionsLoading={suggestionsLoading}
            hasBoatSelected={!!boatId}
            canRequestSuggestions={canRequestSuggestions}
            suggestionsButtonHidden={suggestionsButtonHidden}
            onRequestSuggestions={requestSuggestions}
            onPickService={onPickService}
            onPickSuggestion={onPickSuggestion}
            findLeafForSuggestion={findLeafForSuggestion}
            requestTitle={requestTitle}
            setRequestTitle={setRequestTitle}
          />
        )}

        {/* STEP 1 – Båd */}
        {step === 1 && (
          <BoatStep
            SectionHeader={SectionHeader}
            boats={boats}
            boatId={boatId}
            boatSelectorOpen={boatSelectorOpen}
            setBoatId={setBoatId}
            setBoatSelectorOpen={setBoatSelectorOpen}
            goToMyBoats={goToMyBoats}
          />
        )}

        {/* STEP 2 – Detaljer */}
        {step === 2 && (
          <DetailsStep
            SectionHeader={SectionHeader}
            description={description}
            setDescription={setDescription}
            mediaAssets={mediaAssets}
            removeAsset={removeAsset}
            pickMediaFromLibrary={pickMediaFromLibrary}
            openCameraMenu={openCameraMenu}
            prettyMediaLabel={prettyMediaLabel}
          />
        )}

        {/* STEP 3 – Logistik */}
        {step === 3 && (
          <LogisticsStep
            SectionHeader={SectionHeader}
            address={address}
            onChangeAddress={onChangeAddress}
            addressInputRef={addressInputRef}
            addressInputFocused={addressInputFocused}
            setAddressInputFocused={setAddressInputFocused}
            picked={picked}
            addressSuggestLoading={addressSuggestLoading}
            addressSuggestError={addressSuggestError}
            addressSuggestions={addressSuggestions}
            applyAddressSuggestion={applyAddressSuggestion}
            openMap={openMap}
            transportMode={transportMode}
            setTransportMode={setTransportMode}
            deliveryDistanceKm={deliveryDistanceKm}
            setDeliveryDistanceKm={setDeliveryDistanceKm}
            deliveryDistanceValue={deliveryDistanceValue}
            distancePresets={DISTANCE_PRESETS}
            selectedOption={selectedOption}
            setSelectedOption={setSelectedOption}
            date={date}
            setDate={setDate}
            showDatePicker={showDatePicker}
            setShowDatePicker={setShowDatePicker}
            minDate={minDate}
            formattedDateLong={formattedDateLong}
            onChangeDate={onChangeDate}
            isPastDay={isPastDay}
          />
        )}

        {/* OPSUMMERING – fylder hele siden */}
        {step === steps.length && (
          <>
            <View style={styles.summaryPageHero}>
              <View style={styles.summaryPageIconWrap}>
                <Ionicons name="checkmark-circle" size={36} color={colors.primary} />
              </View>
              <Text style={styles.summaryPageTitle}>Klar til at sende!</Text>
              <Text style={styles.summaryPageSub}>
                Tjek oplysningerne nedenfor, og tryk "Gem opgave" når du er klar.
              </Text>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Service & titel</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="construct-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue} numberOfLines={2}>
                  {selectedServiceNames.length ? selectedServiceNames.join(", ") : "-"}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="create-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>{requestTitle?.trim() || "-"}</Text>
              </View>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Båd</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="boat-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>{boats.find((b) => b.id === boatId)?.name || "-"}</Text>
              </View>
            </View>

            <View style={styles.summaryPageCard}>
              <Text style={styles.summaryPageSection}>Logistik</Text>
              <View style={styles.summaryPageRow}>
                <Ionicons name="location-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue} numberOfLines={2}>{pickedDisplayLabel || picked?.label || "-"}</Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="swap-horizontal-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {getTransportModeDisplayLabel(transportMode, {
                    ownerDeliveryDistanceKm: deliveryDistanceValue,
                  })}
                </Text>
              </View>
              <View style={[styles.summaryPageRow, styles.summaryPageRowBorder]}>
                <Ionicons name="calendar-outline" size={15} color={styles._iconPrimary.color} />
                <Text style={styles.summaryPageValue}>
                  {selectedOption === "Fleksibel"
                    ? "Fleksibel"
                    : `${selectedOption} ${date.toLocaleDateString("da-DK")}`}
                </Text>
              </View>
            </View>

            {mediaAssets.length > 0 && (
              <View style={styles.summaryPageCard}>
                <Text style={styles.summaryPageSection}>Vedhæftninger</Text>
                <View style={styles.summaryPageRow}>
                  <Ionicons name="attach-outline" size={15} color={styles._iconPrimary.color} />
                  <Text style={styles.summaryPageValue}>
                    {mediaAssets.length} fil{mediaAssets.length !== 1 ? "er" : ""}
                  </Text>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Sticky wizard navigation */}
      <View style={styles.wizardNav}>
        <View style={styles.wizardRow}>
          <TouchableOpacity
            onPress={prev}
            disabled={!canPrev || submitting}
            style={[styles.wizardBtn, (!canPrev || submitting) && styles.wizardBtnDisabled]}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              <Ionicons name="arrow-back-outline" size={18} color={styles._iconText.color} />
              <Text style={styles.wizardBtnText}>Tilbage</Text>
            </View>
          </TouchableOpacity>

          {step === steps.length ? (
            <TouchableOpacity
              onPress={handleSave}
              disabled={submitting}
              style={[styles.wizardBtn, styles.wizardBtnPrimary, submitting && styles.wizardBtnDisabled]}
              activeOpacity={0.9}
            >
              <View style={styles.btnRow}>
                <Ionicons name="checkmark-circle-outline" size={18} color={styles._iconOnPrimary.color} />
                <Text style={[styles.wizardBtnText, styles.wizardBtnTextPrimary]}>
                  {submitting ? "Gemmer..." : "Gem opgave"}
                </Text>
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={next}
              style={[
                styles.wizardBtn,
                styles.wizardBtnPrimary,
                (!validateStep(step) || submitting) && styles.wizardBtnDisabled,
              ]}
              disabled={!validateStep(step) || submitting}
              activeOpacity={0.9}
            >
              <View style={styles.btnRow}>
                <Text style={[styles.wizardBtnText, styles.wizardBtnTextPrimary]}>Næste</Text>
                <Ionicons name="arrow-forward-outline" size={18} color={styles._iconOnPrimary.color} />
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
