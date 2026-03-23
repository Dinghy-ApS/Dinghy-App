import React, { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
} from "react-native";
import { Feather } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { getBoats } from "../../../services/boatsService";
import styles from "../../../styles/mechanics/requests/startTakingJobsStyles";
import OnboardingHeader from "../../mechanics/onboarding/OnboardingHeader";
import DinghyAlert from "../../../services/DinghyAlert";

const TOTAL_STEPS = 3;

function findNavigatorWithRoute(nav, routeName) {
  let n = nav;
  while (n) {
    const st = n.getState?.();
    const names = st?.routeNames || [];
    if (Array.isArray(names) && names.includes(routeName)) return n;
    n = n.getParent?.();
  }
  return null;
}

export default function OwnerStartOnboardingScreen({ navigation, route }) {
  const [showIntro, setShowIntro] = useState(true);
  const [ownerId, setOwnerId] = useState(null);
  const [boatsCount, setBoatsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshBoats = useCallback(async (uidArg) => {
    const uid = uidArg || ownerId;
    if (!uid) {
      setBoatsCount(0);
      return;
    }
    try {
      const boats = await getBoats(uid);
      setBoatsCount(Array.isArray(boats) ? boats.length : 0);
    } catch {
      setBoatsCount(0);
    }
  }, [ownerId]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        const { data, error } = await supabase.auth.getUser();
        if (error) throw error;
        const uid = data?.user?.id ?? null;
        if (!alive) return;
        setOwnerId(uid);
        await refreshBoats(uid);
      } catch {
        if (!alive) return;
        setOwnerId(null);
        setBoatsCount(0);
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [refreshBoats]);

  useFocusEffect(
    useCallback(() => {
      refreshBoats();
    }, [refreshBoats])
  );

  const exitToOwnerHome = useCallback(() => {
    if (route?.params?.fromProfile && navigation.canGoBack()) {
      navigation.goBack();
      return;
    }
    navigation.navigate("NewRequest");
  }, [navigation, route?.params?.fromProfile]);

  const openHelp = useCallback(() => {
    navigation.navigate("OnboardingHelp", {
      contactUrl: "https://www.dinghy.dk/kontakt.html",
      guideUrl: "https://www.dinghy.dk/faq.html",
    });
  }, [navigation]);

  const onStart = useCallback(() => {
    setShowIntro(false);
  }, []);

  const backToIntro = useCallback(() => {
    setShowIntro(true);
  }, []);

  const openBoatForm = useCallback(() => {
    const navWithForm = findNavigatorWithRoute(navigation, "OwnerBoatForm");
    if (navWithForm) {
      navWithForm.navigate("OwnerBoatForm", { boatId: null, from: "OwnerOnboardingStart" });
      return;
    }
    navigation.navigate("OwnerBoatForm", { boatId: null, from: "OwnerOnboardingStart" });
  }, [navigation]);

  const onNext = useCallback(() => {
    if (boatsCount > 0) {
      navigation.navigate("OwnerOnboardingNeeds");
      return;
    }

    DinghyAlert.confirm("Tilføj en båd", "Du skal oprette mindst én båd for at fortsætte onboarding.", {
      confirmLabel: "Opret båd nu",
      onConfirm: openBoatForm,
    });
  }, [boatsCount, navigation, openBoatForm]);

  if (loading) {
    return (
      <View style={styles.screen}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
          <Text style={{ marginTop: 8 }}>Indlæser…</Text>
        </View>
      </View>
    );
  }

  if (showIntro) {
    return (
      <SafeAreaView style={styles.screen}>
        <OnboardingHeader
          step={0}
          total={TOTAL_STEPS}
          title="Kom i gang som bådejer"
          subtitle="Det tager under 2 minutter. Du kan altid ændre det senere."
          onClose={exitToOwnerHome}
          helpText="Har du spørgsmål?"
          onHelp={openHelp}
        />

        <ScrollView contentContainerStyle={styles.introContent} showsVerticalScrollIndicator={false}>
          <View style={styles.introStepsCard}>
            <Text style={styles.introBigTitle}>Sådan starter du</Text>

            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>1</Text>
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Opret båd</Text>
                <Text style={styles.stepDesc}>Tilføj din båd.</Text>
              </View>
              <View style={styles.stepIcon}>
                <Feather name="anchor" size={18} color={styles._primary.color} />
              </View>
            </View>

            <View style={styles.stepDivider} />

            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>2</Text>
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Standard detaljer</Text>
                <Text style={styles.stepDesc}>Vælg lokation og transport-præference.</Text>
              </View>
              <View style={styles.stepIcon}>
                <Feather name="settings" size={18} color={styles._primary.color} />
              </View>
            </View>

            <View style={styles.stepDivider} />

            <View style={styles.stepRow}>
              <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>3</Text>
              </View>
              <View style={styles.stepTextWrap}>
                <Text style={styles.stepTitle}>Gå live</Text>
                <Text style={styles.stepDesc}>Opret din første opgave, så mekanikere kan byde.</Text>
              </View>
              <View style={styles.stepIcon}>
                <Feather name="check-circle" size={18} color={styles._primary.color} />
              </View>
            </View>
          </View>

          <View style={{ height: 14 }} />

          <TouchableOpacity onPress={onStart} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Kom i gang</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <OnboardingHeader
        step={1}
        total={TOTAL_STEPS}
        title="Opret din første båd"
        subtitle="Du skal have mindst én båd, før du kan gå videre."
        onBack={backToIntro}
        onClose={exitToOwnerHome}
        helpText="Har du spørgsmål?"
        onHelp={openHelp}
      />

      <ScrollView contentContainerStyle={styles.formContent} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Mine både</Text>
          <Text style={styles.sectionSub}>
            {boatsCount > 0
              ? `Du har ${boatsCount} ${boatsCount === 1 ? "båd" : "både"} klar.`
              : "Du har endnu ikke oprettet en båd."}
          </Text>

          {boatsCount === 0 ? (
            <TouchableOpacity onPress={openBoatForm} style={[styles.mapBtn, { marginTop: 14 }]}>
              <Text style={styles.mapBtnText}>Tilføj båd</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={{ height: 16 }} />

        <TouchableOpacity
          onPress={onNext}
          style={[styles.primaryBtn, boatsCount === 0 && { opacity: 0.55 }]}
          disabled={boatsCount === 0}
        >
          <Text style={styles.primaryBtnText}>Næste</Text>
        </TouchableOpacity>

        <View style={{ height: 18 }} />
      </ScrollView>
    </SafeAreaView>
  );
}
