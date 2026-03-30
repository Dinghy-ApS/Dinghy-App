// components/shared/profile/EmailConfirmScreen.js
// Mellemtrin efter sendOtp() er kaldt i AuthLandingScreen.
// Vises altid — uanset om Supabase sender magic link eller OTP-kode.
// Bruger kan enten taste koden (AuthOTP) eller klikke linket i mailen.
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { sendOtp } from "../../../services/authService";
import AppAlert from "../AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";

const BRAND      = "#0A84FF";
const BG         = "#F0F6FF";
const TEXT       = "#0D1B2E";
const TEXT_MUTED = "#5C6E82";

export default function EmailConfirmScreen({ navigation, route }) {
  const { identifier = "" } = route?.params ?? {};
  const insets = useSafeAreaInsets();
  const { alertProps, showAlert } = useAppAlert();

  const [resending, setResending] = useState(false);

  const atIdx = identifier.indexOf("@");
  const maskedEmail = atIdx > 0
    ? identifier.slice(0, atIdx) + "****" + identifier.slice(atIdx)
    : identifier;

  // Gå til OTP-skærmen — koden er allerede sendt fra AuthLandingScreen
  const handleHaveCode = useCallback(() => {
    navigation.replace("AuthOTP", { identifier });
  }, [identifier, navigation]);

  // Gensend mail (ny OTP eller nyt magic link — afhænger af Supabase-indstillinger)
  const handleResend = useCallback(async () => {
    setResending(true);
    try {
      await sendOtp(identifier);
      showAlert("Sendt", "Vi har sendt en ny mail til dig.", { type: "success" });
    } catch (e) {
      showAlert("Fejl", e?.message || "Kunne ikke sende mailen igen.", { type: "danger" });
    } finally {
      setResending(false);
    }
  }, [identifier, showAlert]);

  return (
    <>
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={[s.scrollContent, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 80 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity style={[s.backBtn, { top: insets.top + 12 }]} onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={24} color={TEXT} />
          </TouchableOpacity>

          <View style={s.inner}>
            <View style={s.iconCircle}>
              <Ionicons name="mail-open-outline" size={28} color={BRAND} />
            </View>

            <Text style={s.title}>Tjek din indbakke</Text>
            <Text style={s.subtitle}>
              {"Vi har sendt en mail til\n"}
              <Text style={s.emailHighlight}>{maskedEmail}</Text>
              {"\n\nMailen indeholder enten et link du kan klikke på, eller en kode du taster herunder."}
            </Text>

            {/* Primær knap: Jeg har en kode */}
            <TouchableOpacity
              style={s.primaryBtn}
              onPress={handleHaveCode}
              activeOpacity={0.85}
            >
              <Ionicons name="keypad-outline" size={18} color="#fff" />
              <Text style={s.primaryBtnText}>Jeg har en kode</Text>
            </TouchableOpacity>

            {/* Gensend */}
            <TouchableOpacity
              style={s.resendBtn}
              onPress={handleResend}
              disabled={resending}
              activeOpacity={0.7}
            >
              {resending ? (
                <ActivityIndicator size="small" color={BRAND} />
              ) : (
                <Text style={s.resendBtnText}>Send mailen igen</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppAlert {...alertProps} />
    </>
  );
}

const s = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: BG },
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
  emailHighlight: {
    color: TEXT,
    fontWeight: "700",
  },

  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    width: "100%",
    height: 54,
    borderRadius: 16,
    backgroundColor: BRAND,
    marginBottom: 16,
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
  },

  resendBtn: {
    padding: 8,
  },
  resendBtnText: {
    fontSize: 14,
    color: BRAND,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
});
