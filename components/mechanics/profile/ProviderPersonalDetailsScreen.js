import React, { useMemo } from "react";
import { View, Text, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";

import styles from "../../../styles/mechanics/profile/providerPersonalDetailsStyles";
import { getProviderProfile } from "../../../services/providersService";
import { useSessionUserId } from "../../../stores/useSessionStore";
import ScreenLoader from "../../shared/ScreenLoader";

export default function ProviderPersonalDetailsScreen() {
  const uid = useSessionUserId();

  const { data: profile, isPending } = useQuery({
    queryKey: ["providerProfile", uid],
    queryFn: () => getProviderProfile(uid),
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  const rows = useMemo(() => {
    if (!profile) return [];

    return [
      { label: "Navn", value: profile.full_name, icon: "person-outline" },
      { label: "Email", value: profile.email, icon: "mail-outline" },
      { label: "Telefon", value: profile.phone, icon: "call-outline" },
      { label: "Firma", value: profile.company_name, icon: "business-outline" },
      { label: "CVR", value: profile.vat_number, icon: "document-text-outline" },
      { label: "Adresse", value: profile.base_address, icon: "location-outline" },
    ].filter((r) => r.value);
  }, [profile]);

  if (isPending) {
    return <ScreenLoader message="Henter dine oplysninger…" />;
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Ingen brugerdata fundet.</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle} numberOfLines={1}>
          Profiloplysninger
        </Text>
        <Text style={styles.pageSubtitle}>Dine kontaktoplysninger på Dinghy</Text>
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
