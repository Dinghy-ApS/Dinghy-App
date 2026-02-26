// components/mechanics/requests/requestsfeed/ProviderLocationRadiusScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { searchAddressSuggestions } from "../../../../services/maps/addressAutocomplete";

const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function ProviderLocationRadiusScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();

  const [uid, setUid] = useState(null);
  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const [resolvingAddress, setResolvingAddress] = useState(false);

  const [bottomBarH, setBottomBarH] = useState(0);
  const bottomOffset = tabBarHeight || 0;
  const bottomInnerPad = bottomOffset > 0 ? 12 : (insets.bottom || 0) + 12;
  const suppressAddressSuggestRef = useRef(false);
  const addressSuggestReqRef = useRef(0);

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
        if (alive) {
          suppressAddressSuggestRef.current = true;
          setAddress(String(addr || ""));
        }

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
    return true;
  }, []);

  const onChangeAddress = useCallback(
    (text) => {
      const next = String(text || "");
      setAddress(next);
      setAddressSuggestError("");

      const currentLabel = String(picked?.label || "").trim();
      if (picked && next.trim() !== currentLabel) {
        setPicked(null);
      }

      if (!next.trim()) {
        setAddressSuggestions([]);
      }
    },
    [picked]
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
      } catch {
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
          return { lat, lng, label: String(exact?.label || query).trim() || query };
        }
      }

      try {
        const top = await searchAddressSuggestions(query, { limit: 1, preferDenmark: true });
        const best = top?.[0] || null;
        const lat = toFiniteOrNull(best?.lat);
        const lng = toFiniteOrNull(best?.lng);
        if (lat != null && lng != null) {
          return { lat, lng, label: String(best?.label || query).trim() || query };
        }
      } catch {
        // Fallback til expo geocode.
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

  // ✅ Modtag valgt placering fra MapPicker (brug _pickedTs så den altid trigger)
  const pickedLocation = route?.params?.pickedLocation;
  const pickedTs = route?.params?._pickedTs;

  useEffect(() => {
    const pl = pickedLocation;
    const lat = toFiniteOrNull(pl?.lat);
    const lng = toFiniteOrNull(pl?.lng);
    if (lat != null && lng != null) {
      setPicked({ lat, lng, label: pl?.label || "" });
      suppressAddressSuggestRef.current = true;
      setAddress(String(pl.label || "")); // altid opdater UI
      setAddressSuggestions([]);
      setAddressSuggestError("");

      // ryd params så næste ændring ikke “overses”
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  // ✅ Åbn map med label + returnKey (route.key) => MapPicker kan altid sende tilbage
  const openMap = useCallback(() => {
    const label = String(picked?.label || address || "").trim();
    const lat = toFiniteOrNull(picked?.lat);
    const lng = toFiniteOrNull(picked?.lng);
    const start = lat != null && lng != null ? { lat, lng, label } : undefined;

    navigation.navigate("MapPicker", {
      start,
      returnTo: route?.name,   // valgfri fallback
      returnKey: route?.key,   // ✅ VIGTIG: robust return
    });
  }, [navigation, picked, address, route?.name, route?.key]);

  const useTypedAddress = useCallback(async () => {
    const query = String(address || "").trim();
    if (!query) {
      Alert.alert("Adresse mangler", "Skriv din adresse først.");
      return;
    }

    setResolvingAddress(true);
    try {
      const resolved = await resolveAddress(query);
      if (!resolved || !applyAddressSuggestion(resolved)) {
        Alert.alert("Kunne ikke finde adressen", "Vælg placeringen på kortet i stedet.");
        openMap();
        return;
      }
    } finally {
      setResolvingAddress(false);
    }
  }, [address, resolveAddress, applyAddressSuggestion, openMap]);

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
          Alert.alert("Kunne ikke finde adressen", "Vælg placeringen på kortet i stedet.");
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

      await saveProviderProfile(uid, {
        willing_to_travel_km: Math.round(km),
        base_address: baseAddress,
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
  }, [uid, km, address, picked, navigation, openMap, resolveAddress, applyAddressSuggestion]);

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
              onChangeText={onChangeAddress}
              autoCapitalize="none"
              style={styles.input}
              returnKeyType="done"
              editable={!saving}
              placeholderTextColor="#9CA3AF"
              onSubmitEditing={Keyboard.dismiss}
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
                    {item.shortLabel && item.shortLabel !== item.label ? (
                      <Text style={styles.addressSuggestionSubtitle} numberOfLines={1}>
                        {item.label}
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
              style={[styles.outlineBtn, styles.btnBig]}
              activeOpacity={0.85}
              disabled={saving || resolvingAddress}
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

            <TouchableOpacity
              onPress={openMap}
              style={[styles.mapBtn, styles.btnBig]}
              activeOpacity={0.85}
              disabled={saving}
            >
              <View style={styles.btnRow}>
                <Ionicons name="map-outline" size={18} color="#fff" />
                <Text style={styles.mapBtnText}>{picked ? "Redigér på kort" : "Vælg på kort"}</Text>
              </View>
            </TouchableOpacity>
          </View>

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
