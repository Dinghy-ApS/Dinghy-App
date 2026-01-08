// components/boatowners/profile/OwnerPersonalDetailsScreen.js
import React, { useEffect, useState } from "react";
import { View, Text, ActivityIndicator, ScrollView } from "react-native";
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
    { label: "Navn", value: name },
    { label: "Email", value: email },
    { label: "Telefon", value: phone },
  ].filter((r) => r.value && r.value !== "-");

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.header}>Personlige detaljer</Text>

      <View style={styles.card}>
        {rows.map((r, idx) => (
          <View key={r.label} style={[styles.row, idx === rows.length - 1 && styles.rowLast]}>
            <Text style={styles.label}>{r.label}</Text>
            <Text style={styles.value}>{r.value}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
