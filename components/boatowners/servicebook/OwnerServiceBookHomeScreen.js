// /components/boatowners/servicebook/OwnerServiceBookHomeScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { View, Text, Pressable, ActivityIndicator, Alert } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";

import { supabase } from "../../../supabase";
import { getBoats } from "../../../services/boatsService";
import styles from "../../../styles/boatowners/servicebook/serviceBookStyles";

export default function OwnerServiceBookHomeScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [boats, setBoats] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    navigation?.setOptions?.({ title: "" });
  }, [navigation]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!alive) return;
      setUid(data?.user?.id || null);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!uid) {
      setBoats([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await getBoats(uid);
      setBoats(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error(e);
      Alert.alert("Fejl", e?.message || "Kunne ikke hente både.");
      setBoats([]);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const subtitle = useMemo(() => {
    if (!boats?.length) return "Opret en båd for at få en automatisk servicebog.";
    return "Vælg en båd for at se historik, næste service, komponenter og dokumentation.";
  }, [boats]);

  const openBoat = (b) => {
    navigation.navigate("OwnerServiceBookTimeline", {
      boatId: b.id,
      boatName: b.name || "Båd",
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Servicebog</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      {loading ? (
        <View style={{ padding: 24, alignItems: "center" }}>
          <ActivityIndicator />
          <Text style={{ marginTop: 10, color: "#64748B" }}>Henter både…</Text>
        </View>
      ) : !boats.length ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyTitle}>Ingen både endnu</Text>
          <Text style={styles.emptySub}>
            Når du tilføjer en båd, kan Dinghy automatisk bygge din digitale servicebog.
          </Text>

          <Pressable
            onPress={() => navigation.navigate("OwnerBoatForm")}
            style={[styles.ctaBtn, { marginTop: 14 }]}
          >
            <Text style={styles.ctaText}>Tilføj båd</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.boatList}>
          {boats.map((b) => (
            <Pressable key={b.id} onPress={() => openBoat(b)} style={[styles.card, styles.boatRow]}>
              <View style={styles.boatIcon}>
                <Ionicons name="boat-outline" size={20} color="#0B5FA5" />
              </View>

              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.boatName} numberOfLines={1}>
                  {b.name || "Båd"}
                </Text>
                <Text style={styles.boatMeta} numberOfLines={1}>
                  {b.model ? `${b.model}` : "—"}
                  {b.year ? ` • ${b.year}` : ""}
                  {b.length ? ` • ${b.length}m` : ""}
                </Text>
              </View>

              <Ionicons name="chevron-forward" size={18} color="#9AA6B2" />
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
}
