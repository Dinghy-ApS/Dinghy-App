// components/shared/profile/PasswordResetScreen.js
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Platform,
} from "react-native";

import { supabase } from "../../../supabase";
import styles from "../../../styles/shared/profile/passwordResetStyles";

export default function PasswordResetScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleReset = async () => {
    const trimmed = String(email || "").trim();

    if (!trimmed) {
      Alert.alert("Manglende email", "Skriv din email først.");
      return;
    }

    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
      Alert.alert("Ugyldig email", "Skriv en gyldig email-adresse.");
      return;
    }

    try {
      setLoading(true);

      // VIGTIGT: match 1:1 med Supabase Redirect URL whitelist
      const redirectTo =
        Platform.OS === "web"
          ? `${window.location.origin}/auth/reset`
          : "harborhub://auth/reset";

      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, { redirectTo });
      if (error) throw error;

      Alert.alert("Email sendt", "Tjek din indbakke for reset-link.");
      navigation.goBack();
    } catch (err) {
      console.error("Password reset error:", err);
      Alert.alert("Fejl", err?.message || "Noget gik galt. Prøv igen.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>Nulstil adgangskode</Text>
        <Text style={styles.subtitle}>
          Indtast din email, og vi sender et link til nulstilling af din adgangskode.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Din email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          editable={!loading}
        />

        <TouchableOpacity
          style={[styles.button, loading && { opacity: 0.7 }]}
          onPress={handleReset}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Send reset-link</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.goBack()} disabled={loading} activeOpacity={0.85}>
          <Text style={styles.link}>Tilbage til login</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
