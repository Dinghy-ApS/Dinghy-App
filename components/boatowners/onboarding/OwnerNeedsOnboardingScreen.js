import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";

import styles, { sliderColors } from "../../../styles/mechanics/requests/startTakingJobsStyles";
import OnboardingHeader from "../../mechanics/onboarding/OnboardingHeader";
import {
  getOwnerOnboardingState,
  saveOwnerOnboardingPatch,
} from "../../../services/profile/ownerOnboardingService";
import DinghyAlert from "../../../services/DinghyAlert";

const TOTAL_STEPS = 3;
const DISTANCE_PRESETS = [10, 30, 50, 100];
const TRANSPORT_OWNER_DELIVERS = "owner_delivers";
const TRANSPORT_MECHANIC_COMES = "mechanic_comes";

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function OwnerNeedsOnboardingScreen({ navigation, route }) {
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}
  const [inlineError, setInlineError] = useState("");
  const [loadingPrefill, setLoadingPrefill] = useState(true);
  const [transportMode, setTransportMode] = useState(TRANSPORT_MECHANIC_COMES);
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState(30);

  const deliveryLabel = useMemo(() => `${Math.round(deliveryDistanceKm)} km`, [deliveryDistanceKm]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const state = await getOwnerOnboardingState();
        if (!alive) return;

        const label = String(state?.default_location_label || state?.home_base_label || "").trim();
        const lat = toFiniteOrNull(state?.default_location_lat ?? state?.home_base_lat);
        const lng = toFiniteOrNull(state?.default_location_lng ?? state?.home_base_lng);

        if (label) setAddress(label);
        if (lat != null && lng != null) {
          setPicked({ lat, lng, label });
        }

        const mode =
          String(state?.default_transport_mode || "").trim().toLowerCase() === TRANSPORT_OWNER_DELIVERS
            ? TRANSPORT_OWNER_DELIVERS
            : TRANSPORT_MECHANIC_COMES;
        setTransportMode(mode);

        const savedDistance = toFiniteOrNull(state?.default_delivery_distance_km ?? state?.distance_km);
        if (savedDistance != null && savedDistance > 0) setDeliveryDistanceKm(Math.round(savedDistance));
      } catch {
        // ignore prefill errors
      } finally {
        if (alive) setLoadingPrefill(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    const pl = pickedLocation;
    const lat = toFiniteOrNull(pl?.lat);
    const lng = toFiniteOrNull(pl?.lng);
    if (lat != null && lng != null) {
      setPicked({ lat, lng, label: pl?.label || "" });
      if (pl?.label) setAddress(pl.label);
      setInlineError("");
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  const geocodeAddress = useCallback(async (addr) => {
    try {
      if (!addr?.trim()) return null;
      const results = await Location.geocodeAsync(addr.trim());
      if (!results?.length) return null;
      const { latitude, longitude } = results[0];
      return { lat: latitude, lng: longitude };
    } catch {
      return null;
    }
  }, []);

  const openMap = useCallback(() => {
    const lat = toFiniteOrNull(picked?.lat);
    const lng = toFiniteOrNull(picked?.lng);
    const start = lat != null && lng != null ? { lat, lng, label: picked?.label || address || "" } : undefined;
    navigation.navigate("MapPicker", {
      start,
      returnTo: "OwnerOnboardingNeeds",
      returnKey: route?.key,
    });
  }, [navigation, picked?.lat, picked?.lng, picked?.label, address, route?.key]);

  const exitToOwnerHome = useCallback(() => {
    if (route?.params?.fromProfile && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("NewRequest");
  }, [navigation, route?.params?.fromProfile]);

  const backToPreviousStep = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("OwnerOnboardingStart");
  }, [navigation]);

  const validate = useCallback(() => {
    const lat = toFiniteOrNull(picked?.lat);
    const lng = toFiniteOrNull(picked?.lng);
    if (lat == null || lng == null || !(picked?.label || address.trim())) {
      setInlineError("Vælg en standard lokation på kortet.");
      return false;
    }
    setInlineError("");
    return true;
  }, [picked?.lat, picked?.lng, picked?.label, address]);

  const onNext = useCallback(async () => {
    if (!validate()) return;

    setSaving(true);
    setGeocoding(true);

    try {
      let base = null;
      let label = String(picked?.label || address || "").trim();

      const pickedLat = toFiniteOrNull(picked?.lat);
      const pickedLng = toFiniteOrNull(picked?.lng);

      if (pickedLat != null && pickedLng != null) {
        base = { lat: pickedLat, lng: pickedLng };
      } else {
        const geo = await geocodeAddress(address);
        if (!geo) {
          setInlineError("Kunne ikke finde adressen. Vælg placeringen på kortet i stedet.");
          openMap();
          return;
        }
        base = geo;
      }

      if (!label) label = `${base.lat.toFixed(5)}, ${base.lng.toFixed(5)}`;

      await saveOwnerOnboardingPatch({
        default_location_label: label,
        default_location_lat: base.lat,
        default_location_lng: base.lng,
        default_transport_mode: transportMode,
        default_delivery_distance_km:
          transportMode === TRANSPORT_OWNER_DELIVERS ? Math.round(deliveryDistanceKm) : null,
      });

      navigation.navigate("OwnerOnboardingReady");
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke gemme onboarding.", { type: "danger" });
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [
    validate,
    picked?.label,
    picked?.lat,
    picked?.lng,
    address,
    geocodeAddress,
    openMap,
    transportMode,
    deliveryDistanceKm,
    navigation,
  ]);

  const openHelp = useCallback(() => {
    navigation.navigate("OnboardingHelp", {
      contactUrl: "https://www.dinghy.dk/kontakt.html",
      guideUrl: "https://www.dinghy.dk/faq.html",
    });
  }, [navigation]);

  if (loadingPrefill) {
    return (
      <View style={styles.screen}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
          <Text style={{ marginTop: 8 }}>Indlæser…</Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <OnboardingHeader
          step={2}
          total={TOTAL_STEPS}
          title="Standard detaljer"
          subtitle="Sæt standard lokation og transportvalg. Det bruges som forvalg ved nye opgaver."
          onBack={backToPreviousStep}
          onClose={exitToOwnerHome}
          helpText="Har du spørgsmål?"
          onHelp={openHelp}
        />

        <ScrollView contentContainerStyle={styles.formContent} keyboardShouldPersistTaps="handled">
          {!!inlineError && (
            <View style={styles.inlineError}>
              <Text style={styles.inlineErrorText}>{inlineError}</Text>
            </View>
          )}

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Standard lokation</Text>
            <Text style={styles.sectionSub}>Lokationen sættes som standard i “Opret opgave”.</Text>

            <Text style={[styles.label, { marginTop: 14 }]}>Adresse</Text>
            <View style={styles.inputRow}>
              <TextInput
                placeholder="Fx Skovshoved Havn, 2920 Charlottenlund"
                value={address}
                onChangeText={(t) => {
                  setAddress(t);
                  if (inlineError) setInlineError("");
                }}
                autoCapitalize="none"
                style={styles.input}
                returnKeyType="done"
                editable={!saving}
              />
            </View>

            <TouchableOpacity onPress={openMap} style={styles.mapBtn} disabled={saving}>
              <Text style={styles.mapBtnText}>{picked ? "Redigér placering på kort" : "Vælg på kort"}</Text>
            </TouchableOpacity>

            {(picked?.label || address) ? (
              <View style={styles.pickedRow}>
                <Text style={styles.pickedLabel}>
                  {picked?.label ? `Valgt: ${picked.label}` : `Adresse: ${address}`}
                </Text>
              </View>
            ) : null}

            {geocoding && (
              <View style={styles.geoRow}>
                <ActivityIndicator />
                <Text style={styles.geoText}>Finder position for adressen…</Text>
              </View>
            )}
          </View>

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>Standard transportvalg</Text>
              {transportMode === TRANSPORT_OWNER_DELIVERS ? (
                <View style={styles.kmPill}>
                  <Text style={styles.kmPillText}>{deliveryLabel}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.sectionSub}>Vælg hvordan opgaven typisk håndteres. Det kan ændres per opgave.</Text>

            <View style={transportS.modeGrid}>
              <TouchableOpacity
                onPress={() => {
                  setTransportMode(TRANSPORT_MECHANIC_COMES);
                  if (inlineError) setInlineError("");
                }}
                style={[
                  transportS.modeCard,
                  transportMode === TRANSPORT_MECHANIC_COMES && transportS.modeCardOn,
                ]}
                disabled={saving}
                activeOpacity={0.85}
              >
                <View style={transportS.modeIconWrap}>
                  <Ionicons
                    name="home-outline"
                    size={18}
                    color={transportMode === TRANSPORT_MECHANIC_COMES ? "#0A84FF" : "#64748B"}
                  />
                </View>
                <View style={transportS.modeTextWrap}>
                  <Text style={[transportS.modeTitle, transportMode === TRANSPORT_MECHANIC_COMES && transportS.modeTitleOn]}>
                    Mekaniker kommer
                  </Text>
                  <Text style={transportS.modeSub}>Mekanikeren kommer til bådens lokation.</Text>
                </View>
                {transportMode === TRANSPORT_MECHANIC_COMES ? (
                  <Ionicons name="checkmark-circle" size={20} color="#0A84FF" />
                ) : null}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setTransportMode(TRANSPORT_OWNER_DELIVERS);
                  if (inlineError) setInlineError("");
                }}
                style={[
                  transportS.modeCard,
                  transportMode === TRANSPORT_OWNER_DELIVERS && transportS.modeCardOn,
                ]}
                disabled={saving}
                activeOpacity={0.85}
              >
                <View style={transportS.modeIconWrap}>
                  <Ionicons
                    name="car-outline"
                    size={18}
                    color={transportMode === TRANSPORT_OWNER_DELIVERS ? "#0A84FF" : "#64748B"}
                  />
                </View>
                <View style={transportS.modeTextWrap}>
                  <Text style={[transportS.modeTitle, transportMode === TRANSPORT_OWNER_DELIVERS && transportS.modeTitleOn]}>
                    Jeg afleverer båden
                  </Text>
                  <Text style={transportS.modeSub}>Du kører båden til værksted efter behov.</Text>
                </View>
                {transportMode === TRANSPORT_OWNER_DELIVERS ? (
                  <Ionicons name="checkmark-circle" size={20} color="#0A84FF" />
                ) : null}
              </TouchableOpacity>
            </View>

            {transportMode === TRANSPORT_OWNER_DELIVERS && (
              <>
                <Text style={[styles.sectionSub, { marginTop: 12 }]}>Hvor langt vil du typisk aflevere båden?</Text>

                <Slider
                  value={deliveryDistanceKm}
                  onValueChange={(v) => setDeliveryDistanceKm(Math.round(v))}
                  minimumValue={1}
                  maximumValue={200}
                  step={1}
                  minimumTrackTintColor={sliderColors.minimumTrack}
                  maximumTrackTintColor={sliderColors.maximumTrack}
                  thumbTintColor={sliderColors.thumb}
                  accessibilityLabel="Standard afstand i kilometer"
                  disabled={saving}
                />

                <View style={styles.presetRow}>
                  {DISTANCE_PRESETS.map((km) => {
                    const selected = Math.round(deliveryDistanceKm) === km;
                    return (
                      <TouchableOpacity
                        key={km}
                        onPress={() => setDeliveryDistanceKm(km)}
                        style={[styles.presetPill, selected && styles.presetPillOn]}
                        disabled={saving}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.presetPillText, selected && styles.presetPillTextOn]}>{km} km</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}
          </View>

          <View style={{ height: 16 }} />

          <TouchableOpacity onPress={onNext} disabled={saving} style={[styles.primaryBtn, saving && { opacity: 0.7 }]}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Næste</Text>}
          </TouchableOpacity>

          <View style={{ height: 18 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const transportS = StyleSheet.create({
  modeGrid: {
    marginTop: 12,
    gap: 10,
  },
  modeCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modeCardOn: {
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
  },
  modeIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  modeTextWrap: { flex: 1 },
  modeTitle: {
    fontSize: 15,
    fontWeight: "900",
    color: "#111827",
  },
  modeTitleOn: { color: "#0A84FF" },
  modeSub: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
    lineHeight: 17,
  },
});
