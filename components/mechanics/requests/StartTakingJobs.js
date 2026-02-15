// components/mechanics/requests/StartTakingJobs.js
import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";
import { Feather } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles, { sliderColors } from "../../../styles/mechanics/requests/startTakingJobsStyles";
import { saveProviderProfile, setUserRole } from "../../../services/providersService";
import { logout } from "../../../services/authService";
import OnboardingHeader from "../../mechanics/onboarding/OnboardingHeader";

const TOTAL_STEPS = 3;
const PRESET_KM = [10, 30, 50, 100];

export default function StartTakingJobs({ navigation, route }) {
  const [uid, setUid] = useState(null);
  const [showIntro, setShowIntro] = useState(true);

  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}

  const [inlineError, setInlineError] = useState("");

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

  // ✅ Forhindrer dobbelt-alerts ved hurtige taps
  const exitAlertOpenRef = useRef(false);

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

  const geocodeAddress = useCallback(async (addr) => {
    try {
      if (!addr?.trim()) return null;

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return null;

      const results = await Location.geocodeAsync(addr.trim());
      if (!results?.length) return null;

      const { latitude, longitude } = results[0];
      return {
        lat: latitude,
        lng: longitude,
        geohash: geohashForLocation([latitude, longitude]),
      };
    } catch {
      return null;
    }
  }, []);

  // Modtag valgt placering fra MapPicker
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;
  useEffect(() => {
    const pl = pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked({ lat: pl.lat, lng: pl.lng, label: pl.label || "" });
      if (pl.label) setAddress(pl.label);
      setShowIntro(false);
      setInlineError("");
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  const openMap = useCallback(() => {
    const label = String(picked?.label || address || "").trim();
    const start =
      picked?.lat && picked?.lng ? { lat: picked.lat, lng: picked.lng, label } : undefined;
    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,
      returnKey: route?.key,
    });
  }, [navigation, picked, address, route?.name, route?.key]);

  // Luk flow (uden logout)
  const closeFlow = useCallback(() => {
    setInlineError("");
    if (navigation.canGoBack()) navigation.goBack();
    else setShowIntro(true);
  }, [navigation]);

  // ✅ Direkte logout (ingen ekstra confirm-alert)
  const doLogout = useCallback(async () => {
    try {
      await logout();
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke logge ud.");
    }
  }, []);

  /**
   * ✅ Kun på INTRO-siden:
   * X eller "Ikke nu" -> vis popup med Log ud
   */
  const confirmExitIntro = useCallback(() => {
    if (saving) return;
    if (exitAlertOpenRef.current) return;

    exitAlertOpenRef.current = true;

    Alert.alert(
      "Log ud?",
      "Vil du logge ud nu?",
      [
        {
          text: "Bliv",
          style: "cancel",
          onPress: () => {
            exitAlertOpenRef.current = false;
          },
        },
        {
          text: "Log ud",
          style: "destructive",
          onPress: async () => {
            exitAlertOpenRef.current = false;
            await doLogout();
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => {
          exitAlertOpenRef.current = false;
        },
      }
    );
  }, [saving, doLogout]);

  const validate = useCallback(() => {
    if (!uid) {
      Alert.alert("Ikke logget ind", "Log ind først.");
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

      if (picked?.lat && picked?.lng) {
        homeGeo = {
          lat: picked.lat,
          lng: picked.lng,
          geohash: geohashForLocation([picked.lat, picked.lng]),
        };
      } else {
        homeGeo = await geocodeAddress(address);
        if (!homeGeo) {
          setGeocoding(false);
          setSaving(false);
          setInlineError("Kunne ikke finde adressen. Vælg placeringen på kortet i stedet.");
          openMap();
          return;
        }
      }

      setGeocoding(false);

      const payload = {
        willing_to_travel_km: Math.round(km),
        base_address: (picked?.label || address || "").trim(),
        geo: homeGeo,
        active: true,
      };

      await saveProviderProfile(uid, payload);
      await setUserRole(uid, "provider");

      navigation.getParent()?.getParent()?.navigate("ChooseWork");
    } catch (e) {
      console.error("StartTakingJobs onNext error:", e);
      Alert.alert("Fejl", e?.message ?? "Noget gik galt.");
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [validate, uid, km, address, picked, geocodeAddress, navigation, openMap]);

  const onStart = useCallback(() => {
    setShowIntro(false);
  }, []);

  const openHelp = useCallback(() => {
    navigation.navigate("OnboardingHelp", {
      contactUrl: "https://www.harborhub.me/kontakt.html",
      guideUrl: "https://www.harborhub.me/faq.html",
    });
  }, [navigation]);

  /* =========================
     INTRO (Airbnb-ish “3 trin”)
  ========================= */
  if (showIntro) {
    return (
      <SafeAreaView style={styles.screen}>
        <OnboardingHeader
          step={0}
          total={TOTAL_STEPS}
          title="Kom i gang som mekaniker"
          subtitle="Det tager under 2 minutter. Du kan altid ændre det senere."
          onClose={confirmExitIntro}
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

          <TouchableOpacity onPress={confirmExitIntro} style={styles.secondaryBtn} disabled={saving}>
            <Text style={styles.secondaryBtnText}>Ikke nu</Text>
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
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <OnboardingHeader
          step={1}
          total={TOTAL_STEPS}
          title="Hvor kan du udføre opgaver?"
          subtitle="Vælg din base og rejseafstand."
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
              <TextInput
                placeholder="Fx Howitzvej 60, 2000 Frederiksberg"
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
              <Text style={styles.mapBtnText}>
                {picked ? "Redigér placering på kort" : "Vælg på kort"}
              </Text>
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

          <TouchableOpacity onPress={closeFlow} style={styles.secondaryBtn} disabled={saving}>
            <Text style={styles.secondaryBtnText}>Ikke nu</Text>
          </TouchableOpacity>

          <View style={{ height: 18 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
