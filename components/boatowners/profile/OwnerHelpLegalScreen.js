// components/boatowners/profile/OwnerHelpLegalScreen.js
import React from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

const ACCENT = "#0A84FF";
const ACCENT_BG = "#EAF3FF";
const ACCENT_BORDER = "#D6E6FF";

const DEFAULTS = {
  SUPPORT_URL: "https://www.harborhub.me/kontakt.html",
  PRIVACY_URL: "https://www.harborhub.me/privacy.html",
  TERMS_URL: "https://www.harborhub.me/terms.html",
  LEGAL_URL: "https://www.harborhub.me/juridisk.html",
  SUPPORT_EMAIL: "support@harborhub.me",
};

export default function OwnerHelpLegalScreen({ route }) {
  const params = route?.params || {};
  const SUPPORT_URL = params.SUPPORT_URL || DEFAULTS.SUPPORT_URL;
  const PRIVACY_URL = params.PRIVACY_URL || DEFAULTS.PRIVACY_URL;
  const TERMS_URL = params.TERMS_URL || DEFAULTS.TERMS_URL;
  const LEGAL_URL = params.LEGAL_URL || DEFAULTS.LEGAL_URL;
  const SUPPORT_EMAIL = params.SUPPORT_EMAIL || DEFAULTS.SUPPORT_EMAIL;

  const openInBrowser = (url) => WebBrowser.openBrowserAsync(url);
  const emailSupport = () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`);
  const linkItems = [
    { label: "Support", icon: "life-buoy", url: SUPPORT_URL },
    { label: "Privatliv", icon: "shield", url: PRIVACY_URL },
    { label: "Vilkår", icon: "file-text", url: TERMS_URL },
    { label: "Juridisk", icon: "book-open", url: LEGAL_URL },
  ];

  return (
    <SafeAreaView style={s.safe} edges={["left", "right", "bottom"]}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <View style={s.card}>
          <View style={s.heroBadge}>
            <Feather name="help-circle" size={17} color={ACCENT} />
          </View>
          <Text style={s.h1}>Hjælp & juridisk</Text>
          <Text style={s.meta}>Find support, privatlivspolitik, vilkår og juridisk info.</Text>
        </View>

        <View style={s.card}>
          <Text style={s.h2}>Links</Text>

          <View style={s.linkGrid}>
            {linkItems.map((item) => (
              <TouchableOpacity key={item.label} style={s.linkCard} onPress={() => openInBrowser(item.url)}>
                <View style={s.linkIconWrap}>
                  <Feather name={item.icon} size={16} color={ACCENT} />
                </View>
                <Text style={s.linkLabel}>{item.label}</Text>
                <Feather name="arrow-up-right" size={15} color={ACCENT} />
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity onPress={emailSupport} style={s.emailLink}>
            <Feather name="mail" size={14} color={ACCENT} />
            <Text style={s.emailText}>Skriv til {SUPPORT_EMAIL}</Text>
          </TouchableOpacity>
        </View>

        <View style={s.card}>
          <View style={s.tipHeader}>
            <View style={s.tipIcon}>
              <Feather name="info" size={18} color={ACCENT} />
            </View>
            <Text style={s.h2}>Tip</Text>
          </View>
          <Text style={s.meta}>
            Hvis du oplever problemer med betaling, så skriv til support med en kort
            beskrivelse og tidspunkt.
          </Text>
        </View>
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

  h1: { fontSize: 28, fontWeight: "800", color: "#111827", marginBottom: 6 },
  h2: { fontSize: 16, fontWeight: "800", color: "#111827" },
  meta: { marginTop: 6, fontSize: 13, color: "#6B7280", lineHeight: 18 },
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ACCENT_BG,
    borderWidth: 1,
    borderColor: ACCENT_BORDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },

  linkGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  linkCard: {
    width: "48%",
    backgroundColor: ACCENT_BG,
    borderColor: ACCENT_BORDER,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  linkIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  linkLabel: { flex: 1, fontWeight: "800", color: ACCENT },

  emailLink: {
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    flexDirection: "row",
    gap: 8,
  },
  emailText: { fontWeight: "800", color: ACCENT },

  tipHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  tipIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: ACCENT_BG,
    alignItems: "center",
    justifyContent: "center",
  },
});
