// components/shared/profile/PasswordResetScreen.js
import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator } from "react-native";
import styles from "../../../styles/shared/profile/passwordResetStyles";
import { sendPasswordReset } from "../../../services/auth/api";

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

      await sendPasswordReset(trimmed);

      Alert.alert(
        "Email sendt",
        "Hvis emailen findes, har vi sendt et reset-link. Tjek din indbakke/spam."
      );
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
          style={[styles.button, loading && styles.buttonDisabled]}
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
