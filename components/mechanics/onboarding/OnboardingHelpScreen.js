// /components/mechanics/onboarding/OnboardingHelpScreen.js
import React, { useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, Alert, SafeAreaView, Linking } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";

import styles from "../../../styles/mechanics/onboarding/onboardingHelpStyles";
import OnboardingHeader from "./OnboardingHeader";

WebBrowser.maybeCompleteAuthSession();

const DEFAULT_SUPPORT_EMAIL = "support@harborhub.me";
const DEFAULT_GUIDE_URL = "https://www.harborhub.me/";

function encodeMailto({ to, subject, body }) {
  const s = encodeURIComponent(subject || "");
  const b = encodeURIComponent(body || "");
  const hasQuery = s || b;
  const q = hasQuery ? `?${s ? `subject=${s}` : ""}${s && b ? "&" : ""}${b ? `body=${b}` : ""}` : "";
  return `mailto:${to}${q}`;
}

export default function OnboardingHelpScreen({ navigation, route }) {
  const supportEmail = route?.params?.supportEmail || DEFAULT_SUPPORT_EMAIL;
  const guideUrl = route?.params?.guideUrl || DEFAULT_GUIDE_URL;

  const mailtoUrl = useMemo(() => {
    return encodeMailto({
      to: supportEmail,
      subject: "HarborHub support",
      body: "Hej HarborHub\n\nJeg har brug for hjælp til onboarding som mekaniker.\n\n—\n(Skriv gerne hvad du ser på skærmen + evt. et screenshot)",
    });
  }, [supportEmail]);

  const openWebsite = useCallback(async () => {
    try {
      if (!guideUrl) throw new Error("Mangler guide-link.");

      // Brug in-app browser for en mere “app” følelse
      const res = await WebBrowser.openBrowserAsync(guideUrl, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        controlsColor: "#0A84FF",
      });

      // Hvis user lukker browseren: no-op
      if (res?.type === "cancel") return;
    } catch (e) {
      // Fallback: prøv Linking
      try {
        await Linking.openURL(guideUrl);
      } catch {
        Alert.alert("Kunne ikke åbne link", "Prøv igen om lidt.");
      }
    }
  }, [guideUrl]);

  const openEmail = useCallback(async () => {
    try {
      await Linking.openURL(mailtoUrl);
    } catch (e) {
      Alert.alert(
        "Kunne ikke åbne mail-app",
        `Skriv til os på:\n${supportEmail}`
      );
    }
  }, [mailtoUrl, supportEmail]);

  const rows = useMemo(
    () => [
      {
        key: "email",
        icon: "mail",
        title: "Skriv til os",
        subtitle: supportEmail,
        onPress: openEmail,
      },
      {
        key: "guide",
        icon: "book-open",
        title: "Åbn guiden",
        subtitle: "Se trin-for-trin på hjemmesiden",
        onPress: openWebsite,
      },
    ],
    [openEmail, openWebsite, supportEmail]
  );

  return (
    <SafeAreaView style={styles.screen}>
      <OnboardingHeader
        title="Har du spørgsmål?"
        subtitle="Vælg en af mulighederne herunder – så hjælper vi dig hurtigt videre."
        onClose={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Hjælp & support</Text>
          <Text style={styles.cardSub}>
            Hvis noget driller, er det ofte hurtigst at sende en mail eller åbne guiden.
          </Text>

          <View style={styles.divider} />

          {rows.map((r, idx) => (
            <TouchableOpacity
              key={r.key}
              onPress={r.onPress}
              activeOpacity={0.85}
              style={[styles.row, idx === rows.length - 1 && { marginBottom: 0 }]}
            >
              <View style={styles.rowLeft}>
                <View style={styles.iconCircle}>
                  <Feather name={r.icon} size={18} color={styles.__C.primary} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{r.title}</Text>
                  <Text style={styles.rowSub} numberOfLines={2}>
                    {r.subtitle}
                  </Text>
                </View>
              </View>

              <Feather name="chevron-right" size={18} color={styles.__C.muted} />
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.tipCard}>
          <View style={styles.tipIcon}>
            <Text style={styles.tipEmoji}>💡</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.tipTitle}>Tip</Text>
            <Text style={styles.tipText}>
              Beskriv gerne hvad du prøver på, og vedhæft et screenshot – så kan vi hjælpe hurtigere.
            </Text>
          </View>
        </View>

        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.secondaryBtn} activeOpacity={0.85}>
          <Text style={styles.secondaryBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
