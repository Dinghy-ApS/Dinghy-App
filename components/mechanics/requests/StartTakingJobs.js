// /components/mechanics/StartTakingJobs.js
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
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import styles, { sliderColors } from "../../../styles/mechanics/requests/startTakingJobsStyles";
import { saveProviderProfile, setUserRole } from "../../../services/providersService";

export default function StartTakingJobs({ navigation, route }) {
  // Supabase user id
  const [uid, setUid] = useState(null);

  // Intro vs. formular
  const [showIntro, setShowIntro] = useState(true);

  // Formular-state
  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

  // ✅ DEV: Log ud knap handler
  const onLogoutDev = useCallback(async () => {
    try {
      setSaving(true);
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      Alert.alert("Logget ud", "✅ Du er nu logget ud.");
      // App.js lytter på auth state, så navigation bør ske automatisk.
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke logge ud.");
    } finally {
      setSaving(false);
    }
  }, []);

  // Hent current user id fra Supabase
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data: sData, error: sErr } = await supabase.auth.getSession();
        if (sErr) throw sErr;

        const sessionUserId = sData?.session?.user?.id ?? null;

        if (!sessionUserId) {
          // fallback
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

      // (valgfrit) request permission - ofte ikke nødvendigt for geocodeAsync,
      // men nogle setups vil gerne have det.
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
  useEffect(() => {
    const pl = route?.params?.pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked({ lat: pl.lat, lng: pl.lng, label: pl.label || "" });
      if (pl.label) setAddress(pl.label);
      setShowIntro(false);
    }
  }, [route?.params?.pickedLocation]);

  const openMap = useCallback(() => {
    const start = picked ? { lat: picked.lat, lng: picked.lng } : undefined;
    navigation.navigate("MapPicker", { start, returnTo: "StartTakingJobs" });
  }, [navigation, picked]);

  const onNext = useCallback(async () => {
    if (!uid) {
      Alert.alert("Ikke logget ind", "Log ind først.");
      return;
    }

    if (!address.trim() && !picked) {
      Alert.alert("Adresse mangler", "Skriv din adresse eller vælg på kortet.");
      return;
    }

    setSaving(true);
    setGeocoding(true);

    try {
      // Baseadresse: brug valgt punkt eller geokod teksten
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
          Alert.alert("Kunne ikke finde adressen", "Vælg placeringen på kortet i stedet.");
          openMap();
          return;
        }
      }

      setGeocoding(false);

      // Gem provider onboarding data (Supabase)
      const payload = {
        willing_to_travel_km: Math.round(km),
        base_address: (picked?.label || address || "").trim(),
        geo: homeGeo, // jsonb
        active: true,
      };

      await saveProviderProfile(uid, payload);
      await setUserRole(uid, "provider");

      // videre i flow
      navigation.getParent()?.getParent()?.navigate("ChooseWork");
    } catch (e) {
      console.error("StartTakingJobs onNext error:", e);
      Alert.alert("Fejl", e?.message ?? "Noget gik galt.");
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [uid, km, address, picked, geocodeAddress, navigation, openMap]);

  const onSkip = useCallback(() => {
    setKm(30);
    setAddress("");
    setPicked(null);
    setShowIntro(true);
  }, []);

  /* ---------- RENDER ---------- */

  // Intro
  if (showIntro) {
    return (
      <View style={styles.introScreen}>
        <View style={styles.introCard}>
          <View style={styles.introBadge}>
            <Text style={styles.introBadgeText}>⚓️</Text>
          </View>

          <Text style={styles.introTitle}>Begynd at tjene penge</Text>
          <Text style={styles.introSub}>
            Fortæl hvor du arbejder fra, hvor langt du vil køre, og vælg dine ydelser.
          </Text>

          <TouchableOpacity
            onPress={() => setShowIntro(false)}
            style={styles.ctaBtn}
            disabled={saving}
          >
            <Text style={styles.ctaBtnText}>Kom i gang</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={onSkip} style={styles.altLinkBtn} disabled={saving}>
            <Text style={styles.altLinkText}>Jeg ønsker ikke at tjene penge</Text>
          </TouchableOpacity>

          {/* ✅ DEV: Log ud knap (synlig i intro) */}
          <TouchableOpacity onPress={onLogoutDev} style={{ marginTop: 12 }} disabled={saving}>
            <Text style={{ color: "#0A84FF", fontWeight: "700" }}>Log ud (dev)</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Formular
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.container}>
        <Text style={styles.stepLabel}>Sted</Text>
        <Text style={styles.header}>Hvor kan du udføre opgaver?</Text>
        <Text style={styles.subheader}>Jeg er villig til at rejse op til {kmLabel}</Text>

        <Slider
          value={km}
          onValueChange={setKm}
          minimumValue={0}
          maximumValue={200}
          step={1}
          minimumTrackTintColor={sliderColors.minimumTrack}
          maximumTrackTintColor={sliderColors.maximumTrack}
          thumbTintColor={sliderColors.thumb}
          accessibilityLabel="Maksimal afstand i kilometer"
          disabled={saving}
        />

        <Text style={styles.label}>Din adresse (eller vælg på kort)</Text>
        <View style={styles.inputWrapper}>
          <TextInput
            placeholder="Fx Howitzvej 60, 2000 Frederiksberg"
            value={address}
            onChangeText={setAddress}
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

        {picked?.label ? <Text style={styles.pickedLabel}>Valgt: {picked.label}</Text> : null}

        {geocoding && (
          <View style={styles.geoRow}>
            <ActivityIndicator />
            <Text style={styles.geoText}>Finder position for adressen…</Text>
          </View>
        )}

        <View style={{ flex: 1 }} />

        <TouchableOpacity
          onPress={onNext}
          disabled={saving}
          style={[styles.nextBtn, saving && { opacity: 0.7 }]}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.nextBtnText}>Næste</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={onSkip} style={styles.skipBtn} disabled={saving}>
          <Text style={styles.skipBtnText}>Jeg ønsker ikke at tjene penge</Text>
        </TouchableOpacity>

        {/* ✅ DEV: Log ud knap (synlig også i formular) */}
        <TouchableOpacity onPress={onLogoutDev} style={{ marginTop: 10 }} disabled={saving}>
          <Text style={{ color: "#0A84FF", fontWeight: "700", textAlign: "center" }}>
            Log ud (dev)
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
