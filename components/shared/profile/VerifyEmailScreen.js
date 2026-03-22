import React, { useEffect, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { resendSignupVerification } from "../../../services/authService";
import DinghyAlert from "../../../services/DinghyAlert";
import styles from "../../../styles/shared/profile/loginStyles";

const PENDING_VERIFY_EMAIL_KEY = "pending_verify_email";

export default function VerifyEmailScreen({ navigation, route }) {
  const emailFromRoute = String(route?.params?.email || "").trim();
  const email = useMemo(() => emailFromRoute, [emailFromRoute]);

  const [storedEmail, setStoredEmail] = useState("");
  const [loadingStoredEmail, setLoadingStoredEmail] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const finalEmail = String(email || storedEmail || "").trim();

  useEffect(() => {
    if (!email) return;
    AsyncStorage.setItem(PENDING_VERIFY_EMAIL_KEY, email).catch(() => {});
  }, [email]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (email) {
          if (alive) setStoredEmail(email);
          return;
        }
        const saved = await AsyncStorage.getItem(PENDING_VERIFY_EMAIL_KEY);
        if (!alive) return;
        setStoredEmail(String(saved || "").trim());
      } catch {
        if (alive) setStoredEmail("");
      } finally {
        if (alive) setLoadingStoredEmail(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const openMailApp = useCallback(async () => {
    try {
      await Linking.openURL("mailto:");
    } catch {
      DinghyAlert.show("Kunne ikke åbne mail", "Åbn din mail-app manuelt og tjek indbakken.", { type: "danger" });
    }
  }, []);

  const handleResend = useCallback(async () => {
    if (!finalEmail) {
      DinghyAlert.show("Mangler e-mail", "Gå tilbage og indtast din e-mail igen.", { type: "danger" });
      return;
    }
    if (cooldown > 0) return;

    try {
      setIsSubmitting(true);
      await resendSignupVerification(finalEmail);
      setCooldown(30);
      DinghyAlert.show("Sendt", "Vi har sendt en ny bekræftelsesmail. Tjek også spam/uønsket.", { type: "success" });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke sende igen. Prøv senere.", { type: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  }, [cooldown, finalEmail]);

  const handleIHaveVerified = useCallback(async () => {
    if (finalEmail) {
      await AsyncStorage.removeItem(PENDING_VERIFY_EMAIL_KEY).catch(() => {});
      navigation.replace("LoginScreen", { email: finalEmail });
      return;
    }
    navigation.replace("LoginScreen");
  }, [finalEmail, navigation]);

  if (loadingStoredEmail) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={local.center}>
          <ActivityIndicator />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>
          <Image source={require("../../../assets/Dinghy-logo1.png")} style={[styles.logoImage, local.logo]} />

          <Text style={local.title}>Bekræft din e-mail</Text>
          <Text style={local.body}>
            Vi har sendt et bekræftelseslink til:
            {"\n"}
            <Text style={local.email}>{finalEmail || "din e-mail"}</Text>
            {"\n\n"}
            Åbn linket i mailen, og log derefter ind.
          </Text>

          <TouchableOpacity
            style={[styles.primaryButton, isSubmitting && styles.buttonDisabledOpacity]}
            onPress={openMailApp}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Åbn mail</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              local.secondaryButton,
              (isSubmitting || cooldown > 0) && styles.buttonDisabledOpacity,
            ]}
            onPress={handleResend}
            disabled={isSubmitting || cooldown > 0}
            activeOpacity={0.85}
          >
            <Text style={local.secondaryButtonText}>
              {cooldown > 0 ? `Send igen (${cooldown}s)` : "Send bekræftelsesmail igen"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleIHaveVerified}
            disabled={isSubmitting}
            activeOpacity={0.85}
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>Jeg har bekræftet, gå til log ind</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const local = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    width: 260,
    height: 173,
  },
  title: {
    width: "100%",
    textAlign: "center",
    color: "#0B1220",
    fontSize: 24,
    fontWeight: "900",
    marginBottom: 10,
  },
  body: {
    width: "100%",
    textAlign: "center",
    color: "#334155",
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
  },
  email: {
    color: "#0B1220",
    fontWeight: "800",
  },
  secondaryButton: {
    width: "100%",
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    marginTop: 10,
  },
  secondaryButtonText: {
    color: "#0B6EEF",
    fontWeight: "800",
    fontSize: 15,
  },
});
