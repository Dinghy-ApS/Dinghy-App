// components/shared/profile/PasswordResetScreen.js
import React, { useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  Keyboard,
  Pressable,
  Platform,
  StyleSheet,
} from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { Ionicons } from "@expo/vector-icons";
import { sendPasswordReset } from "../../../services/auth/api";

const C = {
  bg: "#fff",
  primary: "#2FA3E8",
  primaryDark: "#1A8BD4",
  text: "#0D1B2E",
  muted: "#5C6E82",
  border: "#D1D5DB",
  inputBg: "#fff",
};

export default function PasswordResetScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const emailRef = useRef(null);

  const handleReset = async () => {
    const trimmed = String(email || "").trim();

    if (!trimmed) {
      DinghyAlert.show("Manglende e-mail", "Skriv din e-mail først.", { type: "danger" });
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
      DinghyAlert.show("Ugyldig e-mail", "Skriv en gyldig e-mail-adresse.", { type: "warning" });
      return;
    }

    try {
      setLoading(true);
      await sendPasswordReset(trimmed);
      DinghyAlert.show(
        "E-mail sendt",
        "Hvis e-mailen findes, har vi sendt et nulstillingslink. Tjek din indbakke og evt. spam.",
        { type: "success", onPress: () => navigation.goBack() }
      );
    } catch (err) {
      DinghyAlert.show("Fejl", err?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={ss.safe}>
      {/* Tilbage-knap */}
      <TouchableOpacity
        style={ss.backBtn}
        onPress={() => navigation.goBack()}
        activeOpacity={0.8}
        hitSlop={{ top: 10, left: 10, right: 10, bottom: 10 }}
      >
        <Ionicons name="chevron-back" size={22} color={C.text} />
      </TouchableOpacity>

      <KeyboardAvoidingView
        style={ss.safe}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <Pressable style={ss.safe} onPress={Keyboard.dismiss}>
          <ScrollView
            contentContainerStyle={ss.container}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Ikon */}
            <View style={ss.iconWrap}>
              <View style={ss.iconInner}>
                <Ionicons name="lock-closed-outline" size={30} color={C.primary} />
              </View>
            </View>

            <Text style={ss.title}>Glemt adgangskode?</Text>
            <Text style={ss.subtitle}>
              Skriv din e-mail, så sender vi dig et link til at nulstille din adgangskode.
            </Text>

            <TextInput
              ref={emailRef}
              style={ss.input}
              placeholder="Din e-mail"
              placeholderTextColor="#9CA3AF"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              editable={!loading}
              returnKeyType="send"
              onSubmitEditing={handleReset}
            />

            <TouchableOpacity
              style={[ss.button, loading && ss.buttonDisabled]}
              onPress={handleReset}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={ss.buttonText}>Send nulstillingslink</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.goBack()}
              disabled={loading}
              activeOpacity={0.85}
              style={{ marginTop: 18 }}
            >
              <Text style={ss.link}>Tilbage til login</Text>
            </TouchableOpacity>
          </ScrollView>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const ss = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.bg,
  },

  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2EAF4",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 16,
    marginTop: 8,
    marginBottom: 4,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 1 },
    }),
  },

  container: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 32,
  },

  iconWrap: {
    alignSelf: "center",
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: "#EEF6FF",
    borderWidth: 1.5,
    borderColor: "#C7E0FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    ...Platform.select({
      ios: { shadowColor: C.primary, shadowOpacity: 0.15, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } },
      android: { elevation: 3 },
    }),
  },

  iconInner: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },

  title: {
    fontSize: 28,
    fontWeight: "900",
    color: C.text,
    textAlign: "center",
    marginBottom: 10,
    letterSpacing: -0.3,
  },

  subtitle: {
    fontSize: 15,
    color: C.muted,
    fontWeight: "600",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
    paddingHorizontal: 8,
  },

  input: {
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 12,
    marginBottom: 14,
    borderRadius: 12,
    fontSize: 16,
    fontWeight: "600",
    backgroundColor: C.inputBg,
    color: C.text,
  },

  button: {
    backgroundColor: C.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    ...Platform.select({
      ios: { shadowColor: C.primaryDark, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
      android: { elevation: 3 },
    }),
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  buttonText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 16,
  },

  link: {
    color: C.primary,
    textAlign: "center",
    fontWeight: "700",
    fontSize: 14,
  },
});
