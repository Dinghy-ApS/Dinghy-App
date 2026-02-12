// components/mechanics/profile/ProviderHelpLegalScreen.js
import React from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";

const DEFAULTS = {
  SUPPORT_URL: "https://www.harborhub.me/kontakt.html",
  PRIVACY_URL: "https://www.harborhub.me/privacy.html",
  TERMS_URL: "https://www.harborhub.me/terms.html",
  LEGAL_URL: "https://www.harborhub.me/juridisk.html",
  SUPPORT_EMAIL: "support@harborhub.me",
};

export default function ProviderHelpLegalScreen({ route }) {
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
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={local.heroBadge}>
          <Feather name="help-circle" size={17} color={COLORS.accent} />
        </View>
        <Text style={styles.cardTitle}>Hjælp & juridisk</Text>
        <Text style={styles.cardMeta}>Find support, privatlivspolitik, vilkår og juridisk info.</Text>
      </View>

      <View style={[styles.card, { marginBottom: 12 }]}>
        <Text style={styles.cardTitle}>Links</Text>

        <View style={local.linkGrid}>
          {linkItems.map((item) => (
            <TouchableOpacity key={item.label} style={local.linkCard} onPress={() => openInBrowser(item.url)}>
              <View style={local.linkIconWrap}>
                <Feather name={item.icon} size={16} color={COLORS.accent} />
              </View>
              <Text style={local.linkLabel}>{item.label}</Text>
              <Feather name="arrow-up-right" size={15} color={COLORS.accent} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity onPress={emailSupport} style={local.emailLink}>
          <Feather name="mail" size={14} color={COLORS.accent} />
          <Text style={local.emailText}>Skriv til {SUPPORT_EMAIL}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={local.tipHeader}>
          <View style={local.tipIcon}>
            <Feather name="info" size={18} color={COLORS.accent} />
          </View>
          <Text style={styles.cardTitle}>Tip</Text>
        </View>
        <Text style={styles.cardMeta}>
          Hvis du oplever problemer med betaling eller MitID, så skriv til support med en kort beskrivelse og tidspunkt.
        </Text>
      </View>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#E6F0FF",
    borderWidth: 1,
    borderColor: "#D6E6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  linkGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  linkCard: {
    width: "48%",
    backgroundColor: "#E6F0FB",
    borderColor: "#D6E6FF",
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
  linkLabel: { flex: 1, color: COLORS.accent, fontWeight: "700" },
  emailLink: {
    marginTop: 12,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  emailText: { color: COLORS.accent, fontWeight: "700" },
  tipHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  tipIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#E6F0FF",
    alignItems: "center",
    justifyContent: "center",
  },
});
