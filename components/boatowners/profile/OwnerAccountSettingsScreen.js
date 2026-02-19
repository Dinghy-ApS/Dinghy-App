// components/boatowners/profile/OwnerAccountSettingsScreen.js
import React from "react";
import { View, Text, ScrollView, Pressable, Alert, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import DeleteAccountSection from "../../shared/profile/DeleteAccountSection";
import { logout } from "../../../services/authService";

export default function OwnerAccountSettingsScreen() {
  const handleLogout = async () => {
    try {
      await logout();
      Alert.alert("Logget ud", "Du er nu logget ud.");
    } catch (err) {
      console.error("Fejl ved log ud:", err);
      Alert.alert("Fejl", "Kunne ikke logge ud, prøv igen.");
    }
  };

  return (
    <SafeAreaView style={s.safe} edges={["left", "right", "bottom"]}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <View style={s.card}>
          <Text style={s.h1}>Kontoindstillinger</Text>
          <Text style={s.meta}>Log ud eller administrér din konto.</Text>
        </View>

        <View style={s.card}>
          <Pressable onPress={handleLogout} style={({ pressed }) => [s.logoutBtn, pressed && s.pressed]}>
            <Ionicons name="log-out-outline" size={18} color="#DC2626" />
            <Text style={s.logoutText}>Log ud</Text>
          </Pressable>
        </View>

        <DeleteAccountSection style={{ marginTop: 4 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F5F7FB" },
  screen: { flex: 1, backgroundColor: "#F5F7FB" },
  content: { padding: 16, paddingBottom: 24, gap: 12 },

  card: {
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E7EEF8",
  },

  h1: { fontSize: 22, fontWeight: "900", color: "#111827" },
  meta: { marginTop: 6, fontSize: 13, color: "#6B7280", lineHeight: 18 },

  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "#F3C3C3",
    backgroundColor: "#FFF",
  },
  logoutText: { fontWeight: "900", color: "#DC2626" },
  pressed: { opacity: 0.75 },
});
