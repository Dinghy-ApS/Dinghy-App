// components/mechanics/profile/ProviderPayoutsScreen.js
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, ActivityIndicator, TouchableOpacity, RefreshControl } from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { Feather } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../../../supabase";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";
import ToastBanner from "../../shared/profile/ToastBanner";

import { getProviderProfile, getProviderPayouts } from "../../../services/providersService";
import { connectCreateAccount, connectGetAccountLink, connectGetAccountStatus } from "../../../services/stripeConnectService";
import ScreenLoader from "../../shared/ScreenLoader";

const DKK = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? new Intl.NumberFormat("da-DK", { style: "currency", currency: "DKK", maximumFractionDigits: 0 }).format(n)
    : "—";

function normalizePaymentStatus(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["succeeded", "paid", "completed", "captured"].includes(s)) return "succeeded";
  if (["pending", "processing", "requires_action", "requires_capture"].includes(s)) return "pending";
  if (["failed", "canceled", "cancelled", "refunded"].includes(s)) return "failed";
  return s || "unknown";
}

function statusText(st) {
  if (st === "succeeded") return "Udbetalt";
  if (st === "pending") return "Afventer";
  if (st === "failed") return "Fejlet";
  return "Ukendt";
}

export default function ProviderPayoutsScreen({ navigation }) {
  const [uid, setUid] = useState(null);
  const [prov, setProv] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [payouts, setPayouts] = useState([]);
  const [error, setError] = useState(null);

  const [toast, setToast] = useState({ visible: false, type: "success", message: "" });
  const showToast = (type, message) => setToast({ visible: true, type, message });
  const hideToast = () => setToast((t) => ({ ...t, visible: false }));

  const loadUid = useCallback(async () => {
    try {
      const { data, error: uErr } = await supabase.auth.getUser();
      if (uErr) throw uErr;
      setUid(data?.user?.id ?? null);
    } catch {
      setUid(null);
    }
  }, []);

  const loadData = useCallback(async (opts = { silent: false }) => {
    if (!uid) return;

    if (!opts.silent) {
      setLoading(true);
    }
    setError(null);

    try {
      const profile = await getProviderProfile(uid).catch(() => ({}));
      setProv(profile || {});

      const payoutsData = await getProviderPayouts(uid, { limit: 300 }).catch(() => []);
      const normalized = (payoutsData || [])
        .map((p) => ({
          ...p,
          paymentStatus: normalizePaymentStatus(p?.status),
        }))
        .sort((a, b) => (new Date(b?.created_at || 0).getTime() || 0) - (new Date(a?.created_at || 0).getTime() || 0));

      setPayouts(normalized);
    } catch (e) {
      setError(e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useEffect(() => {
    loadUid();
  }, [loadUid]);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      setPayouts([]);
      return;
    }
    loadData();
  }, [uid, loadData]);

  const onRefresh = useCallback(async () => {
    if (!uid) return;
    setRefreshing(true);
    await loadData({ silent: true });
    setRefreshing(false);
  }, [uid, loadData]);

  const totals = useMemo(() => {
    const succeeded = (payouts || []).filter((p) => normalizePaymentStatus(p?.status) === "succeeded");
    const net = succeeded.reduce((acc, p) => acc + (Number(p?.netAmountDKK) || 0), 0);
    const gross = succeeded.reduce((acc, p) => acc + (Number(p?.amountDKK) || 0), 0);
    const fee = succeeded.reduce((acc, p) => acc + (Number(p?.feeDKK) || 0), 0);
    return { net, gross, fee, succeededCount: succeeded.length };
  }, [payouts]);

  const handleAddBankAccount = useCallback(async () => {
    try {
      if (!uid) {
        DinghyAlert.show("Udbetaling", "Du skal være logget ind.", { type: "info" });
        return;
      }
      await connectCreateAccount();

      const return_url = "https://www.dinghy.dk/";
      const refresh_url = "https://www.dinghy.dk/";
      const { url } = await connectGetAccountLink({ return_url, refresh_url });
      if (!url) throw new Error("Manglede onboarding URL.");

      await WebBrowser.openBrowserAsync(url);

      // Sync Stripe status after returning from onboarding
      let chargesEnabled = false;
      try {
        const status = await connectGetAccountStatus();
        chargesEnabled = status?.charges_enabled ?? false;
      } catch {
        // ignore — profile reload will reflect latest state
      }

      const latest = await getProviderProfile(uid).catch(() => ({}));
      setProv(latest || {});
      showToast(
        "success",
        chargesEnabled
          ? "Din bankkonto er tilknyttet og du kan nu modtage betaling."
          : "Næsten klar! Fuldfør opsætningen hos Stripe for at modtage betaling."
      );
    } catch (e) {
      showToast("error", e?.message || "Kunne ikke starte onboarding.");
    }
  }, [uid]);

  const openPayout = useCallback((p) => {
    const st = normalizePaymentStatus(p?.status);
    const date = p?.created_at ? new Date(p.created_at).toLocaleString("da-DK") : "—";
    DinghyAlert.show(
      "Udbetalingsdetaljer",
      `Status: ${statusText(st)}\nDato: ${date}\n\nBeløb (netto): ${DKK(Number(p?.netAmountDKK) || 0)}\nBeløb (brutto): ${DKK(Number(p?.amountDKK) || 0)}\nGebyr: ${DKK(Number(p?.feeDKK) || 0)}`,
      { type: "info" }
    );
  }, []);

  if (loading) {
    return <ScreenLoader message="Henter udbetalinger…" />;
  }

  if (error) {
    return (
      <View style={styles.loader}>
        <Text style={styles.loaderText}>Fejl: {error}</Text>
      </View>
    );
  }

  const hasStripeAccount = !!(prov?.stripe_account_id || prov?.stripeAccountId);
  const chargesEnabled = !!(prov?.charges_enabled ?? prov?.chargesEnabled);

  const connectHint = chargesEnabled
    ? "Din bankkonto er klar til udbetaling. Tryk her for at administrere den."
    : hasStripeAccount
    ? "Stripe-opsætning er ikke afsluttet endnu. Tryk for at fortsætte."
    : "Tilføj din bankkonto, så du kan modtage udbetalinger.";

  const connectButtonText = hasStripeAccount
    ? chargesEnabled ? "Administrér bankkonto" : "Fortsæt Stripe-opsætning"
    : "Tilføj bankkonto";

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, styles.contentRaised]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <ToastBanner visible={toast.visible} type={toast.type} message={toast.message} onHide={hideToast} />

      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle}>Udbetalinger</Text>
        <Text style={styles.pageSubtitle}>Her kan du se dine udbetalinger og totaler.</Text>
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Feather name="arrow-down-circle" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{DKK(totals.net)}</Text>
          <Text style={styles.kpiLabel}>Udbetalt (netto)</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="credit-card" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{DKK(totals.gross)}</Text>
          <Text style={styles.kpiLabel}>Betalt (brutto)</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="percent" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{DKK(totals.fee)}</Text>
          <Text style={styles.kpiLabel}>Gebyr</Text>
        </View>

        <View style={styles.kpiCard}>
          <Feather name="hash" size={18} color={COLORS.accent} />
          <Text style={styles.kpiValue}>{totals.succeededCount}</Text>
          <Text style={styles.kpiLabel}>Udbetalinger</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Bankkonto</Text>
        <Text style={styles.cardMeta}>{connectHint}</Text>
        <TouchableOpacity
          style={styles.identityBtn}
          onPress={chargesEnabled ? handleAddBankAccount : () => navigation.navigate("StripeOnboardingPrep")}
        >
          <Text style={styles.identityBtnText}>{connectButtonText}</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.sectionTitle}>Liste</Text>

      {payouts.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>Ingen udbetalinger endnu</Text>
          <Text style={styles.emptyText}>Når betalinger registreres, vises de her.</Text>
        </View>
      ) : (
        <View style={styles.payoutList}>
          {payouts.map((p) => {
            const st = normalizePaymentStatus(p?.status);
            const net = Number(p?.netAmountDKK) || 0;
            return (
              <TouchableOpacity key={String(p.id)} style={styles.payoutCard} onPress={() => openPayout(p)}>
                <View style={styles.payoutRow}>
                  <View style={styles.payoutIconWrap}>
                    <Feather name="arrow-down-circle" size={18} color={COLORS.accent} />
                  </View>

                  <View style={styles.flex1}>
                    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                      <Text style={styles.payoutAmount}>
                        {DKK(net)} {st === "pending" ? "(afventer)" : ""}
                      </Text>
                      <View style={[styles.statusPill, st === "pending" && styles.statusPillPending, st === "failed" && styles.statusPillFailed]}>
                        <Text style={styles.statusPillText}>{statusText(st)}</Text>
                      </View>
                    </View>

                    <Text style={styles.payoutDate}>
                      {p?.created_at ? new Date(p.created_at).toLocaleDateString("da-DK") : ""}
                    </Text>
                  </View>

                  <Feather name="chevron-right" size={18} color={COLORS.muted} />
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}
