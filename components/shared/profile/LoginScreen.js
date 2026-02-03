// components/shared/profile/LoginScreen.js
import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  useWindowDimensions,
} from "react-native";

import { signIn } from "../../../services/authService";
import { signInWithAppleNative } from "../../../services/auth/socialAuth";

import styles from "../../../styles/shared/profile/loginStyles";

// Sentry er valgfrit – undgår bundler-crash hvis filen ikke findes
let SentryMod = null;
try {
  SentryMod = require("../../../sentry");
} catch (_) {
  SentryMod = null;
}

// AppleAuthentication kan være “ikke tilgængelig” i en build der ikke har modulet
let AppleAuthentication = null;
try {
  AppleAuthentication = require("expo-apple-authentication");
} catch (_) {
  AppleAuthentication = null;
}

export default function LoginScreen({ navigation }) {
  const { height } = useWindowDimensions();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // ✅ Split loading states (så loader sidder på korrekt knap)
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isAppleSubmitting, setIsAppleSubmitting] = useState(false);
  const [isFacebookSubmitting, setIsFacebookSubmitting] = useState(false);

  // Rendér ikke Apple-knappen før modulet + native view er tilgængeligt
  const [appleAvailable, setAppleAvailable] = useState(false);

  // ✅ Lås hele skærmen mens en flow kører, så man ikke kan trykke på andet
  const anyLoading = isEmailSubmitting || isAppleSubmitting || isFacebookSubmitting;

  const logoSize = useMemo(() => {
    const s = Math.round(height * 0.16);
    return Math.max(110, Math.min(160, s));
  }, [height]);

  useEffect(() => {
    let alive = true;

    (async () => {
      try {
        if (Platform.OS !== "ios") return;
        if (!AppleAuthentication?.isAvailableAsync) return;

        const ok = await AppleAuthentication.isAvailableAsync();
        if (!alive) return;

        setAppleAvailable(!!ok);
      } catch (_) {
        if (!alive) return;
        setAppleAvailable(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const captureError = (err) => {
    try {
      const native = SentryMod?.Sentry?.Native || SentryMod?.Native;
      native?.captureException?.(err);
    } catch (_) {}
  };

  const handleEmailLogin = async () => {
    const cleanEmail = (email || "").trim();

    if (!cleanEmail || !password) {
      Alert.alert("Manglende info", "Indtast både e-mail og adgangskode.");
      return;
    }

    try {
      setIsEmailSubmitting(true);

      const { session } = await signIn(cleanEmail, password);

      if (!session) {
        Alert.alert(
          "Login fejl",
          "Kunne ikke logge ind. Tjek e-mail/adgangskode og prøv igen."
        );
        return;
      }

      Alert.alert("Succes", "Du er logget ind!");
    } catch (error) {
      captureError(error);
      Alert.alert(
        "Login fejl",
        error?.message ||
          "Kunne ikke logge ind. Tjek e-mail/adgangskode og prøv igen."
      );
    } finally {
      setIsEmailSubmitting(false);
    }
  };

  const handleAppleLogin = async () => {
    try {
      setIsAppleSubmitting(true);

      const ok = await signInWithAppleNative();
      if (ok === false) return; // user cancelled

      Alert.alert("Succes", "Du er logget ind!");
    } catch (error) {
      captureError(error);
      Alert.alert(
        "Apple login fejl",
        error?.message || "Noget gik galt. Prøv igen."
      );
    } finally {
      setIsAppleSubmitting(false);
    }
  };

  // Hvis du stadig har Facebook-knappen i UI, men vil deaktivere login-flow lige nu,
  // så kan du lade den være en placeholder:
  const handleFacebookLogin = async () => {
    try {
      setIsFacebookSubmitting(true);

      // TODO: implementér Facebook igen senere
      Alert.alert("Kommer snart", "Facebook-login er ikke aktiveret endnu.");
    } catch (error) {
      captureError(error);
      Alert.alert("Facebook login fejl", error?.message || "Noget gik galt.");
    } finally {
      setIsFacebookSubmitting(false);
    }
  };

  const showAppleButton =
    Platform.OS === "ios" &&
    appleAvailable &&
    AppleAuthentication?.AppleAuthenticationButton;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Image
            source={require("../../../assets/logo.png")}
            style={[styles.logoImage, { width: logoSize, height: logoSize }]}
          />

          {/* ✅ Social login */}
          <View style={styles.socialContainer}>
            {showAppleButton ? (
              <View style={styles.appleWrap}>
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={
                    AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
                  }
                  buttonStyle={
                    AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                  }
                  cornerRadius={styles.appleButton.borderRadius}
                  style={[
                    styles.appleButton,
                    anyLoading && styles.buttonDisabledOpacity,
                  ]}
                  onPress={handleAppleLogin}
                  disabled={anyLoading}
                />

                {/* ✅ Apple loader overlay (så Apple “viser loading” tydeligt) */}
                {isAppleSubmitting ? (
                  <View style={styles.appleLoadingOverlay} pointerEvents="none">
                    <ActivityIndicator color="#fff" />
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* ✅ Facebook: loader kun hvis Facebook er i gang */}
            <TouchableOpacity
              onPress={handleFacebookLogin}
              disabled={anyLoading}
              activeOpacity={0.85}
              style={[
                styles.facebookButton,
                anyLoading && styles.buttonDisabledOpacity,
              ]}
            >
              {isFacebookSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.facebookText}>Fortsæt med Facebook</Text>
              )}
            </TouchableOpacity>
          </View>

          {/* Divider */}
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>eller</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* ✅ Email/password */}
          <TextInput
            style={styles.input}
            placeholder="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!anyLoading}
            returnKeyType="next"
          />

          <TextInput
            style={styles.input}
            placeholder="Adgangskode"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!anyLoading}
            returnKeyType="go"
            onSubmitEditing={handleEmailLogin}
          />

          <TouchableOpacity
            style={[
              styles.primaryButton,
              anyLoading && styles.buttonDisabledOpacity,
            ]}
            onPress={handleEmailLogin}
            disabled={anyLoading}
            activeOpacity={0.85}
          >
            {isEmailSubmitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryButtonText}>Log ind</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate("PasswordReset")}
            disabled={anyLoading}
            activeOpacity={0.85}
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>Glemt adgangskode?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate("SignUp")}
            disabled={anyLoading}
            activeOpacity={0.85}
            style={styles.linkButton}
          >
            <Text style={styles.footerText}>
              Ingen konto? <Text style={styles.footerTextStrong}>Tilmeld</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
