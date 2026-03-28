// components/shared/profile/AuthLandingScreen.js
// Login-landing — email OTP, Google, Apple
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { AUTH_METHODS } from "../../../constants/authProviders";
import { sendOtp } from "../../../services/authService";
import { signInWithAppleNative, signInWithGoogle } from "../../../services/auth/socialAuth";
import AppAlert from "../AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";

// ─── Konstanter ───────────────────────────────────────────────────────────────
const BRAND      = "#0A84FF";
const BG         = "#F0F6FF";
const CARD_BG    = "#FFFFFF";
const TEXT       = "#0D1B2E";
const TEXT_MUTED = "#5C6E82";
const BORDER     = "#D0E4FF";

// Gæt om Apple er tilgængeligt
let AppleAuthentication = null;
try { AppleAuthentication = require("expo-apple-authentication"); } catch (_) {}

// ─── Komponent ────────────────────────────────────────────────────────────────
export default function AuthLandingScreen({ navigation }) {
  const { height } = useWindowDimensions();
  const insets     = useSafeAreaInsets();
  const inputRef   = useRef(null);
  const scrollRef  = useRef(null);

  const [identifier, setIdentifier]       = useState("");
  const [loading, setLoading]             = useState(false);
  const [socialLoading, setSocialLoading] = useState(null); // "google" | "apple"
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [keyboardOpen, setKeyboardOpen]   = useState(false);

  const { alertProps, showAlert } = useAppAlert();

  const heroHeight = useMemo(() => {
    const h = Math.round(height * 0.22);
    return Math.max(140, Math.min(220, h));
  }, [height]);

  // ── Apple tilgængelighed ───────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (Platform.OS !== "ios" || !AppleAuthentication?.isAvailableAsync) return;
        const ok = await AppleAuthentication.isAvailableAsync();
        if (alive) setAppleAvailable(!!ok);
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, []);

  // ── Keyboard state ────────────────────────────────────────────────────────
  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEvt, () => setKeyboardOpen(true));
    const s2 = Keyboard.addListener(hideEvt, () => setKeyboardOpen(false));
    return () => { s1.remove(); s2.remove(); };
  }, []);

  // ── Fortsæt med email ─────────────────────────────────────────────────────
  const handleContinue = useCallback(async () => {
    const clean = identifier.trim();
    if (!clean || !clean.includes("@")) {
      showAlert("Ugyldig e-mail", "Indtast en gyldig e-mailadresse.", { type: "warning" });
      return;
    }

    setLoading(true);
    try {
      await sendOtp(clean);
      navigation.navigate("AuthOTP", { identifier: clean });
    } catch (e) {
      const msg = String(e?.message || "");
      if (msg.toLowerCase().includes("already registered") || msg.toLowerCase().includes("already exists")) {
        showAlert(
          "Konto eksisterer allerede",
          "Denne e-mail er allerede tilknyttet en konto. Fortsæt med den samme metode du brugte første gang.",
          { type: "info" }
        );
      } else {
        showAlert("Fejl", msg || "Kunne ikke sende kode. Prøv igen.", { type: "danger" });
      }
    } finally {
      setLoading(false);
    }
  }, [identifier, navigation, showAlert]);

  // ── Google ────────────────────────────────────────────────────────────────
  const handleGoogle = useCallback(async () => {
    setSocialLoading("google");
    try {
      const ok = await signInWithGoogle();
      if (ok === false) return; // bruger annullerede
    } catch (e) {
      showAlert("Google-login fejl", e?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
    } finally {
      setSocialLoading(null);
    }
  }, [showAlert]);

  // ── Apple ─────────────────────────────────────────────────────────────────
  const handleApple = useCallback(async () => {
    setSocialLoading("apple");
    try {
      const ok = await signInWithAppleNative();
      if (ok === false) return;
    } catch (e) {
      showAlert("Apple-login fejl", e?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
    } finally {
      setSocialLoading(null);
    }
  }, [showAlert]);

  const anyLoading = loading || !!socialLoading;

  const showApple =
    Platform.OS === "ios" && appleAvailable && AppleAuthentication?.AppleAuthenticationButton;

  return (
    <>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView
          style={s.screen}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={0}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[s.scrollContent, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 120 }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
            showsVerticalScrollIndicator={false}
            automaticallyAdjustKeyboardInsets
          >
            <View style={[s.layout, keyboardOpen && s.layoutKeyboard]}>

              {/* Logo */}
              <View style={[s.logoSurface, keyboardOpen && s.logoSurfaceKeyboard]}>
                <Image
                  source={require("../../../assets/Dinghy-logo1.png")}
                  style={[s.logo, { height: keyboardOpen ? 40 : heroHeight }]}
                />
              </View>

              {/* Kort */}
              <View style={[s.card, keyboardOpen && s.cardKeyboard]}>
                <Text style={s.title}>Log ind eller opret dig</Text>

                {/* Input */}
                <View style={[s.inputRow, identifier.includes("@") && s.inputRowActive]}>
                  <Ionicons name="mail-outline" size={18} color={identifier.includes("@") ? BRAND : TEXT_MUTED} style={s.inputIcon} />
                  <TextInput
                    ref={inputRef}
                    style={s.input}
                    placeholder="E-mail"
                    placeholderTextColor={TEXT_MUTED}
                    value={identifier}
                    onChangeText={setIdentifier}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={!anyLoading}
                    returnKeyType="go"
                    onSubmitEditing={handleContinue}
                    textContentType="emailAddress"
                  />
                  {!!identifier && (
                    <TouchableOpacity
                      onPress={() => setIdentifier("")}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="close-circle" size={18} color={TEXT_MUTED} />
                    </TouchableOpacity>
                  )}
                </View>

                <Text style={s.hint}>Vi sender dig en 6-cifret kode på e-mail</Text>

                {/* Fortsæt-knap */}
                <TouchableOpacity
                  style={[s.primaryBtn, anyLoading && s.btnDisabled]}
                  onPress={handleContinue}
                  disabled={anyLoading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={s.primaryBtnText}>Fortsæt</Text>
                  )}
                </TouchableOpacity>

                {/* Separator */}
                <View style={s.dividerRow}>
                  <View style={s.dividerLine} />
                  <Text style={s.dividerText}>eller</Text>
                  <View style={s.dividerLine} />
                </View>

                {/* Social knapper */}
                <View style={s.socialRow}>
                  {/* Google */}
                  <TouchableOpacity
                    style={[s.socialBtn, s.googleBtn, anyLoading && s.btnDisabled]}
                    onPress={handleGoogle}
                    disabled={anyLoading}
                    activeOpacity={0.85}
                  >
                    {socialLoading === "google" ? (
                      <ActivityIndicator color={TEXT} size="small" />
                    ) : (
                      <>
                        <GoogleLogo />
                        <Text style={s.googleText}>Google</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {/* Apple */}
                  {showApple && (
                    <TouchableOpacity
                      style={[s.socialBtn, s.appleBtn, anyLoading && s.btnDisabled]}
                      onPress={handleApple}
                      disabled={anyLoading}
                      activeOpacity={0.85}
                    >
                      {socialLoading === "apple" ? (
                        <ActivityIndicator color="#fff" size="small" />
                      ) : (
                        <>
                          <Ionicons name="logo-apple" size={17} color="#fff" />
                          <Text style={s.appleText}>Apple</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>

              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>

      <AppAlert {...alertProps} />
    </>
  );
}

// ─── Google "G"-logo SVG lookalike via emojis ─────────────────────────────────
function GoogleLogo() {
  return (
    <View style={gl.wrap}>
      <Text style={gl.text}>G</Text>
    </View>
  );
}

const gl = StyleSheet.create({
  wrap: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: 13,
    fontWeight: "900",
    color: "#4285F4",
    lineHeight: 18,
    includeFontPadding: false,
  },
});

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },

  scrollContent: { flexGrow: 1 },

  layout: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
  },
  layoutKeyboard: {},

  logoSurface: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 32,
  },
  logoSurfaceKeyboard: { paddingBottom: 8 },

  logo: {
    width: "100%",
    resizeMode: "contain",
  },

  // ── Kort ──
  card: {
    backgroundColor: CARD_BG,
    borderRadius: 32,
    paddingHorizontal: 28,
    paddingTop: 36,
    paddingBottom: 36,
    marginHorizontal: 20,
    marginBottom: 40,
    ...Platform.select({
      ios: {
        shadowColor: BRAND,
        shadowOpacity: 0.10,
        shadowRadius: 32,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 6 },
    }),
  },
  cardKeyboard: { paddingTop: 24, paddingBottom: 20 },

  title: {
    fontSize: 22,
    fontWeight: "900",
    color: TEXT,
    textAlign: "center",
    marginBottom: 28,
    letterSpacing: -0.3,
  },

  // ── Input ──
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 16,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    marginBottom: 6,
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  inputRowActive: {
    borderColor: BRAND,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: Platform.OS === "ios" ? 15 : 13,
    fontSize: 15,
    fontWeight: "500",
    color: TEXT,
  },

  hint: {
    fontSize: 12,
    color: TEXT_MUTED,
    fontWeight: "500",
    marginBottom: 12,
    marginLeft: 4,
  },

  // ── Primær knap ──
  primaryBtn: {
    width: "100%",
    height: 52,
    borderRadius: 16,
    backgroundColor: BRAND,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    ...Platform.select({
      ios: {
        shadowColor: "#0066CC",
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 4 },
    }),
  },
  primaryBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 0.2,
  },
  btnDisabled: { opacity: 0.65 },

  // ── Separator ──
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 24,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#D8E7F3",
  },
  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: TEXT_MUTED,
    fontWeight: "700",
    letterSpacing: 0.5,
  },

  // ── Social ──
  socialRow: {
    flexDirection: "row",
    gap: 12,
  },
  socialBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  googleBtn: {
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: "#D1D5DB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
      android: { elevation: 2 },
    }),
  },
  googleText: {
    fontSize: 14,
    fontWeight: "700",
    color: TEXT,
  },
  appleBtn: {
    backgroundColor: "#000",
  },
  appleText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#fff",
  },
});
