// components/mechanics/profile/ProviderIdentityScreen.js
import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity } from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { Feather } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import Constants from "expo-constants";
import { useCriiptoVerify } from "@criipto/verify-expo";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import ToastBanner from "../../shared/profile/ToastBanner";

import { supabase } from "../../../supabase";
import { getProviderProfile, saveProviderProfile } from "../../../services/providersService";
import ScreenLoader from "../../shared/ScreenLoader";

export default function ProviderIdentityScreen() {
  const [uid, setUid] = useState(null);
  const [prov, setProv] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [toast, setToast] = useState({ visible: false, type: "success", message: "" });
  const showToast = (type, message) => setToast({ visible: true, type, message });
  const hideToast = () => setToast((t) => ({ ...t, visible: false }));

  const { login: mitIdLogin, claims, error: mitIdError } = useCriiptoVerify();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        if (!alive) return;
        const id = data?.user?.id ?? null;
        setUid(id);

        if (!id) {
          setLoading(false);
          return;
        }

        const profile = await getProviderProfile(id).catch(() => ({}));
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

  const mitidVerified = !!(prov?.mitid_verified || prov?.mitidVerified);

  const MitIDBadge = () =>
    mitidVerified ? (
      <View style={styles.badgeGood}>
        <Feather name="shield" size={14} color={COLORS.badgeGoodText} />
        <Text style={styles.badgeGoodText}>MitID verificeret</Text>
      </View>
    ) : (
      <View style={styles.badgeBad}>
        <Feather name="shield-off" size={14} color={COLORS.badgeBadText} />
        <Text style={styles.badgeBadText}>Ikke verificeret</Text>
      </View>
    );

  const handleMitIDVerify = useCallback(async () => {
    if (!uid) {
      DinghyAlert.show("MitID", "Du skal være logget ind for at verificere.", { type: "info" });
      return;
    }
    try {
      const redirectUri =
        Constants.appOwnership === "expo" ? Linking.createURL("auth/callback") : "harborhub://auth/callback";
      const acr = "urn:grn:authn:dk:mitid:substantial";

      const result = await mitIdLogin(acr, redirectUri);
      const c = claims || result?.claims || result || {};

      await saveProviderProfile(uid, {
        mitid_verified: !!c?.sub,
        mitid_sub: c?.sub || null,
        mitid_amr: Array.isArray(c?.amr) ? c.amr : [],
        mitid_updated_at: new Date().toISOString(),
      });

      showToast("success", "Din identitet er verificeret med MitID.");
      const latest = await getProviderProfile(uid).catch(() => ({}));
      setProv(latest || {});
    } catch (e) {
      const msg = String(e?.message || e);
      if (msg.toLowerCase().includes("cancel")) {
        showToast("error", "MitID-flowet blev afbrudt. Prøv igen.");
        return;
      }
      DinghyAlert.show(
        "MitID fejl",
        `${msg}\n\nTjek at denne URL er i Criipto "Callback URLs":\n${
          Constants.appOwnership === "expo" ? Linking.createURL("auth/callback") : "harborhub://auth/callback"
        }`,
        { type: "danger" }
      );
    }
  }, [uid, mitIdLogin, claims]);

  if (loading) {
    return <ScreenLoader message="Henter identitet…" />;
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, styles.contentRaised]}>
      <ToastBanner visible={toast.visible} type={toast.type} message={toast.message} onHide={hideToast} />

      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Identitet</Text>
        <Text style={styles.pageSubtitle}>
          Bekræft din identitet med MitID og vis bådejerne, at du er troværdig.
        </Text>
      </View>

      <View style={styles.identityCard}>
        <View style={styles.identityRow}>
          <Feather name="shield" size={20} color={COLORS.accent} />
          <Text style={styles.identityTitle}>MitID status</Text>
          <View style={styles.flex1} />
          <MitIDBadge />
        </View>

        <Text style={styles.identityDesc}>Når du er verificeret, styrker det tilliden i din profil.</Text>

        <TouchableOpacity
          style={[styles.identityBtn, mitidVerified && styles.disabled]}
          disabled={mitidVerified}
          onPress={handleMitIDVerify}
        >
          <Text style={styles.identityBtnText}>{mitidVerified ? "Allerede verificeret" : "Verificér med MitID"}</Text>
        </TouchableOpacity>

        {prov?.mitid_updated_at ? (
          <Text style={styles.identityHelp}>
            Sidst opdateret: {new Date(prov.mitid_updated_at).toLocaleString("da-DK")}
          </Text>
        ) : null}

        {mitIdError ? <Text style={styles.identityError}>MitID fejl: {String(mitIdError)}</Text> : null}
      </View>
    </ScrollView>
  );
}
