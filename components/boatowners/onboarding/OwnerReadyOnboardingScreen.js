import React, { useCallback, useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, SafeAreaView, ScrollView } from "react-native";
import { Feather } from "@expo/vector-icons";

import styles from "../../../styles/mechanics/requests/startTakingJobsStyles";
import OnboardingHeader from "../../mechanics/onboarding/OnboardingHeader";
import { saveOwnerOnboardingPatch } from "../../../services/profile/ownerOnboardingService";
import DinghyAlert from "../../../services/DinghyAlert";

const TOTAL_STEPS = 3;

export default function OwnerReadyOnboardingScreen({ navigation, route }) {
  const [saving, setSaving] = useState(false);

  const exitToOwnerHome = useCallback(() => {
    if (route?.params?.fromProfile && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("NewRequest");
  }, [navigation, route?.params?.fromProfile]);

  const finishOnboarding = useCallback(async () => {
    try {
      setSaving(true);
      await saveOwnerOnboardingPatch({
        completed: true,
        completed_at: new Date().toISOString(),
      });
      navigation.navigate("NewRequest");
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke afslutte onboarding.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [navigation]);

  const backToPreviousStep = useCallback(() => {
    if (navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("OwnerOnboardingNeeds");
  }, [navigation]);

  return (
    <SafeAreaView style={styles.screen}>
      <OnboardingHeader
        step={3}
        total={TOTAL_STEPS}
        title="Klar til at gå live"
        subtitle="Du er sat op. Opret din første opgave, så mekanikere kan se og byde."
        onBack={backToPreviousStep}
        onClose={exitToOwnerHome}
        helpText="Har du spørgsmål?"
        onHelp={() =>
          navigation.navigate("OnboardingHelp", {
            contactUrl: "https://www.dinghy.dk/kontakt.html",
            guideUrl: "https://www.dinghy.dk/faq.html",
          })
        }
      />

      <ScrollView contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
        <View style={styles.introStepsCard}>
          <Text style={styles.introBigTitle}>Du er næsten i mål</Text>

          <View style={styles.stepRow}>
            <View style={styles.stepIcon}>
              <Feather name="check-circle" size={18} color={styles._primary.color} />
            </View>
            <View style={styles.stepTextWrap}>
              <Text style={styles.stepTitle}>Båd oprettet</Text>
              <Text style={styles.stepDesc}>Du har mindst én båd klar til opgaver.</Text>
            </View>
          </View>

          <View style={styles.stepDivider} />

          <View style={styles.stepRow}>
            <View style={styles.stepIcon}>
              <Feather name="check-circle" size={18} color={styles._primary.color} />
            </View>
            <View style={styles.stepTextWrap}>
              <Text style={styles.stepTitle}>Standard detaljer gemt</Text>
              <Text style={styles.stepDesc}>Lokation og transportvalg bruges som forvalg.</Text>
            </View>
          </View>

          <View style={styles.stepDivider} />

          <View style={styles.stepRow}>
            <View style={styles.stepNum}>
              <Text style={styles.stepNumText}>3</Text>
            </View>
            <View style={styles.stepTextWrap}>
              <Text style={styles.stepTitle}>Gå live</Text>
              <Text style={styles.stepDesc}>Tryk på knappen herunder for at afslutte onboarding.</Text>
            </View>
            <View style={styles.stepIcon}>
              <Feather name="arrow-right-circle" size={18} color={styles._primary.color} />
            </View>
          </View>
        </View>

        <View style={{ height: 14 }} />

        <TouchableOpacity
          onPress={finishOnboarding}
          disabled={saving}
          style={[styles.primaryBtn, saving && { opacity: 0.75 }]}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Gå live</Text>}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate("OwnerOnboardingNeeds")} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
