// /payments/shared/OwnerCheckoutScreen.js
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { View, Text, ActivityIndicator, Alert, TouchableOpacity } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { initPaymentSheet, presentPaymentSheet } from "@stripe/stripe-react-native";

import { supabase } from "../../../supabase";
import { createPaymentIntentForServiceRequest } from "../../../services/paymentsService";
import styles from "../../../styles/boatowners/payments/ownerCheckoutStyles";

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0,
      }).format(Number(n))
    : "—";

export default function OwnerCheckoutScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const { jobId, providerId, ownerId, amount } = route.params || {};

  const amountMajorFromParams = useMemo(() => {
    const v = Number(amount);
    return Number.isFinite(v) && v > 0 ? v : null;
  }, [amount]);

  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [clientSecret, setClientSecret] = useState(null);
  const [lastError, setLastError] = useState("");

  const [amountMajor, setAmountMajor] = useState(amountMajorFromParams);
  const [jobTitle, setJobTitle] = useState("");

  const hydrateJob = useCallback(async () => {
    if (!jobId) return { amountMajor: null, title: "" };

    const { data, error } = await supabase
      .from("service_requests")
      .select("accepted_price, service_name, title, status, accepted_provider_id, owner_id")
      .eq("id", jobId)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new Error("Service request blev ikke fundet.");

    // safety: valider at det er den rigtige ejer + provider (så man ikke kan betale for andres)
    if (ownerId && data.owner_id && String(data.owner_id) !== String(ownerId)) {
      throw new Error("Du har ikke adgang til at betale for denne opgave.");
    }
    if (
      providerId &&
      data.accepted_provider_id &&
      String(data.accepted_provider_id) !== String(providerId)
    ) {
      throw new Error("Opgaven er ikke tildelt den valgte mekaniker.");
    }

    const title = data.service_name || data.title || "Serviceopgave";

    const v = Number(data.accepted_price);
    const amt = Number.isFinite(v) && v > 0 ? v : null;

    return { amountMajor: amt, title };
  }, [jobId, ownerId, providerId]);

  const setupPaymentSheet = useCallback(async () => {
    setLoading(true);
    setLastError("");
    setClientSecret(null);

    try {
      if (!jobId || !providerId || !ownerId) {
        throw new Error("Mangler jobId, providerId eller ownerId.");
      }

      const { amountMajor: dbAmount, title } = await hydrateJob();
      setJobTitle(title);

      const resolvedAmount = amountMajorFromParams ?? dbAmount;
      setAmountMajor(resolvedAmount);

      if (resolvedAmount == null) {
        throw new Error("Mangler gyldigt beløb (accepted_price).");
      }

      // serveren bruger accepted_price i DB til Stripe beløb
      const res = await createPaymentIntentForServiceRequest({ service_request_id: jobId });

      const secret = res?.clientSecret || null;
      if (!secret) throw new Error("Manglende clientSecret fra serveren.");

      const { error } = await initPaymentSheet({
        paymentIntentClientSecret: secret,
        merchantDisplayName: "HarborHub (TEST)",
        allowsDelayedPaymentMethods: false,
      });

      if (error) throw new Error(error.message);

      setClientSecret(secret);
    } catch (e) {
      console.error("[OwnerCheckout] setupPaymentSheet error:", e);
      setLastError(e?.message || "Kunne ikke initialisere betaling.");
    } finally {
      setLoading(false);
    }
  }, [jobId, providerId, ownerId, hydrateJob, amountMajorFromParams]);

  useEffect(() => {
    setupPaymentSheet();
  }, [setupPaymentSheet]);

  const onPay = useCallback(async () => {
    if (!clientSecret || paying) return;

    try {
      setPaying(true);

      const { error } = await presentPaymentSheet();

      if (error) {
        Alert.alert("Betaling afbrudt", error.message || "Betaling blev ikke gennemført.");
        return;
      }

      navigation.replace("PaymentPending", { jobId, providerId, ownerId });
    } catch (e) {
      Alert.alert("Fejl", e?.message || "Noget gik galt under betalingen.");
    } finally {
      setPaying(false);
    }
  }, [clientSecret, paying, navigation, jobId, providerId, ownerId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.centerText}>Forbereder betaling…</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Betaling</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{jobTitle || "Serviceopgave"}</Text>
        <Text style={styles.cardSubtitle}>Du betaler {DKK(amountMajor)} til mekanikeren.</Text>
      </View>

      {!!lastError && (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Fejl</Text>
          <Text style={styles.errorText}>{lastError}</Text>
        </View>
      )}

      {clientSecret ? (
        <TouchableOpacity
          onPress={onPay}
          disabled={paying}
          style={[styles.payBtn, paying && styles.btnDisabled]}
          activeOpacity={0.85}
        >
          {paying ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.payBtnText}>Betal nu</Text>
          )}
        </TouchableOpacity>
      ) : (
        <TouchableOpacity onPress={setupPaymentSheet} style={styles.retryBtn} activeOpacity={0.85}>
          <Text style={styles.retryBtnText}>Prøv igen</Text>
        </TouchableOpacity>
      )}

      <TouchableOpacity
        onPress={() => navigation.goBack()}
        style={styles.backBtn}
        disabled={paying}
        activeOpacity={0.85}
      >
        <Text style={styles.backBtnText}>Tilbage</Text>
      </TouchableOpacity>
    </View>
  );
}
