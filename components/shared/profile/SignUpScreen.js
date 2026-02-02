// components/shared/profile/SignUpScreen.js
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { signUpUser } from "../../../services/authService";
import styles from "../../../styles/shared/profile/signUpStyles";

export default function SignUpScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("owner"); // 'owner' | 'provider'
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  const validate = () => {
    const cleanName = (name || "").trim();
    const cleanEmail = (email || "").trim();

    if (!cleanName) return "Skriv dit navn.";
    if (!cleanEmail) return "Skriv din e-mail.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) return "Ugyldig e-mail.";
    if ((password || "").length < 6) return "Adgangskoden skal være mindst 6 tegn.";
    return null;
  };

  const handleSignUp = async () => {
    const err = validate();
    if (err) {
      Alert.alert("Tjek dine oplysninger", err);
      return;
    }

    const cleanEmail = (email || "").trim();
    const cleanName = (name || "").trim();
    const cleanPhone = (phone || "").trim();

    try {
      setLoading(true);

      await signUpUser(cleanEmail, password, cleanName, role, cleanPhone);

      // sørg for at der ikke ligger verify-state fra tidligere
      await AsyncStorage.removeItem("pending_verify_email");

      // Gå direkte til login (LoginScreen findes i din auth-stack når user === null)
      navigation.replace("LoginScreen", { email: cleanEmail });
    } catch (error) {
      console.error("SignUp Error:", error);
      Alert.alert("Fejl", error?.message || "Der opstod en fejl. Prøv igen.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Opret konto</Text>

      <TextInput
        style={styles.input}
        placeholder="Fulde navn"
        value={name}
        onChangeText={setName}
        editable={!loading}
      />

      <TextInput
        style={styles.input}
        placeholder="E-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="emailAddress"
        editable={!loading}
      />

      <TextInput
        style={styles.input}
        placeholder="Adgangskode"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        textContentType="newPassword"
        editable={!loading}
      />

      <TextInput
        style={styles.input}
        placeholder="Telefonnummer"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        editable={!loading}
      />

      <Text style={styles.label}>Vælg din rolle:</Text>
      <View style={styles.roleContainer}>
        <TouchableOpacity
          style={[styles.roleButton, role === "owner" && styles.roleButtonActive]}
          onPress={() => setRole("owner")}
          disabled={loading}
        >
          <Text style={[styles.roleText, role === "owner" && styles.roleTextActive]}>
            Bådejer
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.roleButton, role === "provider" && styles.roleButtonActive]}
          onPress={() => setRole("provider")}
          disabled={loading}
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
      >
        {loading ? <ActivityIndicator /> : <Text style={styles.buttonText}>Opret konto</Text>}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate("LoginScreen")} disabled={loading}>
        <Text style={styles.link}>Har du allerede en konto? Log ind</Text>
      </TouchableOpacity>
    </View>
  );
}
