// components/shared/DeleteAccountSection.js
import React, { useCallback, useState } from "react";
import { View, Text, Pressable, Alert, ActivityIndicator } from "react-native";

import { supabase } from "../../supabase";
import styles from "../../styles/shared/deleteAccountSectionStyles";

/**
 * ✅ Supabase version
 * For at slette både data + auth-bruger sikkert, bør det ske server-side.
 *
 * Denne komponent kalder en Supabase Edge Function (default navn: "delete-account")
 * som:
 *  1) Sletter brugerens data (tables/storage/etc)
 *  2) Sletter auth-brugeren (kræver service role på serveren)
 *
 * Tilpas FUNCTION_NAME hvis din function hedder noget andet.
 */
const FUNCTION_NAME = "delete-account";

export default function DeleteAccountSection({ onDeleted, style }) {
  const [loading, setLoading] = useState(false);

  const handleDelete = useCallback(async () => {
    if (loading) return;

    setLoading(true);
    try {
      // 0) Ensure logged in
      const { data: uData, error: uErr } = await supabase.auth.getUser();
      if (uErr) throw uErr;
      if (!uData?.user?.id) throw new Error("Du er ikke logget ind.");

      // 1) Server: slet data + auth user (Edge Function)
      const { data, error } = await supabase.functions.invoke(FUNCTION_NAME, {
        body: { hardDelete: true },
      });

      if (error) throw error;
      if (data?.ok === false) throw new Error(data?.message || "Sletning fejlede.");

      // 2) Lokal: log ud (best-effort)
      await supabase.auth.signOut().catch(() => {});

      Alert.alert("Konto slettet", "Din konto og alle data er slettet.");
      onDeleted?.();
    } catch (e) {
      console.log("[DeleteAccount] error:", e);

      const msg = String(e?.message || e);

      // Typisk hvis session er udløbet / ikke autoriseret
      if (msg.toLowerCase().includes("jwt") || msg.includes("401") || msg.toLowerCase().includes("not authorized")) {
        Alert.alert(
          "Log ind igen",
          "Af sikkerhedshensyn skal du logge ind igen for at slette kontoen. Log ud, log ind, og prøv igen."
        );
        await supabase.auth.signOut().catch(() => {});
        return;
      }

      Alert.alert("Fejl", msg || "Noget gik galt. Prøv igen.");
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
        { text: "Slet permanent", style: "destructive", onPress: handleDelete },
      ]
    );
  }, [loading, handleDelete]);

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
