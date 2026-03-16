// components/boatowners/profile/OwnerAccountSettingsScreen.js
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

import { logout } from "../../../services/authService";

export default function OwnerAccountSettingsScreen({ navigation }) {
  const [email, setEmail] = useState(null);
  const [displayName, setDisplayName] = useState(null);
  const [loading, setLoading] = useState(true);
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
        setDisplayName(
          u?.user_metadata?.full_name ||
          u?.user_metadata?.display_name ||
          u?.user_metadata?.name ||
          null
        );
      } catch {
        // ignore
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const resetToLogin = useCallback(() => {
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
    setLoggingOut(true);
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
        <Text style={styles.loaderText}>Henter kontoindstillinger…</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, styles.contentRaised, { paddingBottom: 28 }]}
      >
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Kontoindstillinger</Text>
          <Text style={styles.pageSubtitle}>
            {displayName || "Bådejer"}{email ? ` · ${email}` : ""}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Indstillinger</Text>

        <MenuRow
          icon="user"
          title="Profiloplysninger"
          subtitle="Personlige detaljer"
          onPress={() => navigation.navigate("OwnerPersonalDetails")}
          disabled={loggingOut}
        />

        <MenuRow
          icon="help-circle"
          title="Hjælp & juridisk"
          subtitle="Support, privatliv, vilkår og juridisk"
          onPress={() => navigation.navigate("OwnerHelpLegal")}
          disabled={loggingOut}
        />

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
