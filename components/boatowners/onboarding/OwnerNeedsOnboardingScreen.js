import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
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
import {
  TRANSPORT_MODES,
  TRANSPORT_MODE_LABELS,
  TRANSPORT_MODE_DESCRIPTIONS,
  TRANSPORT_MODE_ICONS,
  normalizeTransportMode,
  ownerTransports,
} from "../../../constants/transportModes";

const TRANSPORT_CARD_ORDER = [
  TRANSPORT_MODES.PICKUP,
  TRANSPORT_MODES.ONSITE,
  TRANSPORT_MODES.DROPOFF,
  TRANSPORT_MODES.SAILING,
];
import { searchAddressSuggestions } from "../../../services/maps/addressAutocomplete";

const TOTAL_STEPS = 3;
const DISTANCE_PRESETS = [10, 30, 50, 100];

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function OwnerNeedsOnboardingScreen({ navigation, route }) {
  const fromProfile = !!route?.params?.fromProfile;
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}
  const [inlineError, setInlineError] = useState("");
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const suppressSuggestRef = useRef(false);
  const suggestReqRef = useRef(0);
  const addressInputRef = useRef(null);
  const [loadingPrefill, setLoadingPrefill] = useState(true);
  const [transportMode, setTransportMode] = useState(TRANSPORT_MODES.PICKUP);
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
          normalizeTransportMode(state?.default_transport_mode);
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

  const applyAddressSuggestion = useCallback((suggestion) => {
    const lat = toFiniteOrNull(suggestion?.lat);
    const lng = toFiniteOrNull(suggestion?.lng);
    if (lat == null || lng == null) return;
    const label = String(suggestion?.label || "").trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    suppressSuggestRef.current = true;
    setAddress(label);
    setPicked({ lat, lng, label });
    setAddressSuggestions([]);
    setAddressSuggestError("");
    setInlineError("");
    addressInputRef.current?.blur();
  }, []);

  const onChangeAddress = useCallback((text) => {
    setAddress(text);
    setAddressSuggestError("");
    if (inlineError) setInlineError("");
    if (picked && text.trim() !== String(picked?.label || "").trim()) setPicked(null);
    if (!text.trim()) setAddressSuggestions([]);
  }, [picked, inlineError]);

  useEffect(() => {
    const q = String(address || "").trim();
    if (suppressSuggestRef.current) {
      suppressSuggestRef.current = false;
      return;
    }
    if (q.length < 3) {
      setAddressSuggestions([]);
      setAddressSuggestLoading(false);
      return;
    }
    const reqId = ++suggestReqRef.current;
    setAddressSuggestLoading(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchAddressSuggestions(q, { limit: 6, preferDenmark: true });
        if (suggestReqRef.current !== reqId) return;
        setAddressSuggestions(results);
      } catch {
        if (suggestReqRef.current !== reqId) return;
        setAddressSuggestions([]);
        setAddressSuggestError("Kunne ikke hente adresseforslag.");
      } finally {
        if (suggestReqRef.current === reqId) setAddressSuggestLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [address]);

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
      returnTo: route?.name || "OwnerOnboardingNeeds",
      returnKey: route?.key,
    });
  }, [navigation, picked?.lat, picked?.lng, picked?.label, address, route?.key, route?.name]);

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
          ownerTransports(transportMode) ? Math.round(deliveryDistanceKm) : null,
      });

      if (fromProfile) {
        DinghyAlert.show("Gemt", "Dine standardoplysninger er opdateret.", { type: "success" });
        navigation.goBack();
        return;
      }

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
    fromProfile,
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
          step={fromProfile ? 0 : 2}
          total={TOTAL_STEPS}
          title={fromProfile ? "Opdater standardoplysninger" : "Standard detaljer"}
          subtitle={
            fromProfile
              ? "Opdater standardlokation og transportvalg. Det bruges som forvalg ved nye opgaver."
              : "Sæt standard lokation og transportvalg. Det bruges som forvalg ved nye opgaver."
          }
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
              <Ionicons name="search-outline" size={16} color="#9CA3AF" style={{ marginRight: 6 }} />
              <TextInput
                ref={addressInputRef}
                placeholder="Fx Skovshoved Havn, 2920 Charlottenlund"
                value={address}
                onChangeText={onChangeAddress}
                autoCapitalize="none"
                style={styles.input}
                returnKeyType="done"
                editable={!saving}
              />
            </View>

            {addressSuggestLoading && (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
                <ActivityIndicator size="small" color="#2563EB" />
                <Text style={{ fontSize: 13, color: "#6B7280" }}>Søger adresser…</Text>
              </View>
            )}

            {!!addressSuggestError && (
              <Text style={{ fontSize: 13, color: "#EF4444", marginTop: 4 }}>{addressSuggestError}</Text>
            )}

            {addressSuggestions.length > 0 && (
              <View style={suggestionS.list}>
                {addressSuggestions.map((item, idx) => (
                  <TouchableOpacity
                    key={item.id ?? idx}
                    style={[suggestionS.row, idx === addressSuggestions.length - 1 && suggestionS.rowLast]}
                    onPress={() => applyAddressSuggestion(item)}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="location-outline" size={14} color="#2563EB" style={{ marginRight: 8 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={suggestionS.title} numberOfLines={1}>
                        {item.shortLabel || item.label}
                      </Text>
                      {item.secondaryLabel ? (
                        <Text style={suggestionS.subtitle} numberOfLines={1}>{item.secondaryLabel}</Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <TouchableOpacity onPress={openMap} style={[styles.mapBtn, { marginTop: 14 }]} disabled={saving}>
              <Text style={styles.mapBtnText}>{picked ? "Redigér placering på kort" : "Vælg på kort"}</Text>
            </TouchableOpacity>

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
              {ownerTransports(transportMode) ? (
                <View style={styles.kmPill}>
                  <Text style={styles.kmPillText}>{deliveryLabel}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.sectionSub}>Vælg hvordan opgaven typisk håndteres. Det kan ændres per opgave.</Text>

            <View style={transportS.grid}>
              {TRANSPORT_CARD_ORDER.map((mode) => {
                const active = transportMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    style={[transportS.card, active && transportS.cardActive]}
                    onPress={() => setTransportMode(mode)}
                    disabled={saving}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={TRANSPORT_MODE_ICONS[mode]}
                      size={26}
                      color={active ? "#1E6FD9" : "#64748B"}
                    />
                    <Text style={[transportS.label, active && transportS.labelActive]}>
                      {TRANSPORT_MODE_LABELS[mode]}
                    </Text>
                    <Text style={transportS.description}>
                      {TRANSPORT_MODE_DESCRIPTIONS[mode]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {ownerTransports(transportMode) && (
              <>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
                  <Text style={styles.sectionSub}>Hvor langt vil du typisk aflevere båden?</Text>
                  <View style={{ backgroundColor: "#EFF6FF", borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 }}>
                    <Text style={{ fontSize: 15, fontWeight: "800", color: "#1E6FD9" }}>{Math.round(deliveryDistanceKm)} km</Text>
                  </View>
                </View>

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

const suggestionS = StyleSheet.create({
  list: {
    marginTop: 4,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  title: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111827",
  },
  subtitle: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 1,
  },
});

const transportS = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12,
    marginBottom: 4,
  },
  card: {
    width: "48%",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    padding: 14,
    gap: 6,
  },
  cardActive: {
    borderColor: "#1E6FD9",
    backgroundColor: "#EFF6FF",
  },
  label: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0F172A",
    lineHeight: 18,
  },
  labelActive: {
    color: "#1E6FD9",
  },
  description: {
    fontSize: 12,
    fontWeight: "500",
    color: "#64748B",
    lineHeight: 16,
  },
});
