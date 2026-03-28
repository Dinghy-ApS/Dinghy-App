// components/shared/profile/AuthOTPScreen.js
// 6-cifret OTP-verificering for email.
// Auto-fokus, paste, resend, smart bruger-genkendelse, konto-sammenkædning.
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Clipboard,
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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { OTP_LENGTH, OTP_RESEND_COOLDOWN_SEC } from "../../../constants/authProviders";
import { sendOtp, verifyOtp, isNewUser } from "../../../services/authService";
import AppAlert from "../AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";

// ─── Konstanter ───────────────────────────────────────────────────────────────
const BRAND      = "#0A84FF";
const BG         = "#F0F6FF";
const TEXT       = "#0D1B2E";
const TEXT_MUTED = "#5C6E82";
const SUCCESS    = "#16A34A";
const DANGER     = "#DC2626";

// ─── Komponent ────────────────────────────────────────────────────────────────
export default function AuthOTPScreen({ navigation, route }) {
  const { identifier = "" } = route?.params ?? {};
  const insets  = useSafeAreaInsets();

  // 6 individuelle kodefelter
  const [digits, setDigits]           = useState(Array(OTP_LENGTH).fill(""));
  const [verified, setVerified]       = useState(false); // grøn bekræftelse
  const [verifying, setVerifying]     = useState(false);
  const [resendCooldown, setResend]   = useState(OTP_RESEND_COOLDOWN_SEC);
  const [resendLoading, setResendLoad] = useState(false);
  const { alertProps, showAlert }     = useAppAlert();

  const inputRefs = useRef(Array(OTP_LENGTH).fill(null));
  const cooldownRef = useRef(null);

  const atIdx = identifier.indexOf("@");
  const maskedIdentifier = atIdx > 0
    ? identifier.slice(0, atIdx) + "****" + identifier.slice(atIdx)
    : identifier;

  // ── Countdown ──────────────────────────────────────────────────────────────
  useEffect(() => {
    cooldownRef.current = setInterval(() => {
      setResend((s) => {
        if (s <= 1) { clearInterval(cooldownRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(cooldownRef.current);
  }, []);

  const restartCooldown = useCallback(() => {
    clearInterval(cooldownRef.current);
    setResend(OTP_RESEND_COOLDOWN_SEC);
    cooldownRef.current = setInterval(() => {
      setResend((s) => {
        if (s <= 1) { clearInterval(cooldownRef.current); return 0; }
        return s - 1;
      });
    }, 1000);
  }, []);

  // ── Auto-submit når alle 6 cifre er udfyldt ───────────────────────────────
  const submitCode = useCallback(async (code) => {
    if (code.length !== OTP_LENGTH || verifying) return;

    Keyboard.dismiss();
    setVerifying(true);
    try {
      const data = await verifyOtp(identifier, code);

      const user = data?.user;
      const newUser = isNewUser(user);

      setVerified(true);

      // Lille forsinkelse så brugeren ser grønt
      setTimeout(() => {
        if (newUser) {
          navigation.replace("CompleteProfile", {
            fromMethod: "email",
            identifier,
            prefillName:  user?.user_metadata?.full_name || user?.user_metadata?.name || null,
            prefillEmail: identifier,
          });
        }
        // Eksisterende bruger → App.js håndterer ruten via onAuthStateChange
      }, 600);
    } catch (e) {
      setVerified(false);
      const msg = String(e?.message || "");

      if (
        msg.toLowerCase().includes("already registered") ||
        msg.toLowerCase().includes("already exists") ||
        msg.toLowerCase().includes("conflict")
      ) {
        showAlert(
          "Denne konto eksisterer allerede",
          "Denne e-mail er allerede tilknyttet en konto. Log ind med den metode du brugte første gang, eller brug 'Fortsæt' med din e-mail.",
          { type: "info" }
        );
      } else if (msg.toLowerCase().includes("invalid") || msg.toLowerCase().includes("expired")) {
        showAlert("Forkert kode", "Koden er forkert eller udløbet. Prøv igen eller send en ny kode.", { type: "danger" });
      } else {
        showAlert("Fejl", msg || "Kunne ikke verificere koden. Prøv igen.", { type: "danger" });
      }

      setDigits(Array(OTP_LENGTH).fill(""));
      setTimeout(() => inputRefs.current[0]?.focus(), 100);
    } finally {
      setVerifying(false);
    }
  }, [identifier, verifying, navigation, showAlert]);

  // ── Digit-input handler ───────────────────────────────────────────────────
  const handleDigitChange = useCallback((text, index) => {
    // Paste: brugeren indsætter alle 6 cifre på én gang
    const clean = text.replace(/\D/g, "");
    if (clean.length >= OTP_LENGTH) {
      const pasted = clean.slice(0, OTP_LENGTH).split("");
      setDigits(pasted);
      inputRefs.current[OTP_LENGTH - 1]?.focus();
      submitCode(pasted.join(""));
      return;
    }

    if (!clean && !text) {
      // Slet — tilbage til forrige felt
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      if (index > 0) inputRefs.current[index - 1]?.focus();
      return;
    }

    const digit = clean.slice(-1);
    const next = [...digits];
    next[index] = digit;
    setDigits(next);

    if (digit && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    const code = next.join("");
    if (code.length === OTP_LENGTH && !next.includes("")) {
      submitCode(code);
    }
  }, [digits, submitCode]);

  const handleKeyPress = useCallback(({ nativeEvent: { key } }, index) => {
    if (key === "Backspace" && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = "";
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  }, [digits]);

  // ── Paste fra clipboard ───────────────────────────────────────────────────
  const handlePasteFromClipboard = useCallback(async () => {
    try {
      const text = await Clipboard.getString();
      const clean = (text || "").replace(/\D/g, "").slice(0, OTP_LENGTH);
      if (clean.length === OTP_LENGTH) {
        setDigits(clean.split(""));
        inputRefs.current[OTP_LENGTH - 1]?.focus();
        submitCode(clean);
      }
    } catch (_) {}
  }, [submitCode]);

  // ── Resend ────────────────────────────────────────────────────────────────
  const handleResend = useCallback(async () => {
    if (resendCooldown > 0 || resendLoading) return;
    setResendLoad(true);
    try {
      await sendOtp(identifier);
      restartCooldown();
      setDigits(Array(OTP_LENGTH).fill(""));
      inputRefs.current[0]?.focus();
    } catch (e) {
      showAlert("Fejl", e?.message || "Kunne ikke sende koden igen.", { type: "danger" });
    } finally {
      setResendLoad(false);
    }
  }, [identifier, resendCooldown, resendLoading, restartCooldown, showAlert]);

  const anyLoading = verifying || resendLoading;

  return (
    <>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <KeyboardAvoidingView
          style={s.screen}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={0}
        >
          <ScrollView
            contentContainerStyle={[s.scrollContent, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 80 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            automaticallyAdjustKeyboardInsets
          >
            {/* Tilbage-knap */}
            <TouchableOpacity style={[s.backBtn, { top: insets.top + 12 }]} onPress={() => navigation.goBack()}>
              <Ionicons name="chevron-back" size={24} color={TEXT} />
            </TouchableOpacity>

            <View style={s.inner}>
              {/* Ikon */}
              <View style={s.iconCircle}>
                <Ionicons name="mail-outline" size={28} color={BRAND} />
              </View>

              <Text style={s.title}>Indtast kode</Text>
              <Text style={s.subtitle}>{`Vi har sendt en 6-cifret kode til\n${maskedIdentifier}`}</Text>

              {/* 6 boks-input */}
              <View style={s.boxRow}>
                {Array(OTP_LENGTH).fill(null).map((_, i) => {
                  const isFilled = !!digits[i];
                  const isActive = !verified;
                  return (
                    <TextInput
                      key={i}
                      ref={(el) => { inputRefs.current[i] = el; }}
                      style={[
                        s.box,
                        isFilled && isActive && s.boxFilled,
                        verified && s.boxVerified,
                      ]}
                      value={digits[i]}
                      onChangeText={(t) => handleDigitChange(t, i)}
                      onKeyPress={(e) => handleKeyPress(e, i)}
                      keyboardType="number-pad"
                      maxLength={OTP_LENGTH} // tillader paste af alle 6 cifre i ét felt
                      textAlign="center"
                      selectionColor={BRAND}
                      editable={!anyLoading && !verified}
                      autoFocus={i === 0}
                    />
                  );
                })}
              </View>

              {/* Verificering-loader / checkmark */}
              {verifying && (
                <ActivityIndicator color={BRAND} style={{ marginTop: 12 }} />
              )}
              {verified && (
                <View style={s.successRow}>
                  <Ionicons name="checkmark-circle" size={20} color={SUCCESS} />
                  <Text style={s.successText}>Kode bekræftet</Text>
                </View>
              )}

              {/* Paste-hjælp (iOS viser automatisk paste, men Android har brug for dette) */}
              {Platform.OS === "android" && (
                <TouchableOpacity onPress={handlePasteFromClipboard} style={s.pasteBtn} activeOpacity={0.7}>
                  <Text style={s.pasteBtnText}>Indsæt kode fra udklipsholder</Text>
                </TouchableOpacity>
              )}

              {/* Resend */}
              <View style={s.resendRow}>
                {resendCooldown > 0 ? (
                  <Text style={s.resendWait}>
                    Send koden igen om <Text style={s.resendWaitNum}>{resendCooldown}s</Text>
                  </Text>
                ) : (
                  <TouchableOpacity onPress={handleResend} disabled={anyLoading} activeOpacity={0.7}>
                    {resendLoading ? (
                      <ActivityIndicator size="small" color={BRAND} />
                    ) : (
                      <Text style={s.resendLink}>Send koden igen</Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>

            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>

      <AppAlert {...alertProps} />
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  screen:      { flex: 1, backgroundColor: BG },
  scrollContent: { flexGrow: 1 },

  backBtn: {
    position: "absolute",
    left: 16,
    zIndex: 10,
    padding: 4,
  },

  inner: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 28,
    paddingTop: 80,
  },

  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    ...Platform.select({
      ios: {
        shadowColor: BRAND,
        shadowOpacity: 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      },
    }),
  },

  title: {
    fontSize: 26,
    fontWeight: "900",
    color: TEXT,
    marginBottom: 10,
    textAlign: "center",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    fontWeight: "500",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 36,
  },

  // ── 6-boks ──
  boxRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  box: {
    width: 46,
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#D0E4FF",
    backgroundColor: "#fff",
    fontSize: 22,
    fontWeight: "700",
    color: TEXT,
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.04,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  boxFilled: {
    borderColor: BRAND,
    backgroundColor: "#EFF6FF",
  },
  boxVerified: {
    borderColor: SUCCESS,
    backgroundColor: "#F0FDF4",
  },

  // ── Succes ──
  successRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  successText: {
    fontSize: 14,
    fontWeight: "700",
    color: SUCCESS,
  },

  // ── Paste ──
  pasteBtn: { marginTop: 12, padding: 6 },
  pasteBtnText: {
    fontSize: 13,
    color: BRAND,
    fontWeight: "600",
    textDecorationLine: "underline",
  },

  // ── Resend ──
  resendRow: {
    marginTop: 28,
    alignItems: "center",
  },
  resendWait: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: "500",
  },
  resendWaitNum: {
    color: TEXT,
    fontWeight: "700",
  },
  resendLink: {
    fontSize: 14,
    color: BRAND,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
});
