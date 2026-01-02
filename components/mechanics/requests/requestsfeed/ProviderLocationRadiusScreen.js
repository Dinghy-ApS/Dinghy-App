// /components/mechanics/ProviderLocationRadiusScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";

import { supabase } from "../../../../supabase";
import styles, { sliderColors } from "../../../../styles/mechanics/requests/startTakingJobsStyles";
import { getProviderProfile, saveProviderProfile } from "../../../../services/providersService";

export default function ProviderLocationRadiusScreen({ navigation, route }) {
  // Supabase user id
  const [uid, setUid] = useState(null);

  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

  // Hent current user id fra Supabase
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data: sData, error: sErr } = await supabase.auth.getSession();
        if (sErr) throw sErr;

        const sessionUserId = sData?.session?.user?.id ?? null;
        if (sessionUserId) {
          if (alive) setUid(sessionUserId);
          return;
        }

        const { data: uData, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;
        if (alive) setUid(uData?.user?.id ?? null);
      } catch (e) {
        console.warn("ProviderLocationRadius: kunne ikke hente user:", e?.message || e);
        if (alive) setUid(null);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  // preload fra Supabase provider-profil
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (!uid) return;

        const p = await getProviderProfile(uid);
        if (!alive || !p) return;

        // understøt både snake_case og camelCase (i tilfælde af blanding under migration)
        const kRaw = p?.willing_to_travel_km ?? p?.willingToTravelKm ?? 30;
        const k = Number.isFinite(Number(kRaw)) ? Number(kRaw) : 30;
        if (alive) setKm(k);

        const addr = p?.base_address ?? p?.baseAddress ?? "";
        if (alive && addr) setAddress(String(addr));

        const g = p?.geo || null;
        if (alive && g?.lat && g?.lng) {
          setPicked({
            lat: g.lat,
            lng: g.lng,
            label: String(addr || ""),
          });
        }
      } catch (e) {
        console.warn("ProviderLocationRadius: preload fejlede:", e?.message || e);
      }
    })();

    return () => {
      alive = false;
    };
  }, [uid]);

  const geocodeAddress = useCallback(async (addr) => {
    try {
      if (!addr?.trim()) return null;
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
    }
  }, [route?.params?.pickedLocation]);

  const openMap = useCallback(() => {
    const start = picked ? { lat: picked.lat, lng: picked.lng } : undefined;
    navigation.navigate("MapPicker", { start, returnTo: "ProviderLocationRadius" });
  }, [navigation, picked]);

  const onSave = useCallback(async () => {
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

      // Gem i providers (Supabase). Match jeres nuværende schema (snake_case)
      await saveProviderProfile(uid, {
        willing_to_travel_km: Math.round(km),
        base_address: (picked?.label || address || "").trim(),
        geo: homeGeo, // jsonb
        active: true,
      });

      navigation.goBack();
    } catch (e) {
      console.error("ProviderLocationRadius onSave error:", e);
      Alert.alert("Fejl", e?.message ?? "Noget gik galt.");
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [uid, km, address, picked, geocodeAddress, navigation, openMap]);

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
          disabled={saving}
          accessibilityLabel="Maksimal afstand i kilometer"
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

        <TouchableOpacity
          onPress={openMap}
          style={styles.mapBtn}
          activeOpacity={0.85}
          disabled={saving}
        >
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
          onPress={onSave}
          disabled={saving}
          style={[styles.nextBtn, saving && { opacity: 0.7 }]}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.nextBtnText}>Gem</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.skipBtn}
          disabled={saving}
          activeOpacity={0.85}
        >
          <Text style={styles.skipBtnText}>Annuller</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
