// /components/mechanics/ProviderFiltersHomeScreen.js
import React, { useCallback } from "react";
import { View, Text, TouchableOpacity, Alert } from "react-native";
import styles from "../../../../styles/mechanics/requests/requestsfeed/providerFiltersHomeStyles";
import { supabase } from "../../../../supabase";

export default function ProviderFiltersHomeScreen({ navigation }) {
  const go = useCallback(
    async (screenName) => {
      // Safety: hvis session er væk (fx efter logout), så send til login
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (!data?.session?.user?.id) {
          Alert.alert("Ikke logget ind", "Log ind igen.");
          navigation.reset({ index: 0, routes: [{ name: "LoginScreen" }] });
          return;
        }

        navigation.navigate(screenName);
      } catch (e) {
        console.warn("ProviderFiltersHome: session check failed:", e?.message || e);
        Alert.alert("Fejl", "Kunne ikke tjekke login. Prøv igen.");
      }
    },
    [navigation]
  );

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Filtre</Text>

      <TouchableOpacity
        onPress={() => go("ProviderLocationRadius")}
        style={styles.card}
        activeOpacity={0.85}
      >
        <Text style={styles.cardTitle}>Sted & radius</Text>
        <Text style={styles.cardSub}>Vælg baseplacering og hvor langt du vil køre.</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => go("ProviderJobTypes")}
        style={styles.card}
        activeOpacity={0.85}
      >
        <Text style={styles.cardTitle}>Typer af opgaver</Text>
        <Text style={styles.cardSub}>Vælg hvilke ydelser du vil se jobs for.</Text>
      </TouchableOpacity>
    </View>
  );
}
