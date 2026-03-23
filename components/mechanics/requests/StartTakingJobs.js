// components/mechanics/requests/StartTakingJobs.js
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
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
} from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";
import { Feather, Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles, { sliderColors } from "../../../styles/mechanics/requests/startTakingJobsStyles";
import { saveProviderProfile, setUserRole } from "../../../services/providersService";
import { searchAddressSuggestions } from "../../../services/maps/addressAutocomplete";
import OnboardingHeader from "../../mechanics/onboarding/OnboardingHeader";

const TOTAL_STEPS = 3;
const PRESET_KM = [10, 30, 50, 100];
const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function StartTakingJobs({ navigation, route }) {
  const [uid, setUid] = useState(null);
  const [showIntro, setShowIntro] = useState(true);

  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const [inlineError, setInlineError] = useState("");
  const suppressAddressSuggestRef = useRef(false);
  const addressSuggestReqRef = useRef(0);

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data: sData, error: sErr } = await supabase.auth.getSession();
        if (sErr) throw sErr;

        const sessionUserId = sData?.session?.user?.id ?? null;

        if (!sessionUserId) {
          const { data: uData, error: uErr } = await supabase.auth.getUser();
          if (uErr) throw uErr;
          if (alive) setUid(uData?.user?.id ?? null);
          return;
        }

        if (alive) setUid(sessionUserId);
      } catch (e) {
        console.warn("StartTakingJobs: kunne ikke hente supabase user:", e?.message);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const applyAddressSuggestion = useCallback((suggestion) => {
    const lat = toFiniteOrNull(suggestion?.lat);
    const lng = toFiniteOrNull(suggestion?.lng);
    if (lat == null || lng == null) return false;

    const label = String(suggestion?.label || "").trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    suppressAddressSuggestRef.current = true;
    setAddress(label);
    setPicked({ lat, lng, label });
    setAddressSuggestions([]);
    setAddressSuggestError("");
    setInlineError("");
    return true;
  }, []);

  const onChangeAddress = useCallback(
    (text) => {
      const next = String(text || "");
      setAddress(next);
      setAddressSuggestError("");
      if (inlineError) setInlineError("");

      const currentLabel = String(picked?.label || "").trim();
      if (picked && next.trim() !== currentLabel) {
        setPicked(null);
      }

      if (!next.trim()) {
        setAddressSuggestions([]);
      }
    },
    [inlineError, picked]
  );

  useEffect(() => {
    const q = String(address || "").trim();

    if (suppressAddressSuggestRef.current) {
      suppressAddressSuggestRef.current = false;
      return;
    }

    if (q.length < ADDRESS_SUGGEST_MIN_QUERY) {
      setAddressSuggestions([]);
      setAddressSuggestLoading(false);
      setAddressSuggestError("");
      return;
    }

    const reqId = addressSuggestReqRef.current + 1;
    addressSuggestReqRef.current = reqId;
    setAddressSuggestLoading(true);
    setAddressSuggestError("");

    const timer = setTimeout(async () => {
      try {
        const results = await searchAddressSuggestions(q, { limit: 6, preferDenmark: true });
        if (addressSuggestReqRef.current !== reqId) return;
        setAddressSuggestions(results);
      } catch (err) {
        if (addressSuggestReqRef.current !== reqId) return;
        setAddressSuggestions([]);
        setAddressSuggestError("Kunne ikke hente adresseforslag lige nu.");
      } finally {
        if (addressSuggestReqRef.current === reqId) {
          setAddressSuggestLoading(false);
        }
      }
    }, ADDRESS_SUGGEST_DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [address]);

  const resolveAddress = useCallback(
    async (inputAddress) => {
      const query = String(inputAddress || "").trim();
      if (!query) return null;

      const queryLower = query.toLowerCase();
      const exact = addressSuggestions.find((s) => {
        const l = String(s?.label || "").trim().toLowerCase();
        const short = String(s?.shortLabel || "").trim().toLowerCase();
        return l === queryLower || short === queryLower;
      });
      if (exact) {
        const lat = toFiniteOrNull(exact?.lat);
        const lng = toFiniteOrNull(exact?.lng);
        if (lat != null && lng != null) {
          return {
            lat,
            lng,
            label: String(exact?.label || query).trim() || query,
          };
        }
      }

      try {
        const top = await searchAddressSuggestions(query, { limit: 1, preferDenmark: true });
        const best = top?.[0] || null;
        const lat = toFiniteOrNull(best?.lat);
        const lng = toFiniteOrNull(best?.lng);
        if (lat != null && lng != null) {
          return {
            lat,
            lng,
            label: String(best?.label || query).trim() || query,
          };
        }
      } catch {
        // Fallback til expo geocode ved netværks-/API-fejl.
      }

      try {
        const results = await Location.geocodeAsync(query);
        if (!results?.length) return null;
        const lat = toFiniteOrNull(results[0]?.latitude);
        const lng = toFiniteOrNull(results[0]?.longitude);
        if (lat == null || lng == null) return null;
        return { lat, lng, label: query };
      } catch {
        return null;
      }
    },
    [addressSuggestions]
  );

  // Modtag valgt placering fra MapPicker
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    const pl = pickedLocation;
    const lat = toFiniteOrNull(pl?.lat);
    const lng = toFiniteOrNull(pl?.lng);
    if (lat != null && lng != null) {
      suppressAddressSuggestRef.current = true;
      setPicked({ lat, lng, label: pl?.label || "" });
      if (pl.label) setAddress(pl.label);
      setAddressSuggestions([]);
      setAddressSuggestError("");
      setShowIntro(false);
      setInlineError("");
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  const openMap = useCallback(() => {
    const label = String(picked?.label || address || "").trim();
    const lat = toFiniteOrNull(picked?.lat);
    const lng = toFiniteOrNull(picked?.lng);
    const start = lat != null && lng != null ? { lat, lng, label } : undefined;
    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,
      returnKey: route?.key,
    });
  }, [navigation, picked, address, route?.name, route?.key]);

  const useTypedAddress = useCallback(async () => {
    const query = String(address || "").trim();
    if (!query) {
      setInlineError("Skriv din adresse eller vælg din placering på kortet.");
      return;
    }

    setResolvingAddress(true);
    setInlineError("");
    try {
      const resolved = await resolveAddress(query);
      if (!resolved || !applyAddressSuggestion(resolved)) {
        setInlineError("Kunne ikke finde adressen. Vælg placeringen på kortet i stedet.");
        openMap();
        return;
      }
    } finally {
      setResolvingAddress(false);
    }
  }, [address, resolveAddress, applyAddressSuggestion, openMap]);

  // Luk onboarding-flow og gå til jobs feed. Onboarding vises igen ved næste login,
  // hvis profil-data (geo/services) stadig er ufuldstændige.
  const closeFlow = useCallback(() => {
    setInlineError("");
    if (route?.params?.fromProfile && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("JobsFeed");
  }, [navigation, route?.params?.fromProfile]);

  const validate = useCallback(() => {
    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind først.", { type: "danger" });
      return false;
    }
    if (!address.trim() && !picked) {
      setInlineError("Skriv din adresse eller vælg din placering på kortet.");
      return false;
    }
    setInlineError("");
    return true;
  }, [uid, address, picked]);

  const onNext = useCallback(async () => {
    if (!validate()) return;

    setSaving(true);
    setGeocoding(true);

    try {
      let homeGeo = null;
      let baseAddress = String(picked?.label || address || "").trim();
      const pickedLat = toFiniteOrNull(picked?.lat);
      const pickedLng = toFiniteOrNull(picked?.lng);

      if (pickedLat != null && pickedLng != null) {
        homeGeo = {
          lat: pickedLat,
          lng: pickedLng,
          geohash: geohashForLocation([pickedLat, pickedLng]),
        };
      } else {
        const resolved = await resolveAddress(address);
        if (!resolved) {
          setGeocoding(false);
          setSaving(false);
          setInlineError("Kunne ikke finde adressen. Vælg placeringen på kortet i stedet.");
          openMap();
          return;
        }
        baseAddress = String(resolved?.label || address || "").trim();
        homeGeo = {
          lat: resolved.lat,
          lng: resolved.lng,
          geohash: geohashForLocation([resolved.lat, resolved.lng]),
        };
        applyAddressSuggestion(resolved);
      }

      setGeocoding(false);

      const payload = {
        willing_to_travel_km: Math.round(km),
        base_address: baseAddress,
        geo: homeGeo,
        active: true,
      };

      await saveProviderProfile(uid, payload);
      await setUserRole(uid, "provider");

      navigation.getParent()?.getParent()?.navigate("ChooseWork");
    } catch (e) {
      console.error("StartTakingJobs onNext error:", e);
      DinghyAlert.show("Fejl", e?.message ?? "Noget gik galt.", { type: "danger" });
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [validate, uid, km, address, picked, navigation, openMap, resolveAddress, applyAddressSuggestion]);

  const onStart = useCallback(() => {
    setShowIntro(false);
  }, []);

  const backToIntro = useCallback(() => {
    setInlineError("");
    setShowIntro(true);
  }, []);

  const openHelp = useCallback(() => {
    navigation.navigate("OnboardingHelp", {
      contactUrl: "https://www.dinghy.dk/kontakt.html",
      guideUrl: "https://www.dinghy.dk/faq.html",
    });
  }, [navigation]);

  /* =========================
     INTRO (Airbnb-ish "3 trin")
  ========================= */
  if (showIntro) {
    return (
      <SafeAreaView style={styles.screen}>
        <OnboardingHeader
          step={0}
          total={TOTAL_STEPS}
          title="Kom i gang som mekaniker"
          subtitle="Det tager under 2 minutter. Du kan altid ændre det senere."
          onClose={closeFlow}
          helpText="Har du spørgsmål?"
          onHelp={openHelp}
        />

        <ScrollView contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
          <View style={styles.introStepsCard}>
            <Text style={styles.introBigTitle}>Sådan starter du</Text>

            {/* STEP 1 */}
            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>1</Text>
              </View>

              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Vælg dit område</Text>
                <Text style={styles.stepDesc}>
                  Fortæl hvor du arbejder fra og hvor langt du vil køre.
                </Text>
              </View>

              <View style={styles.stepIcon}>
                <Feather name="map-pin" size={18} color={styles._primary.color} />
              </View>
            </View>

            <View style={styles.stepDivider} />

            {/* STEP 2 */}
            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>2</Text>
              </View>

              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Vælg dine ydelser</Text>
                <Text style={styles.stepDesc}>Gør det nemt for kunder at finde dig.</Text>
              </View>

              <View style={styles.stepIcon}>
                <Feather name="tool" size={18} color={styles._primary.color} />
              </View>
            </View>

            <View style={styles.stepDivider} />

            {/* STEP 3 */}
            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>3</Text>
              </View>

              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Gå live</Text>
                <Text style={styles.stepDesc}>Når du er klar, kan du begynde at tage opgaver.</Text>
              </View>

              <View style={styles.stepIcon}>
                <Feather name="check-circle" size={18} color={styles._primary.color} />
              </View>
            </View>
          </View>

          <View style={{ height: 14 }} />

          <TouchableOpacity onPress={onStart} style={styles.primaryBtn} disabled={saving}>
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryBtnText}>Kom i gang</Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  /* =========================
     TRIN 1: STED
  ========================= */
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <OnboardingHeader
          step={1}
          total={TOTAL_STEPS}
          title="Hvor kan du udføre opgaver?"
          subtitle="Vælg din base og rejseafstand."
          onBack={backToIntro}
          onClose={closeFlow}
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
            <Text style={styles.sectionTitle}>Din base</Text>
            <Text style={styles.sectionSub}>Din adresse deles først efter en aftale.</Text>

            <Text style={[styles.label, { marginTop: 14 }]}>Adresse</Text>
            <View style={styles.inputRow}>
              <Ionicons name="search-outline" size={18} color={styles._primary.color} />
              <TextInput
                value={address}
                onChangeText={onChangeAddress}
                autoCapitalize="none"
                style={styles.input}
                returnKeyType="done"
                autoCorrect={false}
                editable={!saving}
              />
            </View>
            <Text style={styles.addressHintText}>
              Skriv adresse og vælg et forslag, eller vælg placering direkte på kortet.
            </Text>

            {addressSuggestLoading ? (
              <View style={styles.addressSuggestStateRow}>
                <ActivityIndicator size="small" color={styles._primary.color} />
                <Text style={styles.addressSuggestStateText}>Søger adresser…</Text>
              </View>
            ) : null}

            {!!addressSuggestError ? (
              <Text style={styles.addressSuggestErrorText}>{addressSuggestError}</Text>
            ) : null}

            {addressSuggestions.length > 0 ? (
              <View style={styles.addressSuggestionsList}>
                {addressSuggestions.map((item, idx) => (
                  <TouchableOpacity
                    key={item.id}
                    style={[
                      styles.addressSuggestionRow,
                      idx === addressSuggestions.length - 1 && styles.addressSuggestionRowLast,
                    ]}
                    activeOpacity={0.9}
                    onPress={() => applyAddressSuggestion(item)}
                  >
                    <View style={styles.addressSuggestionIconWrap}>
                      <Ionicons name="location-outline" size={15} color={styles._primary.color} />
                    </View>
                    <View style={styles.addressSuggestionTextWrap}>
                      <Text style={styles.addressSuggestionTitle} numberOfLines={1}>
                        {item.shortLabel || item.label}
                      </Text>
                      {item.secondaryLabel ? (
                        <Text style={styles.addressSuggestionSubtitle} numberOfLines={1}>
                          {item.secondaryLabel}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            <View style={styles.mapBtnRow}>
              <TouchableOpacity
                onPress={useTypedAddress}
                disabled={saving || resolvingAddress}
                style={[styles.outlineBtn, styles.btnBig]}
                activeOpacity={0.9}
              >
                <View style={styles.btnRow}>
                  {resolvingAddress ? (
                    <ActivityIndicator size="small" color={styles._primary.color} />
                  ) : (
                    <Ionicons name="pin-outline" size={18} color={styles._primary.color} />
                  )}
                  <Text style={styles.outlineBtnText}>
                    {resolvingAddress ? "Finder adresse..." : "Brug adressen"}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity onPress={openMap} style={[styles.mapBtn, styles.btnBig]} disabled={saving}>
                <View style={styles.btnRow}>
                  <Ionicons name="map-outline" size={18} color="#fff" />
                  <Text style={styles.mapBtnText}>
                    {picked ? "Redigér på kort" : "Vælg på kort"}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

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
              <Text style={styles.sectionTitle}>Rejseafstand</Text>
              <View style={styles.kmPill}>
                <Text style={styles.kmPillText}>{kmLabel}</Text>
              </View>
            </View>

            <Text style={styles.sectionSub}>Hvor langt er du typisk villig til at køre?</Text>

            <Slider
              value={km}
              onValueChange={(v) => {
                setKm(v);
                if (inlineError) setInlineError("");
              }}
              minimumValue={0}
              maximumValue={200}
              step={1}
              minimumTrackTintColor={sliderColors.minimumTrack}
              maximumTrackTintColor={sliderColors.maximumTrack}
              thumbTintColor={sliderColors.thumb}
              accessibilityLabel="Maksimal afstand i kilometer"
              disabled={saving}
            />

            <View style={styles.presetRow}>
              {PRESET_KM.map((v) => {
                const on = Math.round(km) === v;
                return (
                  <TouchableOpacity
                    key={v}
                    onPress={() => setKm(v)}
                    style={[styles.presetPill, on && styles.presetPillOn]}
                    disabled={saving}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.presetPillText, on && styles.presetPillTextOn]}>
                      {v} km
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ height: 16 }} />

          <TouchableOpacity
            onPress={onNext}
            disabled={saving}
            style={[styles.primaryBtn, saving && { opacity: 0.7 }]}
          >
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Næste</Text>}
          </TouchableOpacity>

          <View style={{ height: 18 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
