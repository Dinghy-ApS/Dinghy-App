import React, { useEffect, useMemo, useState } from "react";
import { View, Text, ActivityIndicator, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../../supabase";

import styles from "../../../styles/mechanics/profile/providerPersonalDetailsStyles";
import { getProviderProfile } from "../../../services/providersService";

export default function ProviderPersonalDetailsScreen() {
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

        // Start med auth-data (metadata)
        let merged = {
          uid: user.id || null,
          email: user.email || null,
          displayName:
            user.user_metadata?.full_name ||
            user.user_metadata?.display_name ||
            user.user_metadata?.name ||
            null,
          phoneNumber: user.phone || user.user_metadata?.phone || null,
        };

        // Prøv at hente merged provider-profil (profiles + providers)
        try {
          const p = await getProviderProfile(user.id);
          if (p) {
            merged = {
              ...merged,

              // profil/profiles felter
              full_name: p.full_name ?? p.fullName ?? null,
              phone: p.phone ?? null,
              role: p.role ?? null,

              // provider felter (hvis de findes)
              company_name: p.company_name ?? p.companyName ?? null,
              vat_number: p.vat_number ?? p.vatNumber ?? null,
              base_address: p.base_address ?? p.baseAddress ?? null,
            };

            // hvis services-layer allerede normaliserer
            if (p.baseAddress && !merged.base_address) merged.base_address = p.baseAddress;
            if (p.companyName && !merged.company_name) merged.company_name = p.companyName;
            if (p.vatNumber && !merged.vat_number) merged.vat_number = p.vatNumber;
          }
        } catch (e) {
          console.warn("[ProviderPersonalDetailsScreen] getProviderProfile failed:", e?.message || e);
        }

        if (!alive) return;
        setUserData(merged);
      } catch (err) {
        console.error("[ProviderPersonalDetailsScreen] Fejl ved hentning:", err);
        if (alive) setUserData(null);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => {
    if (!userData) return [];

    const email = userData.email || "-";
    const phone = userData.phone || userData.phoneNumber || "-";
    const name =
      userData.full_name ||
      userData.fullName ||
      userData.name ||
      userData.displayName ||
      "-";

    const company = userData.company_name || "-";
    const cvr = userData.vat_number || "-";
    const baseAddr = userData.base_address || "-";

    return [
      { label: "Navn", value: name, icon: "person-outline" },
      { label: "Email", value: email, icon: "mail-outline" },
      { label: "Telefon", value: phone, icon: "call-outline" },
      { label: "Firma", value: company, icon: "business-outline" },
      { label: "CVR", value: cvr, icon: "document-text-outline" },
      { label: "Adresse", value: baseAddr, icon: "location-outline" },
    ].filter((r) => r.value && r.value !== "-");
  }, [userData]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={styles._primary.color} />
      </View>
    );
  }

  if (!userData) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Ingen brugerdata fundet.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.heroBadge}>
          <Ionicons name="person-circle-outline" size={22} color={styles._primary.color} />
        </View>
        <View style={styles.heroTextWrap}>
          <Text style={styles.header} numberOfLines={1}>
            Profiloplysninger
          </Text>
          <Text style={styles.subHeader}>Dine kontaktoplysninger på HarborHub</Text>
        </View>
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
