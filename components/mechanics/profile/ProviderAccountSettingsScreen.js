// components/mechanics/profile/ProviderAccountSettingsScreen.js
import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
} from "react-native";
import { Feather } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";

import MenuRow from "../../shared/profile/MenuRow";
import DeleteAccountSection from "../../shared/profile/DeleteAccountSection";

import { getProviderProfile } from "../../../services/providersService";
import { logout } from "../../../services/authService";

export default function ProviderAccountSettingsScreen({ navigation }) {
  const [email, setEmail] = useState(null);
  const [prov, setProv] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error: uErr } = await supabase.auth.getUser();
        if (uErr) throw uErr;

        const u = data?.user || null;
        if (!alive) return;

        setEmail(u?.email ?? null);

        if (!u?.id) {
          setLoading(false);
          return;
        }

        const profile = await getProviderProfile(u.id).catch(() => ({}));
        if (!alive) return;

        setProv(profile || {});
      } catch (e) {
        if (!alive) return;
        setError(e?.message || String(e));
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const resetToLogin = useCallback(() => {
    // ✅ Reset helst på parent/root navigator for at undgå “mellemskærm”
    const parent = navigation.getParent?.();
    if (parent?.reset) {
      parent.reset({ index: 0, routes: [{ name: "LoginScreen" }] });
      return;
    }
    navigation.reset({ index: 0, routes: [{ name: "LoginScreen" }] });
  }, [navigation]);

  const handleDeleted = useCallback(() => {
    resetToLogin();
  }, [resetToLogin]);

  const doLogout = useCallback(async () => {
    // Vis overlay NU (så UI ikke “hænger” i pressed state)
    setLoggingOut(true);

    // Giv RN en frame til at tegne overlay før vi logger ud
    await new Promise((r) => requestAnimationFrame(r));

    try {
      await logout();
      resetToLogin();
    } catch (e) {
      setLoggingOut(false);
      Alert.alert("Fejl", e?.message || "Kunne ikke logge ud.");
    }
  }, [resetToLogin]);

  const handleLogout = useCallback(() => {
    if (loggingOut) return;

    Alert.alert("Log ud", "Er du sikker på, at du vil logge ud?", [
      { text: "Annuller", style: "cancel" },
      { text: "Log ud", style: "destructive", onPress: doLogout },
    ]);
  }, [doLogout, loggingOut]);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter kontoinstillinger…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  const name = prov?.display_name || prov?.company_name || prov?.full_name || "Konto";

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingBottom: 28 }]}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Kontoinstillinger</Text>
          <Text style={styles.cardMeta}>
            {name}
            {email ? ` · ${email}` : ""}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Indstillinger</Text>

        <MenuRow
          icon="user"
          title="Profiloplysninger"
          subtitle="Navn og profilbillede"
          onPress={() =>
            Alert.alert("Kommer snart", "Her kan vi senere tilføje redigering af navn og profilbillede.")
          }
          disabled={loggingOut}
        />

        <MenuRow
          icon="arrow-down-circle"
          title="Udbetalinger"
          subtitle="Bankkonto og historik"
          onPress={() => navigation.navigate("ProviderPayouts")}
          disabled={loggingOut}
        />

        <MenuRow
          icon="help-circle"
          title="Hjælp & juridisk"
          subtitle="Support, privatliv og vilkår"
          onPress={() => navigation.navigate("ProviderHelpLegal")}
          disabled={loggingOut}
        />

        {/* Log ud */}
        <View style={styles.logoutCard}>
          <Pressable
            onPress={handleLogout}
            style={[styles.logoutGhost, loggingOut && { opacity: 0.7 }]}
            disabled={loggingOut}
          >
            {loggingOut ? (
              <ActivityIndicator />
            ) : (
              <Feather name="log-out" size={18} color={COLORS.danger} />
            )}
            <Text style={styles.logoutGhostText}>{loggingOut ? "Logger ud…" : "Log ud"}</Text>
          </Pressable>
        </View>

        <DeleteAccountSection style={styles.deleteSectionSpacing} onDeleted={handleDeleted} />
      </ScrollView>

      {/* ✅ Blocking overlay så man ikke ser “mellem-state” */}
      {loggingOut && (
        <View style={local.overlay}>
          <View style={local.overlayCard}>
            <ActivityIndicator />
            <Text style={local.overlayText}>Logger ud…</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  overlayCard: {
    backgroundColor: "#fff",
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  overlayText: {
    fontWeight: "800",
    color: "#111827",
  },
});
