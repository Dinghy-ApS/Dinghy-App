// /components/boatowners/servicebook/OwnerServiceBookHomeScreen.js
import React, { useEffect, useState } from "react";
import { View, Text, Pressable, ActivityIndicator, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { listenBoats } from "../../../services/boatsService";
import styles, { colors } from "../../../styles/boatowners/servicebook/serviceBookStyles";

const FEATURE_ITEMS = [
  { icon: "time-outline",       text: "Komplet servicehistorik" },
  { icon: "notifications-outline", text: "Service-påmindelser" },
  { icon: "shield-checkmark-outline", text: "HarborHub-verificeret" },
  { icon: "analytics-outline",  text: "AI-forslag til næste service" },
];

export default function OwnerServiceBookHomeScreen({ navigation }) {
  const [uid,     setUid]     = useState(null);
  const [boats,   setBoats]   = useState([]);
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
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!uid) {
      setBoats([]);
      setLoading(false);
      return;
    }
    return listenBoats(
      uid,
      (list) => {
        setBoats(Array.isArray(list) ? list : []);
        setLoading(false);
      },
      (err) => {
        console.warn("[ServiceBookHome] realtime error:", err?.message || err);
        setLoading(false);
      }
    );
  }, [uid]);

  const openBoat = (b) => {
    navigation.navigate("OwnerServiceBookTimeline", {
      boatId: b.id,
      boatName: b.name || "Båd",
    });
  };

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right", "bottom"]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero header */}
        <View style={homeStyles.hero}>
          <View style={homeStyles.heroIconWrap}>
            <Ionicons name="book-outline" size={32} color={colors.primary} />
          </View>
          <Text style={homeStyles.heroTitle}>Digital Servicebog</Text>
          <Text style={homeStyles.heroSub}>
            Din båds komplette servicehistorik — altid tilgængelig og verificeret.
          </Text>

          {/* Feature pills */}
          <View style={homeStyles.featuresWrap}>
            {FEATURE_ITEMS.map((f) => (
              <View key={f.icon} style={homeStyles.featureChip}>
                <Ionicons name={f.icon} size={13} color={colors.primary} />
                <Text style={homeStyles.featureChipText}>{f.text}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Section header */}
        <View style={homeStyles.sectionRow}>
          <Text style={homeStyles.sectionLabel}>DINE BÅDE</Text>
          {!!boats.length && (
            <Text style={homeStyles.sectionCount}>{boats.length}</Text>
          )}
        </View>

        {/* Boats */}
        {loading ? (
          <View style={{ padding: 32, alignItems: "center" }}>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ marginTop: 10, color: colors.muted, fontWeight: "700" }}>Henter både…</Text>
          </View>
        ) : !boats.length ? (
          <View style={{ paddingHorizontal: 16 }}>
            <View style={[styles.card, homeStyles.emptyCard]}>
              <Ionicons name="boat-outline" size={36} color={colors.muted} style={{ marginBottom: 12 }} />
              <Text style={homeStyles.emptyTitle}>Ingen både endnu</Text>
              <Text style={homeStyles.emptySub}>
                Når du har en båd i appen, vises den automatisk her i din digitale servicebog.
              </Text>
            </View>
          </View>
        ) : (
          <View style={{ paddingHorizontal: 16, gap: 12 }}>
            {boats.map((b) => (
              <Pressable
                key={b.id}
                onPress={() => openBoat(b)}
                style={({ pressed }) => [styles.card, homeStyles.boatCard, { opacity: pressed ? 0.9 : 1 }]}
              >
                <View style={homeStyles.boatIconWrap}>
                  <Ionicons name="boat-outline" size={22} color={colors.primary} />
                </View>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={homeStyles.boatName} numberOfLines={1}>
                    {b.name || "Båd"}
                  </Text>
                  <Text style={homeStyles.boatMeta} numberOfLines={1}>
                    {[b.model, b.year, b.length ? `${b.length} m` : null].filter(Boolean).join(" · ") || "—"}
                  </Text>
                </View>

                <View style={homeStyles.boatArrow}>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const homeStyles = {
  hero: {
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 24,
    padding: 20,
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  heroIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: colors.text,
    marginBottom: 6,
  },
  heroSub: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
    fontWeight: "600",
  },
  featuresWrap: {
    marginTop: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  featureChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chipBorder,
  },
  featureChipText: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.text,
  },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "900",
    color: colors.muted,
    letterSpacing: 0.8,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: "900",
    color: colors.primary,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },

  boatCard: {
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  boatIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  boatName: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.text,
  },
  boatMeta: {
    marginTop: 3,
    fontSize: 12,
    color: colors.muted,
    fontWeight: "600",
  },
  boatArrow: {
    width: 32,
    height: 32,
    borderRadius: 999,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyCard: {
    padding: 28,
    alignItems: "center",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: colors.text,
    marginBottom: 8,
  },
  emptySub: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
    fontWeight: "600",
  },
};
