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
  SafeAreaView,
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../supabase";
import styles, { sliderColors } from "../../../styles/mechanics/requests/startTakingJobsStyles";
import { saveProviderProfile, setUserRole } from "../../../services/providersService";

export default function StartTakingJobs({ navigation, route }) {
  const [uid, setUid] = useState(null);
  const [showIntro, setShowIntro] = useState(true);

  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}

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

      const payload = {
        willing_to_travel_km: Math.round(km),
        base_address: (picked?.label || address || "").trim(),
        geo: homeGeo,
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

  // Intro (bruger eksisterende styles: screen, scrollContent, card, headerTitle, subheader, nextBtn, skipBtn)
  if (showIntro) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.scrollContent}>
          <View style={styles.card}>

            <Text style={styles.headerTitle}>Begynd at tjene penge</Text>

            <Text style={styles.subheader}>
              Fortæl hvor du arbejder fra, hvor langt du vil køre, og vælg dine ydelser.
            </Text>

            <TouchableOpacity
              onPress={() => setShowIntro(false)}
              style={styles.nextBtn}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.nextBtnText}>Kom i gang</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={onSkip} style={styles.skipBtn} disabled={saving}>
              <Text style={styles.skipBtnText}>Jeg ønsker ikke at tjene penge</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Formular (matcher styles: screen, scrollContent, headerTitle, card, inputRow, input, mapBtn, pickedRow, bottomBar)
  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={{ flex: 1 }}>
          <View style={styles.scrollContent}>
            <View style={styles.header}>
              <Text style={styles.stepLabel}>Sted</Text>
              <Text style={styles.headerTitle}>Hvor kan du udføre opgaver?</Text>
              <Text style={styles.subheader}>Jeg er villig til at rejse op til {kmLabel}</Text>
            </View>

            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>Maks afstand</Text>
                <View style={styles.kmPill}>
                  <Text style={styles.kmPillText}>{kmLabel}</Text>
                </View>
              </View>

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

              <Text style={[styles.label, { marginTop: 14 }]}>Din adresse (eller vælg på kort)</Text>

              <View style={styles.inputRow}>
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
          </View>

          <View style={styles.bottomBar}>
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
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
