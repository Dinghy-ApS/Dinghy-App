// components/shared/DeleteAccountSection.js
import React, { useCallback, useState } from "react";
import { View, Pressable, Alert, ActivityIndicator, Text } from "react-native";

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
        msg.toLowerCase().includes("not authorized") ||
        msg.toLowerCase().includes("unauthorized")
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
    <View style={[styles.container, style]} accessibilityLabel="Farezone – slet konto">
      <Pressable
        onPress={confirmAndDelete}
        disabled={loading}
        accessibilityRole="button"
        accessibilityLabel="Slet konto permanent"
        testID="delete-account-button"
        style={({ pressed }) => [
          styles.deleteBtn,
          pressed && !loading && styles.deleteBtnPressed,
          loading && styles.deleteBtnLoading,
        ]}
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
