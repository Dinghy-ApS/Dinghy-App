// components/mechanics/requests/requestsfeed/ProviderFiltersHomeScreen.js
import React, { useCallback } from "react";
import { View, Text, TouchableOpacity, ScrollView } from "react-native";
import DinghyAlert from "../../../../services/DinghyAlert";
import Ionicons from "@expo/vector-icons/Ionicons";
import { supabase } from "../../../../supabase";
import styles, { COLORS } from "../../../../styles/mechanics/requests/requestsfeed/providerFiltersHomeStyles";

export default function ProviderFiltersHomeScreen({ navigation }) {
  const go = useCallback(
    async (screenName) => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (!data?.session?.user?.id) {
          DinghyAlert.show("Ikke logget ind", "Log ind igen.", { type: "danger" });
          navigation.reset({ index: 0, routes: [{ name: "LoginScreen" }] });
          return;
        }

        navigation.navigate(screenName);
      } catch (e) {
        console.warn("ProviderFiltersHome: session check failed:", e?.message || e);
        DinghyAlert.show("Fejl", "Kunne ikke tjekke login. Prøv igen.", { type: "danger" });
      }
    },
    [navigation]
  );

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Filtre</Text>
        <Text style={styles.subtitle}>Justér hvad du vil se i feed'et.</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <TouchableOpacity
          onPress={() => go("ProviderLocationRadius")}
          style={styles.card}
          activeOpacity={0.9}
        >
          <View style={styles.cardLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="location-outline" size={18} color={COLORS.primary} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Sted & radius</Text>
              <Text style={styles.cardSub}>
                Vælg baseplacering og hvor langt du vil køre.
              </Text>
            </View>
          </View>

          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => go("ProviderJobTypes")}
          style={styles.card}
          activeOpacity={0.9}
        >
          <View style={styles.cardLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="construct-outline" size={18} color={COLORS.primary} />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Typer af opgaver</Text>
              <Text style={styles.cardSub}>
                Vælg hvilke ydelser du vil se jobs for.
              </Text>
            </View>
          </View>

          <Ionicons name="chevron-forward" size={18} color="#9CA3AF" />
        </TouchableOpacity>

        <View style={{ height: 110 }} />
      </ScrollView>
    </View>
  );
}