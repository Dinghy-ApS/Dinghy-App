// components/shared/profile/SignUpScreen.js
import React, { useMemo, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Keyboard,
  Pressable,
  InputAccessoryView,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather, Ionicons } from "@expo/vector-icons";
import { StyleSheet } from "react-native";

import {
  signUpUser,
  isOwnerEmailVerificationRequired,
  isProviderEmailVerificationRequired,
} from "../../../services/authService";
import styles from "../../../styles/shared/profile/signUpStyles";
import PasswordInput, { isPasswordStrong } from "./PasswordInput";
import DinghyAlert from "../../../services/DinghyAlert";

// ✅ RIGTIG import (named export)
import { PhoneNumberInput } from "react-native-paper-phone-number-input";

const PENDING_VERIFY_EMAIL_KEY = "pending_verify_email";

export default function SignUpScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("owner");
  const [phone, setPhone] = useState("");
  const [countryCode, setCountryCode] = useState("DK");
  const [loading, setLoading] = useState(false);

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passRef = useRef(null);
  const phoneRef = useRef(null);
  const scrollRef = useRef(null);

  const accessoryId = useMemo(
    () => (Platform.OS === "ios" ? "signupPhoneDone" : undefined),
    []
  );
  const requireOwnerEmailVerification = useMemo(
    () => isOwnerEmailVerificationRequired(),
    []
  );
  const requireProviderEmailVerification = useMemo(
    () => isProviderEmailVerificationRequired(),
    []
  );

  // ✅ Hjælper: tjek om email indeholder unicode (æ/ø/å osv)
  const hasUnicode = (s) => /[^\x00-\x7F]/.test(String(s || ""));

  // ✅ Klassisk login-email regex (ASCII)
  const isValidAsciiEmail = (s) =>
    /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(String(s || "").trim());

  const validate = useCallback(() => {
    const cleanName = (name || "").trim();
    const cleanEmail = (email || "").trim();

    if (!cleanName) return "Skriv dit navn.";
    if (!cleanEmail) return "Skriv din e-mail.";

    // 👇 Her er det vigtige fix
    if (hasUnicode(cleanEmail)) {
      return "E-mail må ikke indeholde æ/ø/å. Brug fx ae/oe/aa i stedet.";
    }

    if (!isValidAsciiEmail(cleanEmail)) return "Ugyldig e-mail.";
    if ((password || "").length < 8) return "Adgangskoden skal være mindst 8 tegn.";
    if (!/[A-Z]/.test(password)) return "Adgangskoden skal indeholde mindst ét stort bogstav.";
    if (!/[0-9]/.test(password)) return "Adgangskoden skal indeholde mindst ét tal.";
    return null;
  }, [name, email, password]);

  const scrollToBottomSoon = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd?.({ animated: true });
    });
  }, []);

  const handleSignUp = useCallback(async () => {
    const err = validate();
    if (err) {
      DinghyAlert.show("Tjek dine oplysninger", err, { type: "warning" });
      return;
    }

    const cleanEmail = (email || "").trim();
    const cleanName = (name || "").trim();
    const cleanPhone = (phone || "").trim();

    try {
      setLoading(true);

      const signUpData = await signUpUser(cleanEmail, password, cleanName, role, cleanPhone);
      const signedUser = signUpData?.user || signUpData?.session?.user || null;
      const emailVerified = !!signedUser?.email_confirmed_at;
      const requiresEmailVerification =
        (role === "owner" && requireOwnerEmailVerification) ||
        (role === "provider" && requireProviderEmailVerification);

      if (requiresEmailVerification && !emailVerified) {
        await AsyncStorage.setItem(PENDING_VERIFY_EMAIL_KEY, cleanEmail);
        Keyboard.dismiss();
        navigation.replace("VerifyEmail", { email: cleanEmail, role });
        return;
      }

      await AsyncStorage.removeItem(PENDING_VERIFY_EMAIL_KEY);

      Keyboard.dismiss();
      navigation.replace("LoginScreen", { email: cleanEmail });
    } catch (error) {
      console.error("SignUp Error:", error);
      DinghyAlert.show("Fejl", error?.message || "Der opstod en fejl. Prøv igen.", { type: "danger" });
    } finally {
      setLoading(false);
    }
  }, [
    validate,
    email,
    password,
    name,
    role,
    phone,
    navigation,
    requireOwnerEmailVerification,
    requireProviderEmailVerification,
  ]);

  return (
    <SafeAreaView style={styles.safe}>
      <TouchableOpacity
        style={ss.backBtn}
        onPress={() => navigation.goBack()}
        activeOpacity={0.8}
        hitSlop={{ top: 10, left: 10, right: 10, bottom: 10 }}
      >
        <Ionicons name="chevron-back" size={22} color="#0D1B2E" />
      </TouchableOpacity>

      <KeyboardAvoidingView
        style={styles.safe}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <Pressable style={styles.safe} onPress={Keyboard.dismiss}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.container}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>Opret konto</Text>

            <TextInput
              ref={nameRef}
              style={styles.input}
              placeholder="Fulde navn"
              value={name}
              onChangeText={setName} // ✅ navn må gerne have æ/ø/å
              editable={!loading}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => emailRef.current?.focus?.()}
            />

            <TextInput
              ref={emailRef}
              style={styles.input}
              placeholder="E-mail"
              value={email}
              onChangeText={setEmail} // ❌ vi stopper æ/ø/å i validate()
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              editable={!loading}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => passRef.current?.focus?.()}
            />

            <PasswordInput
              ref={passRef}
              value={password}
              onChangeText={setPassword}
              placeholder="Adgangskode"
              textContentType="newPassword"
              editable={!loading}
              returnKeyType="next"
              blurOnSubmit={false}
              showStrength
              onSubmitEditing={() => {
                phoneRef.current?.focus?.();
                scrollToBottomSoon();
              }}
            />

            {/* ✅ Telefon: flag + landekode + max længde pr. land */}
            <View style={{ width: "100%" }}>
              <PhoneNumberInput
                ref={phoneRef}
                code={countryCode}
                setCode={setCountryCode}
                phoneNumber={phone}
                setPhoneNumber={setPhone}
                limitMaxLength
                mode="outlined"
                label="Telefonnummer"
                placeholder="Telefonnummer"
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                editable={!loading}
                returnKeyType="done"
                inputAccessoryViewID={accessoryId}
                onFocus={scrollToBottomSoon}
                onSubmitEditing={() => {
                  Keyboard.dismiss();
                  handleSignUp();
                }}
              />
            </View>

            {Platform.OS === "ios" && accessoryId ? (
              <InputAccessoryView nativeID={accessoryId}>
                <View style={styles.accessory}>
                  <TouchableOpacity
                    onPress={Keyboard.dismiss}
                    style={styles.accessoryBtn}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.accessoryBtnText}>Færdig</Text>
                  </TouchableOpacity>
                </View>
              </InputAccessoryView>
            ) : null}

            <Text style={styles.label}>Vælg din rolle:</Text>
            <View style={styles.roleContainer}>
              <TouchableOpacity
                style={[styles.roleButton, role === "owner" && styles.roleButtonActive]}
                onPress={() => setRole("owner")}
                disabled={loading}
                activeOpacity={0.9}
              >
                <Text style={[styles.roleText, role === "owner" && styles.roleTextActive]}>
                  Bådejer
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleButton, role === "provider" && styles.roleButtonActive]}
                onPress={() => setRole("provider")}
                disabled={loading}
                activeOpacity={0.9}
              >
                <Text style={[styles.roleText, role === "provider" && styles.roleTextActive]}>
                  Mekaniker
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.button, loading && { opacity: 0.6 }]}
              onPress={handleSignUp}
              disabled={loading}
              activeOpacity={0.9}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Feather name="user-plus" size={18} color="#fff" />
                  <Text style={styles.buttonText}>Opret konto</Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate("LoginScreen")}
              disabled={loading}
              activeOpacity={0.85}
            >
              <Text style={styles.link}>Har du allerede en konto? Log ind</Text>
            </TouchableOpacity>

            <View style={{ height: 24 }} />
          </ScrollView>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const ss = StyleSheet.create({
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
});
