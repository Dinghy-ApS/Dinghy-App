// components/boatowners/profile/OwnerHelpLegalScreen.js
import React from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

const DEFAULTS = {
  SUPPORT_URL: "https://www.harborhub.me/",
  PRIVACY_URL: "https://www.harborhub.me/privacy.html",
  TERMS_URL: "https://www.harborhub.me/terms.html",
  SUPPORT_EMAIL: "support@harborhub.me",
};

export default function OwnerHelpLegalScreen({ route }) {
  const params = route?.params || {};
  const SUPPORT_URL = params.SUPPORT_URL || DEFAULTS.SUPPORT_URL;
  const PRIVACY_URL = params.PRIVACY_URL || DEFAULTS.PRIVACY_URL;
  const TERMS_URL = params.TERMS_URL || DEFAULTS.TERMS_URL;
  const SUPPORT_EMAIL = params.SUPPORT_EMAIL || DEFAULTS.SUPPORT_EMAIL;

  const openInBrowser = (url) => WebBrowser.openBrowserAsync(url);
  const emailSupport = () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`);

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <View style={s.card}>
          <Text style={s.h1}>Hjælp & juridisk</Text>
          <Text style={s.meta}>Find support, privatlivspolitik og vilkår.</Text>
        </View>

        <View style={s.card}>
          <Text style={s.h2}>Links</Text>

          <View style={s.btnRow}>
            <TouchableOpacity style={s.btn} onPress={() => openInBrowser(SUPPORT_URL)}>
              <Text style={s.btnText}>Support</Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.btn} onPress={() => openInBrowser(PRIVACY_URL)}>
              <Text style={s.btnText}>Privatliv</Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.btn} onPress={() => openInBrowser(TERMS_URL)}>
              <Text style={s.btnText}>Vilkår</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={emailSupport} style={s.emailLink}>
            <Text style={s.emailText}>Skriv til {SUPPORT_EMAIL}</Text>
          </TouchableOpacity>
        </View>

        <View style={s.card}>
          <View style={s.tipHeader}>
            <View style={s.tipIcon}>
              <Ionicons name="information" size={18} color="#0B5FA5" />
            </View>
            <Text style={s.h2}>Tip</Text>
          </View>
          <Text style={s.meta}>
            Hvis du oplever problemer med betaling eller MitID, så skriv til support med en kort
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

  btnRow: { flexDirection: "row", gap: 10, marginTop: 12 },
  btn: {
    flex: 1,
    backgroundColor: "#E6F0FF",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#CFE0FF",
  },
  btnText: { fontWeight: "800", color: "#0B5FA5" },

  emailLink: { marginTop: 12, alignItems: "center", paddingVertical: 10 },
  emailText: { fontWeight: "800", color: "#0B5FA5" },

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
