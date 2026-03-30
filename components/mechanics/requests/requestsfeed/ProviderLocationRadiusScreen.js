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
  ScrollView,
  Keyboard,
} from "react-native";
import DinghyAlert from "../../../../services/DinghyAlert";
import Slider from "@react-native-community/slider";
import * as Location from "expo-location";
import { geohashForLocation } from "geofire-common";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useQueryClient } from "@tanstack/react-query";

import { useSessionUserId } from "../../../../stores/useSessionStore";
import styles, { sliderColors } from "../../../../styles/mechanics/requests/requestsfeed/providerLocationRadiusStyles";
import { getProviderProfile, saveProviderProfile } from "../../../../services/providersService";
import { searchAddressSuggestions } from "../../../../services/maps/addressAutocomplete";

const ADDRESS_SUGGEST_MIN_QUERY = 3;
const ADDRESS_SUGGEST_DEBOUNCE_MS = 320;

function useOptionalBottomTabBarHeight() {
  try {
    return useBottomTabBarHeight();
  } catch {
    return 0;
  }
}

function toFiniteOrNull(v) {
  if (v == null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export default function ProviderLocationRadiusScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useOptionalBottomTabBarHeight();
  const queryClient = useQueryClient();
  const uid = useSessionUserId();
  const [km, setKm] = useState(30);
  const [address, setAddress] = useState("");
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [picked, setPicked] = useState(null); // {lat,lng,label}
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [addressSuggestLoading, setAddressSuggestLoading] = useState(false);
  const [addressSuggestError, setAddressSuggestError] = useState("");
  const [bottomBarH, setBottomBarH] = useState(0);
  const fromProfile = !!route?.params?.fromProfile;
  const suppressAddressSuggestRef = useRef(false);
  const addressSuggestReqRef = useRef(0);
  const addressInputRef = useRef(null);

  const kmLabel = useMemo(() => `${Math.round(km)} km`, [km]);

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
    Keyboard.dismiss();
    addressInputRef.current?.blur();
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

      // ryd params så næste ændring ikke "overses"
      navigation.setParams?.({ pickedLocation: undefined, _pickedTs: undefined });
    }
  }, [pickedTs, pickedLocation, navigation]);

  // Nulstil cursor til start når adresse vælges, så vejnavn er synligt
  useEffect(() => {
    if (picked) {
      setTimeout(() => {
        addressInputRef.current?.setNativeProps({ selection: { start: 0, end: 0 } });
      }, 50);
    }
  }, [picked]);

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

  const onSave = useCallback(async () => {
    Keyboard.dismiss();

    if (!uid) {
      DinghyAlert.show("Ikke logget ind", "Log ind først.", { type: "danger" });
      return;
    }

    if (!address.trim() && !picked) {
      DinghyAlert.show("Adresse mangler", "Skriv din adresse eller vælg på kortet.", { type: "warning" });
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
          DinghyAlert.show("Kunne ikke finde adressen", "Vælg placeringen på kortet i stedet.", { type: "danger" });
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

      const latest = await getProviderProfile(uid).catch(() => null);
      if (latest) {
        queryClient.setQueryData(["providerProfile", uid], latest);
      } else {
        queryClient.invalidateQueries({ queryKey: ["providerProfile", uid] });
      }

      navigation.goBack();
    } catch (e) {
      console.error("ProviderLocationRadius onSave error:", e);
      DinghyAlert.show("Fejl", e?.message ?? "Noget gik galt.", { type: "danger" });
    } finally {
      setSaving(false);
      setGeocoding(false);
    }
  }, [uid, km, address, picked, navigation, openMap, resolveAddress, applyAddressSuggestion, queryClient]);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomBarH + (tabBarHeight || 0) + 18 }]}
      >
        <View style={styles.header}>
          <Text style={styles.stepLabel}>{fromProfile ? "Standardadresse" : "Sted"}</Text>
          <Text style={styles.headerTitle}>
            {fromProfile ? "Opdater din standardadresse" : "Hvor kan du udføre opgaver?"}
          </Text>
          <Text style={styles.subheader}>
            {fromProfile
              ? `Denne adresse bruges som udgangspunkt for afstandsfiltrering og opgavematch.`
              : `Jeg er villig til at rejse op til ${kmLabel}`}
          </Text>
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
          <Text style={styles.label}>Placering</Text>

          <View style={styles.inputRow}>
            <Ionicons name="search-outline" size={18} color="#9CA3AF" />
            <TextInput
              ref={addressInputRef}
              value={address}
              onChangeText={onChangeAddress}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
              returnKeyType="done"
              editable={!saving}
              placeholder="Fx Skovshoved Havn, 2920 Charlottenlund"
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

          <TouchableOpacity
            onPress={openMap}
            style={[styles.mapBtn, { marginTop: 12 }]}
            activeOpacity={0.85}
            disabled={saving}
          >
            <View style={styles.btnRow}>
              <Ionicons name="map-outline" size={18} color="#fff" />
              <Text style={styles.mapBtnText}>{picked ? "Redigér på kort" : "Vælg på kort"}</Text>
            </View>
          </TouchableOpacity>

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
