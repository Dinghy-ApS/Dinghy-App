// components/mechanics/requests/requestsfeed/ProviderLocationRadiusScreen.js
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
  ScrollView,
  Keyboard,
} from "react-native";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";

import { supabase } from "../../../../supabase";
import styles, { sliderColors } from "../../../../styles/mechanics/requests/requestsfeed/providerLocationRadiusStyles";
import { getProviderProfile, saveProviderProfile } from "../../../../services/providersService";

export default function ProviderLocationRadiusScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [uid, setUid] = useState(null);
  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}

  const [bottomBarH, setBottomBarH] = useState(0);
  const bottomOffset = tabBarHeight || 0;
  const bottomInnerPad = bottomOffset > 0 ? 12 : (insets.bottom || 0) + 12;

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

  // auth -> uid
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

  // preload provider
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (!uid) return;

        const p = await getProviderProfile(uid);
        if (!alive || !p) return;

        const kRaw = p?.willing_to_travel_km ?? p?.willingToTravelKm ?? 30;
        const k = Number.isFinite(Number(kRaw)) ? Number(kRaw) : 30;
        if (alive) setKm(k);

        const addr = p?.base_address ?? p?.baseAddress ?? "";
        if (alive) setAddress(String(addr || ""));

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

  // ✅ Modtag valgt placering fra MapPicker (brug _pickedTs så den altid trigger)
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;

  useEffect(() => {
    const pl = pickedLocation;
    if (pl?.lat && pl?.lng) {
      setPicked({ lat: pl.lat, lng: pl.lng, label: pl.label || "" });
      setAddress(String(pl.label || "")); // altid opdater UI

      // ryd params så næste ændring ikke “overses”
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  // ✅ Åbn map med label + returnKey (route.key) => MapPicker kan altid sende tilbage
  const openMap = useCallback(() => {
    const label = String(picked?.label || address || "").trim();
    const start =
      picked?.lat && picked?.lng ? { lat: picked.lat, lng: picked.lng, label } : undefined;

    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,   // valgfri fallback
      returnKey: route?.key,   // ✅ VIGTIG: robust return
    });
  }, [navigation, picked, address, route?.name, route?.key]);

  const onSave = useCallback(async () => {
    Keyboard.dismiss();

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

      await saveProviderProfile(uid, {
        willing_to_travel_km: Math.round(km),
        base_address: (picked?.label || address || "").trim(),
        geo: homeGeo,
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
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomBarH + (tabBarHeight || 0) + 18 }]}
      >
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
            disabled={saving}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Din adresse</Text>

          <View style={styles.inputRow}>
            <Ionicons name="location-outline" size={18} color={styles._primary.color} />
            <TextInput
              placeholder="Fx Howitzvej 60, 2000 Frederiksberg"
              value={address}
              onChangeText={setAddress}
              autoCapitalize="none"
              style={styles.input}
              returnKeyType="done"
              editable={!saving}
              placeholderTextColor="#9CA3AF"
              onSubmitEditing={Keyboard.dismiss}
            />
          </View>

          <TouchableOpacity onPress={openMap} style={styles.mapBtn} activeOpacity={0.85} disabled={saving}>
            <Ionicons name="map-outline" size={18} color="#fff" />
            <Text style={styles.mapBtnText}>{picked ? "Redigér placering på kort" : "Vælg på kort"}</Text>
          </TouchableOpacity>

          {picked?.label ? (
            <View style={styles.pickedRow}>
              <Ionicons name="checkmark-circle" size={16} color={styles._primary.color} />
              <Text style={styles.pickedLabel} numberOfLines={2}>
                Valgt: {picked.label}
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
      </ScrollView>

      <View
        onLayout={(e) => setBottomBarH(e.nativeEvent.layout.height)}
        style={[
          styles.bottomBar,
          { bottom: tabBarHeight || 0, paddingBottom: (tabBarHeight || 0) > 0 ? 12 : (insets.bottom || 0) + 12 },
        ]}
      >
        <TouchableOpacity
          onPress={onSave}
          disabled={saving}
          style={[styles.nextBtn, saving && { opacity: 0.7 }]}
          activeOpacity={0.85}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.nextBtnText}>Gem</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.skipBtn} disabled={saving} activeOpacity={0.85}>
          <Text style={styles.skipBtnText}>Annuller</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
