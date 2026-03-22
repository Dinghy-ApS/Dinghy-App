// /components/mechanics/onboarding/OnboardingHelpScreen.js
import React, { useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, SafeAreaView, Linking } from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";

import styles from "../../../styles/mechanics/onboarding/onboardingHelpStyles";
import OnboardingHeader from "./OnboardingHeader";

WebBrowser.maybeCompleteAuthSession();

const DEFAULT_CONTACT_URL = "https://www.dinghy.dk/kontakt.html";
const DEFAULT_GUIDE_URL = "https://www.dinghy.dk/faq.html";

export default function OnboardingHelpScreen({ navigation, route }) {
  const contactUrl = route?.params?.contactUrl || DEFAULT_CONTACT_URL;
  const guideUrl = route?.params?.guideUrl || DEFAULT_GUIDE_URL;

  const openUrl = useCallback(async (url, title = "Kunne ikke åbne link") => {
    try {
      if (!url) throw new Error("Mangler link.");

      // Brug in-app browser for en mere “app” følelse
      const res = await WebBrowser.openBrowserAsync(url, {
        presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
        controlsColor: "#0A84FF",
      });

      // Hvis user lukker browseren: no-op
      if (res?.type === "cancel") return;
    } catch (e) {
      // Fallback: prøv Linking
      try {
        await Linking.openURL(url);
      } catch {
        DinghyAlert.show(title, "Prøv igen om lidt.", { type: "danger" });
      }
    }
  }, []);

  const openGuide = useCallback(() => openUrl(guideUrl), [openUrl, guideUrl]);
  const openContact = useCallback(
    () => openUrl(contactUrl, "Kunne ikke åbne kontaktsiden"),
    [openUrl, contactUrl]
  );

  const rows = useMemo(
    () => [
      {
        key: "contact",
        icon: "message-circle",
        title: "Skriv til os",
        subtitle: "Åbn kontakt-siden på dinghy.dk",
        onPress: openContact,
      },
      {
        key: "guide",
        icon: "book-open",
        title: "Åbn guiden",
        subtitle: "Læs FAQ og vejledning på dinghy.dk",
        onPress: openGuide,
      },
    ],
    [openContact, openGuide]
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
            Hvis noget driller, kan du kontakte os eller åbne guiden på hjemmesiden.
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
                  <Feather name={r.icon} size={18} color={styles.iconColor.color} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{r.title}</Text>
                  <Text style={styles.rowSub} numberOfLines={2}>
                    {r.subtitle}
                  </Text>
                </View>
              </View>

              <Feather name="chevron-right" size={18} color={styles.chevronColor.color} />
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.tipCard}>
          <View style={styles.tipIcon}>
            <Feather name="help-circle" size={16} color={styles.iconColor.color} />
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
