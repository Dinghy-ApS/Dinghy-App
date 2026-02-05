import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import MapView, { Marker, PROVIDER_DEFAULT } from "react-native-maps";
import * as Location from "expo-location";

import { supabase } from "../../../supabase";
import styles from "../../../styles/shared/maps/mapPickerStyles";

function buildAddressLabel(a) {
  if (!a) return "";
  return [
    a.name,
    a.street,
    a.streetNumber,
    a.postalCode,
    a.city,
    a.region,
    a.country,
  ]
    .filter(Boolean)
    .join(", ");
}

export default function MapPickerScreen({ navigation, route }) {
  const start = route?.params?.start;

  const [region, setRegion] = useState({
    latitude: start?.lat ?? 55.6761,
    longitude: start?.lng ?? 12.5683,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });

  const [pin, setPin] = useState(
    start?.lat && start?.lng ? { latitude: start.lat, longitude: start.lng } : null
  );

  const [reverseLoading, setReverseLoading] = useState(false);
  const [addr, setAddr] = useState(start?.label ?? "");

  // ✅ Hint overlay (vises indtil pin er sat / eller auto-hide)
  const [showHint, setShowHint] = useState(!pin);

  useEffect(() => {
    if (pin) {
      setShowHint(false);
      return;
    }
    setShowHint(true);

    // Auto-hide efter 7 sek (valgfrit)
    const t = setTimeout(() => setShowHint(false), 7000);
    return () => clearTimeout(t);
  }, [pin]);

  // ✅ Supabase: hvis der IKKE er start, prøv at centrere på providerens gemte geo (best-effort)
  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (start?.lat && start?.lng) return;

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
        const lat =
          Number.isFinite(g?.lat) ? g.lat : Number.isFinite(g?.latitude) ? g.latitude : null;
        const lng =
          Number.isFinite(g?.lng) ? g.lng : Number.isFinite(g?.longitude) ? g.longitude : null;

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        if (!alive) return;

        setRegion((r) => ({
          ...r,
          latitude: lat,
          longitude: lng,
        }));

        setPin({ latitude: lat, longitude: lng });

        const label = String(prov.base_address || prov.baseAddress || "").trim();
        if (label) setAddr(label);
      } catch {
        // ignore
      }
    })();

    return () => {
      alive = false;
    };
  }, [start?.lat, start?.lng]);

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

  const setPinAndReverse = useCallback(
    async (latitude, longitude) => {
      setPin({ latitude, longitude });
      await reverse(latitude, longitude);
    },
    [reverse]
  );

  // ✅ Tap-to-place (mere intuitivt end long-press)
  const onPress = useCallback(
    async (e) => {
      // Undgå at et marker-tap flytter pin utilsigtet
      if (e?.nativeEvent?.action === "marker-press") return;

      const { latitude, longitude } = e.nativeEvent.coordinate;
      await setPinAndReverse(latitude, longitude);
    },
    [setPinAndReverse]
  );

  // ✅ Long-press understøttes stadig (valgfrit)
  const onLongPress = useCallback(
    async (e) => {
      const { latitude, longitude } = e.nativeEvent.coordinate;
      await setPinAndReverse(latitude, longitude);
    },
    [setPinAndReverse]
  );

  const onMarkerDragEnd = useCallback(
    async (e) => {
      const { latitude, longitude } = e.nativeEvent.coordinate;
      await setPinAndReverse(latitude, longitude);
    },
    [setPinAndReverse]
  );

  const useMyLocation = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        return Alert.alert(
          "Ingen tilladelse",
          "Giv adgang til placering for at bruge denne funktion."
        );
      }

      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const { latitude, longitude } = pos.coords;

      setRegion((r) => ({ ...r, latitude, longitude }));
      await setPinAndReverse(latitude, longitude);
    } catch {
      Alert.alert("Fejl", "Kunne ikke hente din position.");
    }
  }, [setPinAndReverse]);

  const confirmEnabled = useMemo(() => !!pin, [pin]);

  const navigateBackWithPick = useCallback(
    (pickedLocation) => {
      const target = route?.params?.returnTo ?? "StartTakingJobs";

      if (typeof target === "string") {
        navigation.navigate(target, { pickedLocation });
        return;
      }

      if (target && typeof target === "object" && typeof target.name === "string") {
        const tParams = target.params || {};

        if (tParams.screen) {
          navigation.navigate(target.name, {
            ...tParams,
            params: { ...(tParams.params || {}), pickedLocation },
          });
        } else {
          navigation.navigate(target.name, { ...tParams, pickedLocation });
        }
        return;
      }

      navigation.navigate("StartTakingJobs", { pickedLocation });
    },
    [navigation, route?.params?.returnTo]
  );

  const onConfirm = useCallback(() => {
    if (!pin) {
      Alert.alert("Vælg et punkt", "Tryk på kortet for at sætte en pin.");
      return;
    }

    const pickedLocation = {
      lat: pin.latitude,
      lng: pin.longitude,
      label: addr || "",
    };

    navigateBackWithPick(pickedLocation);
  }, [pin, addr, navigateBackWithPick]);

  return (
    <View style={{ flex: 1 }}>
      <MapView
        style={{ flex: 1 }}
        provider={PROVIDER_DEFAULT}
        region={region}
        onRegionChangeComplete={setRegion}
        onPress={onPress}          // ✅ tap-to-place
        onLongPress={onLongPress}  // ✅ stadig muligt
      >
        {pin && (
          <Marker
            coordinate={pin}
            draggable
            onDragEnd={onMarkerDragEnd}
          />
        )}
      </MapView>

      {/* Hint overlay */}
      {showHint && !pin && (
        <View pointerEvents="none" style={styles.hintWrap}>
          <View style={styles.hintPill}>
            <Text style={styles.hintText}>Tryk på kortet for at placere en pin</Text>
            <Text style={styles.hintSubText}>Du kan også holde fingeren nede</Text>
          </View>
        </View>
      )}

      {/* Top-right floating button */}
      <View style={styles.fabWrap}>
        <TouchableOpacity onPress={useMyLocation} style={styles.fab} activeOpacity={0.85}>
          <Text style={styles.fabText}>Min position</Text>
        </TouchableOpacity>
      </View>

      {/* Bottom panel */}
      <View style={styles.panel}>
        {reverseLoading ? (
          <View style={styles.row}>
            <ActivityIndicator />
            <Text style={styles.addr}> Finder adresse...</Text>
          </View>
        ) : (
          <Text style={styles.addr} numberOfLines={2}>
            {addr || "Tryk på kortet for at sætte en pin"}
          </Text>
        )}

        <TouchableOpacity
          onPress={onConfirm}
          disabled={!confirmEnabled}
          style={[styles.btn, { opacity: confirmEnabled ? 1 : 0.5 }]}
          activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Bekræft placering</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
