// components/shared/DeleteAccountSection.js
import React, { useCallback, useState } from "react";
import { View, Text, Pressable, Alert, ActivityIndicator } from "react-native";

import styles from "../../../styles/shared/profile/deleteAccountSectionStyles";
import { deleteAccountPermanently } from "../../../services/authService";

export default function DeleteAccountSection({ onDeleted, style }) {
  const [loading, setLoading] = useState(false);

  const onDeletePressed = useCallback(async () => {
    if (loading) return;

    setLoading(true);
    try {
      await deleteAccountPermanently();

      Alert.alert("Konto slettet", "Din konto og data er nu slettet permanent.");
      onDeleted?.();
    } catch (e) {
      const msg = String(e?.message || e || "Kunne ikke slette konto.");

      // Typisk hvis session er udløbet / ikke autoriseret
      if (
        msg.toLowerCase().includes("jwt") ||
        msg.includes("401") ||
        msg.toLowerCase().includes("not authorized")
      ) {
        Alert.alert(
          "Log ind igen",
          "Af sikkerhedshensyn skal du logge ind igen for at slette kontoen. Log ud, log ind, og prøv igen."
        );
        return;
      }

      Alert.alert("Fejl", msg);
    } finally {
      setLoading(false);
    }
  }, [loading, onDeleted]);

  const confirmAndDelete = useCallback(() => {
    if (loading) return;

    Alert.alert(
      "Slet konto",
      "Dette kan ikke fortrydes. Alle dine data (profil, opgaver, bud og billeder) slettes permanent.",
      [
        { text: "Annuller", style: "cancel" },
        { text: "Slet permanent", style: "destructive", onPress: onDeletePressed },
      ]
    );
  }, [loading, onDeletePressed]);

  return (
    <View style={[styles.container, style]} accessibilityLabel="Faresone – slet konto">
      <Text style={styles.title}>Faresone</Text>
      <Text style={styles.desc}>
        Sletning er permanent og kan ikke fortrydes. Alle dine data fjernes.
      </Text>

      <Pressable
        onPress={confirmAndDelete}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Slet konto permanent"
        testID="delete-account-button"
        style={[styles.deleteBtn, loading && styles.deleteBtnLoading]}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.deleteBtnText}>Slet konto permanent</Text>
        )}
      </Pressable>
    </View>
  );
}
