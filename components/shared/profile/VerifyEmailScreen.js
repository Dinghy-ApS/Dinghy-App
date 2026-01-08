import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Linking,
} from "react-native";

import {
  resendSignupVerification,
  getSession,
  getCurrentUser,
} from "../../../services/authService";

import styles from "../../../styles/shared/profile/loginStyles";

export default function VerifyEmailScreen({ navigation, route }) {
  const emailFromRoute = route?.params?.email || "";
  const email = useMemo(() => (emailFromRoute || "").trim(), [emailFromRoute]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const openMailApp = async () => {
    try {
      await Linking.openURL("mailto:");
    } catch (e) {
      Alert.alert("Kunne ikke åbne mail", "Åbn din mail-app manuelt og tjek indbakken.");
    }
  };

  const handleResend = async () => {
    if (!email) {
      Alert.alert("Mangler e-mail", "Gå tilbage og indtast din e-mail igen.");
      return;
    }
    if (cooldown > 0) return;

    try {
      setIsSubmitting(true);
      await resendSignupVerification(email);
      setCooldown(30);
      Alert.alert("Sendt", "Vi har sendt en ny bekræftelsesmail. Tjek også spam/uønsket.");
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke sende igen. Prøv senere.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleIHaveVerified = async () => {
    try {
      setIsSubmitting(true);

      // Korrekt check: email_confirmed_at (ikke bare "har session")
      let u = null;
      try {
        u = await getCurrentUser();
      } catch (_) {
        // fallback hvis getCurrentUser ikke findes/fejler
        u = null;
      }

      if (!u) {
        // fallback: hvis der ingen user er, har vi heller ingen verified status
        const session = await getSession();
        if (!session?.user) {
          Alert.alert(
            "Ikke bekræftet endnu",
            "Jeg kan ikke se en aktiv bruger endnu. Klik på linket i mailen og prøv igen."
          );
          return;
        }
        u = session.user;
      }

      if (!u?.email_confirmed_at) {
        Alert.alert(
          "Ikke bekræftet endnu",
          "Din e-mail er endnu ikke bekræftet. Klik på linket i mailen og prøv igen."
        );
        return;
      }

      // Hvis verified, så tager App.js over og sender brugeren videre
      Alert.alert("OK", "Din e-mail er bekræftet. Du bliver sendt videre.");
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Kunne ikke opdatere status. Prøv igen.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Image source={require("../../../assets/logo.png")} style={styles.logoImage} />

      <Text style={[styles.signUpText, { textAlign: "center" }]}>
        Tjek din e-mail og bekræft din konto.
        {email ? `\n\nE-mail: ${email}` : ""}
      </Text>

      <TouchableOpacity
        style={[styles.loginButton, isSubmitting && styles.loginButtonDisabled]}
        onPress={openMailApp}
        disabled={isSubmitting}
      >
        {isSubmitting ? <ActivityIndicator /> : <Text style={styles.loginText}>Åbn mail</Text>}
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.loginButton, (isSubmitting || cooldown > 0) && styles.loginButtonDisabled]}
        onPress={handleResend}
        disabled={isSubmitting || cooldown > 0}
      >
        {isSubmitting ? (
          <ActivityIndicator />
        ) : (
          <Text style={styles.loginText}>
            {cooldown > 0 ? `Send igen (${cooldown}s)` : "Send igen"}
          </Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={handleIHaveVerified} disabled={isSubmitting}>
        <Text style={styles.forgotPassword}>Jeg har bekræftet</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.replace("LoginScreen")} disabled={isSubmitting}>
        <Text style={styles.signUpText}>
          Tilbage til <Text style={{ fontWeight: "bold" }}>Log ind</Text>
        </Text>
      </TouchableOpacity>
    </View>
  );
}