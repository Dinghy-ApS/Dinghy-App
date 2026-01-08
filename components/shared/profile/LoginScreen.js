// components/shared/profile/LoginScreen.js
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { signIn } from "../../../services/authService";
import styles from "../../../styles/shared/profile/loginStyles";

// Sentry er valgfrit – undgår bundler-crash hvis filen ikke findes
let SentryMod = null;
try {
  SentryMod = require("../../../sentry");
} catch (_) {
  SentryMod = null;
}

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleEmailLogin = async () => {
    const cleanEmail = (email || "").trim();

    if (!cleanEmail || !password) {
      Alert.alert("Manglende info", "Indtast både e-mail og adgangskode.");
      return;
    }

    try {
      setIsSubmitting(true);

      const { session } = await signIn(cleanEmail, password);

      // Hvis email confirmation er slået til, kan session være null indtil brugeren har verified
      if (!session) {
        // Persist pending verification, så verify-flow ikke "blinker" væk
        await AsyncStorage.setItem("pending_verify_email", cleanEmail);

        try {
          navigation.replace("VerifyEmail", { email: cleanEmail, pending: true });
        } catch (_) {
          Alert.alert(
            "Bekræft e-mail",
            "Konto fundet. Tjek din e-mail og bekræft din konto før du kan logge ind."
          );
        }
        return;
      }

      // Hvis login lykkes rigtigt, så ryd evt. pending verification
      await AsyncStorage.removeItem("pending_verify_email");

      // Navigation håndteres typisk af App.js via auth state listener
      Alert.alert("Success", "Du er logget ind!");
    } catch (error) {
      try {
        const native = SentryMod?.Sentry?.Native || SentryMod?.Native;
        native?.captureException?.(error);
      } catch (_) {}

      const msg =
        error?.message ||
        "Kunne ikke logge ind. Tjek e-mail/adgangskode og prøv igen.";

      Alert.alert("Login fejl", msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Image source={require("../../../assets/logo.png")} style={styles.logoImage} />

      <TextInput
        style={styles.input}
        placeholder="E-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!isSubmitting}
      />

      <TextInput
        style={styles.input}
        placeholder="Adgangskode"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        editable={!isSubmitting}
      />

      <TouchableOpacity
        style={[styles.loginButton, isSubmitting && styles.loginButtonDisabled]}
        onPress={handleEmailLogin}
        disabled={isSubmitting}
      >
        {isSubmitting ? <ActivityIndicator /> : <Text style={styles.loginText}>Log ind</Text>}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => navigation.navigate("PasswordReset")}
        disabled={isSubmitting}
      >
        <Text style={styles.forgotPassword}>Glemt adgangskode?</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate("SignUp")} disabled={isSubmitting}>
        <Text style={styles.signUpText}>
          Ingen konto? <Text style={{ fontWeight: "bold" }}>Tilmeld</Text>
        </Text>
      </TouchableOpacity>
    </View>
  );
}