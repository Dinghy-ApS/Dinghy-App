import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, Alert } from "react-native";
import { Feather } from "@expo/vector-icons";
import { supabase } from "../../../supabase";
import styles from "../../../styles/mechanics/providerProfileStyles";
import MenuRow from "../../shared/MenuRow";
import DeleteAccountSection from "../../shared/DeleteAccountSection";

import { getProviderProfile } from "../../../services/providersService";

export default function ProviderAccountSettingsScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [email, setEmail] = useState(null);
  const [prov, setProv] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const u = data?.user || null;
        if (!alive) return;

        setUid(u?.id ?? null);
        setEmail(u?.email ?? null);

        if (!u?.id) {
          setLoading(false);
          return;
        }

        const profile = await getProviderProfile(u.id).catch(() => ({}));
        if (!alive) return;
        setProv(profile || {});
      } catch (e) {
        if (!alive) return;
        setError(e?.message || String(e));
      } finally {
        if (!alive) return;
        setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator />
        <Text style={styles.loaderText}>Henter kontoinstillinger…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  const name = prov?.display_name || prov?.company_name || prov?.full_name || "Konto";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Kontoinstillinger</Text>
        <Text style={styles.cardMeta}>
          {name}
          {email ? ` · ${email}` : ""}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Indstillinger</Text>

      <MenuRow
        icon="user"
        title="Profiloplysninger"
        subtitle="Navn og profilbillede"
        onPress={() => Alert.alert("Kommer snart", "Her kan vi senere tilføje redigering af navn og profilbillede.")}
      />

      <MenuRow
        icon="arrow-down-circle"
        title="Udbetalinger"
        subtitle="Bankkonto og historik"
        onPress={() => navigation.navigate("ProviderPayouts")}
      />

      <MenuRow
        icon="shield"
        title="Identitet"
        subtitle="MitID-verificering"
        onPress={() => navigation.navigate("ProviderIdentity")}
      />

      <MenuRow
        icon="help-circle"
        title="Hjælp & juridisk"
        subtitle="Support, privatliv og vilkår"
        onPress={() => navigation.navigate("ProviderHelpLegal")}
      />

      <Text style={styles.sectionTitle}>Faresone</Text>
      <DeleteAccountSection style={styles.deleteSectionSpacing} />
    </ScrollView>
  );
}
