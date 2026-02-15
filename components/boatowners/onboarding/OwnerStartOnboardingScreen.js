import React, { useEffect, useState, useCallback, useMemo } from "react";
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
import { Feather } from "@expo/vector-icons";

import styles, { sliderColors } from "../../../styles/mechanics/requests/startTakingJobsStyles";
import OnboardingHeader from "../../mechanics/onboarding/OnboardingHeader";
import {
  getOwnerOnboardingState,
  saveOwnerOnboardingPatch,
} from "../../../services/profile/ownerOnboardingService";

const TOTAL_STEPS = 3;
const PRESET_KM = [10, 30, 50, 100];

export default function OwnerStartOnboardingScreen({ navigation, route }) {
  const [showIntro, setShowIntro] = useState(true);

  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}
  const [inlineError, setInlineError] = useState("");
  const [loadingPrefill, setLoadingPrefill] = useState(true);

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const state = await getOwnerOnboardingState();
        if (!alive) return;

        if (state?.distance_km != null) setKm(Number(state.distance_km) || 30);
        if (state?.home_base_label) setAddress(String(state.home_base_label));
        if (state?.home_base_lat != null && state?.home_base_lng != null) {
          setPicked({
            lat: Number(state.home_base_lat),
            lng: Number(state.home_base_lng),
            label: String(state.home_base_label || ""),
          });
        }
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

  useEffect(() => {
    const pl = route?.params?.pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked({ lat: pl.lat, lng: pl.lng, label: pl.label || "" });
      if (pl.label) setAddress(pl.label);
      setShowIntro(false);
      setInlineError("");
    }
  }, [route?.params?.pickedLocation]);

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
    const start = picked ? { lat: picked.lat, lng: picked.lng, label: picked.label } : undefined;
    navigation.navigate("MapPicker", {
      start,
      returnTo: "OwnerOnboardingStart",
      returnKey: route?.key,
    });
  }, [navigation, picked, route?.key]);

  const exitToOwnerHome = useCallback(() => {
    if (route?.params?.fromProfile && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("NewRequest");
  }, [navigation, route?.params?.fromProfile]);

  const validate = useCallback(() => {
    if (!picked?.lat || !picked?.lng || !(picked?.label || address.trim())) {
      setInlineError("Vælg hjemmehavn/base på kortet.");
      return false;
    }
    setInlineError("");
    return true;
  }, [picked, address]);

  const onNext = useCallback(async () => {
    if (!validate()) return;

    setSaving(true);
    setGeocoding(true);

    try {
      let base = null;
      let label = (picked?.label || address || "").trim();

      if (picked?.lat && picked?.lng) {
        base = { lat: Number(picked.lat), lng: Number(picked.lng) };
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
        home_base_label: label,
        home_base_lat: base.lat,
        home_base_lng: base.lng,
        distance_km: Math.round(km),
      });

      navigation.navigate("OwnerOnboardingNeeds");
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke gemme onboarding.");
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [validate, picked, address, km, geocodeAddress, openMap, navigation]);

  const onStart = useCallback(() => {
    setShowIntro(false);
  }, []);

  const openHelp = useCallback(() => {
    navigation.navigate("OnboardingHelp", {
      contactUrl: "https://www.harborhub.me/kontakt.html",
      guideUrl: "https://www.harborhub.me/faq.html",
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

  if (showIntro) {
    return (
      <SafeAreaView style={styles.screen}>
        <OnboardingHeader
          step={0}
          total={TOTAL_STEPS}
          title="Kom i gang som bådejer"
          subtitle="Det tager under 2 minutter. Du kan altid ændre det senere."
          onClose={exitToOwnerHome}
          helpText="Har du spørgsmål?"
          onHelp={openHelp}
        />

        <ScrollView contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
          <View style={styles.introStepsCard}>
            <Text style={styles.introBigTitle}>Sådan starter du</Text>

            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>1</Text>
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Tilføj din båd</Text>
                <Text style={styles.stepDesc}>Indtast grundinfo om båden.</Text>
              </View>
              <View style={styles.stepIcon}>
                <Feather name="anchor" size={18} color={styles._primary.color} />
              </View>
            </View>

            <View style={styles.stepDivider} />

            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>2</Text>
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Vælg behov & præferencer</Text>
                <Text style={styles.stepDesc}>Fortæl hvad du typisk skal have hjælp til.</Text>
              </View>
              <View style={styles.stepIcon}>
                <Feather name="tool" size={18} color={styles._primary.color} />
              </View>
            </View>

            <View style={styles.stepDivider} />

            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>3</Text>
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Gå live</Text>
                <Text style={styles.stepDesc}>Du kan nu oprette og tilgå opgaver.</Text>
              </View>
              <View style={styles.stepIcon}>
                <Feather name="check-circle" size={18} color={styles._primary.color} />
              </View>
            </View>
          </View>

          <View style={{ height: 14 }} />

          <TouchableOpacity onPress={onStart} style={styles.primaryBtn} disabled={saving}>
            <Text style={styles.primaryBtnText}>Kom i gang</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={exitToOwnerHome} style={styles.secondaryBtn} disabled={saving}>
            <Text style={styles.secondaryBtnText}>Ikke nu</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <OnboardingHeader
          step={1}
          total={TOTAL_STEPS}
          title="Hvor ligger din båd?"
          subtitle="Vælg din hjemmehavn/base og hvor langt du typisk kan flytte båden eller transportere den."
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
            <Text style={styles.sectionTitle}>Hjemmehavn / Base</Text>
            <Text style={styles.sectionSub}>Din præcise placering deles først efter en aftale.</Text>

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
              <Text style={styles.sectionTitle}>Afstand</Text>
              <View style={styles.kmPill}>
                <Text style={styles.kmPillText}>{kmLabel}</Text>
              </View>
            </View>

            <Text style={styles.sectionSub}>
              Hvor langt er du typisk villig til at flytte båden/transportere den?
            </Text>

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
              accessibilityLabel="Afstand i kilometer"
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
                    <Text style={[styles.presetPillText, on && styles.presetPillTextOn]}>{v} km</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={{ height: 16 }} />

          <TouchableOpacity onPress={onNext} disabled={saving} style={[styles.primaryBtn, saving && { opacity: 0.7 }]}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Næste</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={exitToOwnerHome} style={styles.secondaryBtn} disabled={saving}>
            <Text style={styles.secondaryBtnText}>Ikke nu</Text>
          </TouchableOpacity>

          <View style={{ height: 18 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
