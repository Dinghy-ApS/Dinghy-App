// components/boatowners/profile/OwnerPersonalDetailsScreen.js
import React, { useEffect, useState } from "react";
import { View, Text, ActivityIndicator, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import styles from "../../../styles/boatowners/profile/boatProfileStyles";
import { supabase } from "../../../supabase";

export default function OwnerPersonalDetailsScreen() {
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);

        const { data: uData, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;

        const user = uData?.user || null;
        if (!user) {
          if (alive) setUserData(null);
          return;
        }

        let merged = {
          email: user.email || null,
          uid: user.id || null,
          displayName:
            user.user_metadata?.full_name ||
            user.user_metadata?.display_name ||
            user.user_metadata?.name ||
            null,
          phoneNumber: user.phone || user.user_metadata?.phone || null,
        };

        try {
          const { data: profile, error: pErr } = await supabase
            .from("profiles")
            .select("id,email,full_name,phone,role,created_at,updated_at")
            .eq("id", user.id)
            .maybeSingle();

          if (pErr) throw pErr;

          if (profile) {
            merged = {
              ...merged,
              uid: profile.id || merged.uid,
              email: profile.email || merged.email,
              full_name: profile.full_name || null,
              phone: profile.phone || null,
              role: profile.role || null,
            };
          }
        } catch (e) {
          console.warn("[OwnerPersonalDetailsScreen] profiles fetch failed:", e?.message || e);
        }

        if (!alive) return;
        setUserData(merged);
      } catch (err) {
        console.error("Fejl ved hentning af brugerdata:", err);
        if (alive) setUserData(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0B5FA5" />
      </View>
    );
  }

  if (!userData) {
    return (
      <View style={styles.center}>
        <Text>Ingen brugerdata fundet.</Text>
      </View>
    );
  }

  const email = userData.email || "-";
  const phone = userData.phone || userData.phoneNumber || "-";
  const name =
    userData.full_name ||
    userData.fullName ||
    userData.name ||
    userData.displayName ||
    "-";

  const rows = [
    { label: "Navn", value: name, icon: "person-outline" },
    { label: "Email", value: email, icon: "mail-outline" },
    { label: "Telefon", value: phone, icon: "call-outline" },
  ].filter((r) => r.value && r.value !== "-");

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingTop: 10 }]}>
      <View style={local.pageHeader}>
        <Text style={local.pageTitle}>Profiloplysninger</Text>
        <Text style={local.pageSubtitle}>Dine kontaktoplysninger på Dinghy</Text>
      </View>

      <View style={styles.card}>
        {rows.map((r, idx) => (
          <View key={r.label} style={[styles.row, idx === rows.length - 1 && styles.rowLast]}>
            <View style={styles.rowTop}>
              <View style={styles.iconWrap}>
                <Ionicons name={r.icon} size={16} color={styles._primary.color} />
              </View>
              <Text style={styles.label}>{r.label}</Text>
            </View>
            <Text style={styles.value} numberOfLines={2}>
              {r.value}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  pageHeader: { marginBottom: 14 },
  pageTitle: { fontSize: 24, fontWeight: "900", color: "#111827", lineHeight: 30 },
  pageSubtitle: { marginTop: 4, color: "#4B5563", fontWeight: "700", fontSize: 14, lineHeight: 20 },
});
