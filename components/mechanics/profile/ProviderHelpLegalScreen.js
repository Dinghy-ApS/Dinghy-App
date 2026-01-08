// components/mechanics/profile/ProviderHelpLegalScreen.js
import React from "react";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";

const DEFAULTS = {
  SUPPORT_URL: "https://www.harborhub.me/",
  PRIVACY_URL: "https://www.harborhub.me/privacy.html",
  TERMS_URL: "https://www.harborhub.me/terms.html",
  SUPPORT_EMAIL: "support@harborhub.me",
};

export default function ProviderHelpLegalScreen({ route }) {
  const params = route?.params || {};
  const SUPPORT_URL = params.SUPPORT_URL || DEFAULTS.SUPPORT_URL;
  const PRIVACY_URL = params.PRIVACY_URL || DEFAULTS.PRIVACY_URL;
  const TERMS_URL = params.TERMS_URL || DEFAULTS.TERMS_URL;
  const SUPPORT_EMAIL = params.SUPPORT_EMAIL || DEFAULTS.SUPPORT_EMAIL;

  const openInBrowser = (url) => WebBrowser.openBrowserAsync(url);
  const emailSupport = () => Linking.openURL(`mailto:${SUPPORT_EMAIL}`);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Hjælp & juridisk</Text>
        <Text style={styles.cardMeta}>Find support, privatlivspolitik og vilkår.</Text>
      </View>

      <View style={[styles.card, { marginBottom: 12 }]}>
        <Text style={styles.cardTitle}>Links</Text>

        <View style={styles.helpRow}>
          <TouchableOpacity style={styles.helpBtn} onPress={() => openInBrowser(SUPPORT_URL)}>
            <Text style={styles.helpBtnText}>Support</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.helpBtn} onPress={() => openInBrowser(PRIVACY_URL)}>
            <Text style={styles.helpBtnText}>Privatliv</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.helpBtn} onPress={() => openInBrowser(TERMS_URL)}>
            <Text style={styles.helpBtnText}>Vilkår</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity onPress={emailSupport} style={styles.helpEmailLink}>
          <Text style={styles.helpEmailText}>Skriv til {SUPPORT_EMAIL}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: "#E6F0FF", alignItems: "center", justifyContent: "center" }}>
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
