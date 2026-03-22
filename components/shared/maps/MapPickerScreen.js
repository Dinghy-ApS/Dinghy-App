// MapPickerScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import * as Location from "expo-location";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { CommonActions } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import styles from "../../../styles/shared/maps/mapPickerStyles";
import DinghyAlert from "../../../services/DinghyAlert";

function cleanPart(value) {
  return String(value || "").trim();
}

function buildAddressLabel(a) {
  if (!a) return "";

  const street = cleanPart(a.street || a.streetName || a.road || "");
  const houseNumber = cleanPart(a.streetNumber || a.street_number || a.houseNumber || "");
  const line1 = cleanPart([street, houseNumber].filter(Boolean).join(" ")) || cleanPart(a.name || "");

  const postCode = cleanPart(a.postalCode || a.postcode || "");
  const city = cleanPart(a.city || a.subregion || a.district || a.locality || "");
  const line2 = cleanPart([postCode, city].filter(Boolean).join(" "));

  const country = cleanPart(a.country || "");

  const out = [];
  [line1, line2, country].forEach((part) => {
    if (!part) return;
    const key = part.toLowerCase();
    if (out.some((p) => p.toLowerCase() === key)) return;
    out.push(part);
  });
  return out.join(", ");
}

function toFiniteNumber(v) {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function findNavigatorKeyForRoute(state, routeKey) {
  if (!state || !Array.isArray(state.routes) || !routeKey) return null;

  for (const r of state.routes) {
    if (r?.key === routeKey) {
      return { navigatorKey: state.key };
    }

    const nested = findNavigatorKeyForRoute(r?.state, routeKey);
    if (nested) return nested;
  }

  return null;
}

export default function MapPickerScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const start = route?.params?.start;
  const startLat = toFiniteNumber(start?.lat);
  const startLng = toFiniteNumber(start?.lng);

  const [region, setRegion] = useState({
    latitude: startLat ?? 55.6761,
    longitude: startLng ?? 12.5683,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });

  const [pin, setPin] = useState(
    startLat != null && startLng != null ? { latitude: startLat, longitude: startLng } : null
  );

  const [reverseLoading, setReverseLoading] = useState(false);
  const [addr, setAddr] = useState(start?.label ?? "");

  const didAutoReverseRef = useRef(false);

  // Sync hvis MapPicker åbnes igen med nyt start
  useEffect(() => {
    if (startLat == null || startLng == null) return;

    setRegion((r) => ({ ...r, latitude: startLat, longitude: startLng }));
    setPin({ latitude: startLat, longitude: startLng });
    setAddr(String(start?.label || ""));
    didAutoReverseRef.current = false;
  }, [startLat, startLng, start?.label]);

  // Best-effort: centrér på providerens gemte geo hvis ingen start
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (startLat != null && startLng != null) return;

        const { data: sData } = await supabase.auth.getSession();
        const uid = sData?.session?.user?.id;
        if (!uid) return;

        const { data: prov, error } = await supabase
          .from("providers")
          .select("geo, base_address, baseAddress")
          .or(`profile_id.eq.${uid},id.eq.${uid}`)
          .maybeSingle();

        if (error || !prov) return;

        const g = prov.geo;
        const lat = toFiniteNumber(g?.lat ?? g?.latitude);
        const lng = toFiniteNumber(g?.lng ?? g?.longitude);

        if (lat == null || lng == null) return;
        if (!alive) return;

        setRegion((r) => ({ ...r, latitude: lat, longitude: lng }));
        setPin({ latitude: lat, longitude: lng });

        const label = String(prov.base_address || prov.baseAddress || "").trim();
        if (label) setAddr(label);

        didAutoReverseRef.current = false;
      } catch {
        // ignore
      }
    })();

    return () => {
      alive = false;
    };
  }, [startLat, startLng]);

  const reverse = useCallback(async (latitude, longitude) => {
    setReverseLoading(true);
    try {
      const results = await Location.reverseGeocodeAsync({ latitude, longitude });
      if (results?.length) {
        const label = buildAddressLabel(results[0]);
        setAddr(label || "Ukendt adresse");
      } else {
        setAddr("Ukendt adresse");
      }
    } catch {
      setAddr("Ukendt adresse");
    } finally {
      setReverseLoading(false);
    }
  }, []);

  // Auto reverse hvis vi har pin men ingen label
  useEffect(() => {
    if (!pin) return;
    if (reverseLoading) return;
    if (String(addr || "").trim().length > 0) return;
    if (didAutoReverseRef.current) return;

    didAutoReverseRef.current = true;
    reverse(pin.latitude, pin.longitude);
  }, [pin?.latitude, pin?.longitude, addr, reverseLoading, reverse]);

  const setPinAndReverse = useCallback(
    (latitude, longitude) => {
      const lat = toFiniteNumber(latitude);
      const lng = toFiniteNumber(longitude);
      if (lat == null || lng == null) return;

      setPin({ latitude: lat, longitude: lng });
      didAutoReverseRef.current = true;
      reverse(lat, lng);
    },
    [reverse]
  );

  const onPress = useCallback(
    (e) => {
      const latitude = toFiniteNumber(e?.nativeEvent?.coordinate?.latitude);
      const longitude = toFiniteNumber(e?.nativeEvent?.coordinate?.longitude);
      if (latitude == null || longitude == null) return;
      setPinAndReverse(latitude, longitude);
    },
    [setPinAndReverse]
  );

  const onLongPress = useCallback(
    (e) => {
      const latitude = toFiniteNumber(e?.nativeEvent?.coordinate?.latitude);
      const longitude = toFiniteNumber(e?.nativeEvent?.coordinate?.longitude);
      if (latitude == null || longitude == null) return;
      setPinAndReverse(latitude, longitude);
    },
    [setPinAndReverse]
  );

  const onMarkerDragEnd = useCallback(
    (e) => {
      const latitude = toFiniteNumber(e?.nativeEvent?.coordinate?.latitude);
      const longitude = toFiniteNumber(e?.nativeEvent?.coordinate?.longitude);
      if (latitude == null || longitude == null) return;
      setPinAndReverse(latitude, longitude);
    },
    [setPinAndReverse]
  );

  const useMyLocation = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        return DinghyAlert.show("Ingen tilladelse", "Giv adgang til placering for at bruge denne funktion.", { type: "warning" });
      }

      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = pos.coords;

      setRegion((r) => ({ ...r, latitude, longitude }));
      setPinAndReverse(latitude, longitude);
    } catch {
      DinghyAlert.show("Fejl", "Kunne ikke hente din position.", { type: "danger" });
    }
  }, [setPinAndReverse]);

  const confirmEnabled = useMemo(() => !!pin, [pin]);

  const closeSelf = useCallback(() => {
    let nav = navigation;
    for (let i = 0; i < 6 && nav; i++) {
      if (nav.canGoBack?.()) {
        nav.goBack();
        return true;
      }
      nav = nav.getParent?.();
    }
    return false;
  }, [navigation]);

  // ✅ FIX: Returnér til præcis route-instansen via returnKey (route.key fra caller)
  const navigateBackWithPick = useCallback(
    (pickedLocation) => {
      const returnKey = route?.params?.returnKey; // <-- NY (men valgfri)
      const target = route?.params?.returnTo;

      const payloadParams = { pickedLocation, _pickedTs: Date.now() };

      // 1) Hvis vi fik returnKey: opdatér params på præcis route-instansen (også i nested navigators)
      if (returnKey) {
        const rootState = navigation.getState?.();
        const owner = findNavigatorKeyForRoute(rootState, returnKey);

        try {
          if (owner?.navigatorKey) {
            navigation.dispatch({
              ...CommonActions.setParams(payloadParams),
              source: returnKey,
              target: owner.navigatorKey,
            });
          } else {
            navigation.dispatch({
              ...CommonActions.setParams(payloadParams),
              source: returnKey,
            });
          }
          closeSelf();
          return;
        } catch {
          // prøv fallback nedenfor
        }
      }

      // 2) Fallback: behold “returnTo” flow (string/object) for andre steder MapPicker bruges
      const fallbackTarget = target ?? null;

      if (typeof fallbackTarget === "string") {
        try {
          navigation.navigate({ name: fallbackTarget, params: payloadParams, merge: true });
        } catch {
          try {
            navigation.navigate(fallbackTarget, payloadParams);
          } catch {
            // ignore
          }
        }
        closeSelf();
        return;
      }

      if (fallbackTarget && typeof fallbackTarget === "object" && typeof fallbackTarget.name === "string") {
        const tParams = fallbackTarget.params || {};
        if (tParams.screen) {
          navigation.navigate(fallbackTarget.name, {
            ...tParams,
            params: { ...(tParams.params || {}), ...payloadParams },
          });
        } else {
          navigation.navigate(fallbackTarget.name, { ...tParams, ...payloadParams });
        }
        closeSelf();
        return;
      }

      // 3) Sidste fallback: bare luk
      closeSelf();
    },
    [navigation, route?.params?.returnKey, route?.params?.returnTo, closeSelf]
  );

  const onConfirm = useCallback(() => {
    if (!pin) {
      DinghyAlert.show("Vælg et punkt", "Tryk på kortet for at placere en pin.", { type: "info" });
      return;
    }

    navigateBackWithPick({
      lat: pin.latitude,
      lng: pin.longitude,
      label: addr || "",
    });
  }, [pin, addr, navigateBackWithPick]);

  return (
    <View style={styles.screen}>
      <MapView
        style={styles.map}
        provider={PROVIDER_DEFAULT}
        region={region}
        onRegionChangeComplete={setRegion}
        onPress={onPress}
        onLongPress={onLongPress}
      >
        {pin && (
          <Marker
            coordinate={pin}
            draggable
            onDragEnd={onMarkerDragEnd}
            pinColor={styles._primary?.color || "#0A84FF"}
          />
        )}
      </MapView>

      <View style={[styles.topPanel, { top: 6 + insets.top }]}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={closeSelf} style={styles.backBtn} activeOpacity={0.85}>
            <Ionicons name="chevron-back" size={20} color={styles._primary.color} />
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Vælg placering</Text>
          <View style={styles.backBtnSpacer} />
        </View>
        <Text style={styles.topSubtitle}>Tryk på kortet for at sætte en pin.</Text>

        <TouchableOpacity onPress={useMyLocation} style={styles.fab} activeOpacity={0.85}>
          <Ionicons name="locate-outline" size={18} color={styles.fabText.color} />
          <Text style={styles.fabText}>Brug min position</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.panel, { bottom: 4 + insets.bottom }]}>
        <View style={styles.panelHeadingRow}>
          <Ionicons name="pin-outline" size={16} color={styles._primary.color} />
          <Text style={styles.panelHeading}>Valgt adresse</Text>
        </View>

        {reverseLoading ? (
          <View style={styles.row}>
            <ActivityIndicator />
            <Text style={styles.addr}> Finder adresse...</Text>
          </View>
        ) : !pin ? (
          <Text style={styles.addrPlaceholder} numberOfLines={2}>
            Tryk på kortet for at placere en pin.
          </Text>
        ) : (
          <Text style={styles.addr} numberOfLines={3}>
            {addr || "Ukendt adresse"}
          </Text>
        )}

        <TouchableOpacity
          onPress={onConfirm}
          disabled={!confirmEnabled}
          style={[styles.btn, !confirmEnabled && styles.btnDisabled]}
          activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Bekræft placering</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
