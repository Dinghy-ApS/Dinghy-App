// components/shared/profile/LoginScreen.js
import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  useWindowDimensions,
  Keyboard,
  TouchableWithoutFeedback,
  findNodeHandle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";

import {
  signIn,
  getUserRole,
  logout,
  isEmailVerified,
  isOwnerEmailVerificationRequired,
  isProviderEmailVerificationRequired,
} from "../../../services/authService";
import { signInWithAppleNative } from "../../../services/auth/socialAuth";

import styles from "../../../styles/shared/profile/loginStyles";
import PasswordInput from "./PasswordInput";
import AppAlert from "../AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";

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

export default function LoginScreen({ navigation, route }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const scrollRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [prefilledFromStorage, setPrefilledFromStorage] = useState(false);

  // ✅ Split loading states (så loader sidder på korrekt knap)
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);
  const [isAppleSubmitting, setIsAppleSubmitting] = useState(false);

  // Rendér ikke Apple-knappen før modulet + native view er tilgængeligt
  const [appleAvailable, setAppleAvailable] = useState(false);

  // ✅ Keyboard state (så vi kan undgå “alt for langt op”)
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // ✅ Lås hele skærmen mens en flow kører, så man ikke kan trykke på andet
  const anyLoading = isEmailSubmitting || isAppleSubmitting;
  const { alertProps, showAlert, showConfirm } = useAppAlert();
  const PENDING_VERIFY_EMAIL_KEY = "pending_verify_email";
  const requireOwnerEmailVerification = useMemo(
    () => isOwnerEmailVerificationRequired(),
    []
  );
  const requireProviderEmailVerification = useMemo(
    () => isProviderEmailVerificationRequired(),
    []
  );

  // ✅ Bedre KAV offset: safe-area + lidt luft (header kan variere, men dette er stabilt)
  // Ingen navigation header (headerShown: false) → offset er 0
  const keyboardVerticalOffset = 0;

  const heroHeight = useMemo(() => {
    const h = Math.round(height * 0.22);
    return Math.max(140, Math.min(220, h));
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

  useEffect(() => {
    const routeEmail = route?.params?.email;
    const cleanRouteEmail = String(routeEmail || "").trim();
    if (cleanRouteEmail) {
      setEmail(cleanRouteEmail);
      return;
    }

    if (prefilledFromStorage) return;

    let alive = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(PENDING_VERIFY_EMAIL_KEY);
        if (!alive) return;
        const cleanSaved = String(saved || "").trim();
        if (cleanSaved) setEmail(cleanSaved);
      } catch {
        // ignore storage read errors
      } finally {
        if (alive) setPrefilledFromStorage(true);
      }
    })();

    return () => {
      alive = false;
    };
  }, [route?.params?.email, prefilledFromStorage]);

  // ✅ Lyt på keyboard events, så vi kan skifte layout når keyboard er åbent
  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const s1 = Keyboard.addListener(showEvt, () => setKeyboardOpen(true));
    const s2 = Keyboard.addListener(hideEvt, () => setKeyboardOpen(false));

    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  const captureError = (err) => {
    try {
      const native = SentryMod?.Sentry?.Native || SentryMod?.Native;
      native?.captureException?.(err);
    } catch (_) {}
  };

  // ✅ Scroll så input altid er synligt over keyboard
  const scrollToInput = useCallback((inputRef) => {
    const node = findNodeHandle(inputRef?.current);
    if (!node) return;

    const responder = scrollRef.current?.getScrollResponder?.();
    if (!responder?.scrollResponderScrollNativeHandleToKeyboard) return;

    // ekstra “luft” over keyboard
    responder.scrollResponderScrollNativeHandleToKeyboard(node, 90, true);
  }, []);

  const handleEmailLogin = async () => {
    const cleanEmail = (email || "").trim();

    if (!cleanEmail || !password) {
      showAlert("Manglende info", "Indtast både e-mail og adgangskode.", { type: "warning" });
      return;
    }

    try {
      setIsEmailSubmitting(true);

      const { session } = await signIn(cleanEmail, password);

      if (!session) {
        showAlert("Login fejl", "Kunne ikke logge ind. Tjek e-mail og adgangskode og prøv igen.", { type: "danger" });
        return;
      }

      const u = session.user || null;
      const metaRole = String(u?.user_metadata?.role || "").trim().toLowerCase();
      const profileRole = u?.id ? await getUserRole(u.id) : null;
      const role = profileRole || (metaRole === "owner" || metaRole === "provider" ? metaRole : null);

      const requiresEmailVerification =
        (role === "owner" && requireOwnerEmailVerification) ||
        (role === "provider" && requireProviderEmailVerification);

      if (requiresEmailVerification && !isEmailVerified(u)) {
        await AsyncStorage.setItem(PENDING_VERIFY_EMAIL_KEY, cleanEmail);
        try {
          await logout();
        } catch {
          // ignore signout errors; guard is still in app bootstrap
        }

        const roleLabel = role === "provider" ? "mekaniker" : "bådejer";
        showAlert(
          "Bekræft din e-mail",
          `Du skal bekræfte din e-mail, før du kan logge ind som ${roleLabel}.`,
          { type: "info", label: "Gå til bekræftelse", onPress: () => navigation.navigate("VerifyEmail", { email: cleanEmail, role }) }
        );
        return;
      }

      await AsyncStorage.removeItem(PENDING_VERIFY_EMAIL_KEY);
      showAlert("Velkommen ombord!", "Du er nu logget ind.", { type: "success" });
    } catch (error) {
      captureError(error);
      showAlert("Login fejl", error?.message || "Kunne ikke logge ind. Tjek e-mail og adgangskode.", { type: "danger" });
    } finally {
      setIsEmailSubmitting(false);
    }
  };

const handleAppleLogin = async () => {
  try {
    setIsAppleSubmitting(true);

    const ok = await signInWithAppleNative();
    if (ok === false) return; // user cancelled

    // Ingen alert her – App.js router til CompleteProfile/Owner/Provider automatisk
  } catch (error) {
    captureError(error);
    showAlert("Apple login fejl", error?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
  } finally {
    setIsAppleSubmitting(false);
  }
};


  const showAppleButton =
    Platform.OS === "ios" &&
    appleAvailable &&
    AppleAuthentication?.AppleAuthenticationButton;

  return (
    <>
    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 120 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
          automaticallyAdjustKeyboardInsets={true}
        >
          <View style={[styles.layout, keyboardOpen && styles.layoutKeyboard]}>
            <View style={[styles.logoSurface, keyboardOpen && styles.logoSurfaceKeyboard]}>
              <Image
                source={require("../../../assets/Dinghy-logo1.png")}
                style={[styles.logoHeroSingle, { height: keyboardOpen ? 40 : heroHeight }]}
              />
            </View>

            <View style={[styles.formCard, keyboardOpen && styles.formCardKeyboard]}>
              <Text style={styles.headerTitle}>Velkommen</Text>
              <Text style={styles.headerSubtitle}>Log ind for at fortsætte</Text>

              {/* Social login — custom dansk Apple-knap */}
              {showAppleButton ? (
                <>
                  <TouchableOpacity
                    style={[styles.appleButton, anyLoading && styles.buttonDisabledOpacity]}
                    onPress={handleAppleLogin}
                    disabled={anyLoading}
                    activeOpacity={0.85}
                  >
                    {isAppleSubmitting ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="logo-apple" size={18} color="#fff" />
                        <Text style={styles.appleButtonText}>Log ind med Apple</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>eller</Text>
                    <View style={styles.dividerLine} />
                  </View>
                </>
              ) : null}

              {/* ✅ Email/password */}
              <TextInput
                ref={emailRef}
                style={styles.input}
                placeholder="E-mail"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!anyLoading}
                returnKeyType="next"
                textContentType="emailAddress"
                autoComplete="email"
                onFocus={() => scrollToInput(emailRef)}
                blurOnSubmit={false}
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <PasswordInput
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                placeholder="Adgangskode"
                editable={!anyLoading}
                returnKeyType="go"
                textContentType="password"
                autoComplete="password"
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
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
    <AppAlert {...alertProps} />
    </>
  );
}
