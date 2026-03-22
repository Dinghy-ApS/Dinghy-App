// components/boatowners/payments/PaymentPendingScreen.js
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ActivityIndicator, TouchableOpacity, Alert } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { supabase } from "../../../supabase";
import styles from "../../../styles/boatowners/payments/paymentPendingStyles";

function humanPaymentStatus(s) {
  const map = {
    succeeded: "Betaling bekræftet ✅",
    processing: "Behandles af Stripe…",
    requires_action: "Kræver handling…",
    requires_confirmation: "Bekræfter…",
    requires_payment_method: "Betaling ikke gennemført",
    canceled: "Annulleret",
    failed: "Fejlet",
  };
  return map[s] || (s ? String(s) : "—");
}

export default function PaymentPendingScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { jobId, providerId, ownerId } = route.params || {};

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [srStatus, setSrStatus] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [lastErr, setLastErr] = useState("");

  const pollRef = useRef(null);
  const mountedRef = useRef(true);

  const isTerminalBad = useMemo(() => {
    return ["requires_payment_method", "failed", "canceled"].includes(paymentStatus);
  }, [paymentStatus]);

  const isPaid = useMemo(() => {
    // Primær sandhed: service_requests.status = paid
    if (srStatus === "paid") return true;
    // Sekundær fallback: payment succeeded (hvis service_request update halter)
    if (paymentStatus === "succeeded") return true;
    return false;
  }, [srStatus, paymentStatus]);

  const fetchLatest = useCallback(async () => {
    if (!jobId) return;

    setLastErr("");

    // 1) service_requests
    const { data: sr, error: srErr } = await supabase
      .from("service_requests")
      .select("id, status, service_name, title, paid_at")
      .eq("id", jobId)
      .maybeSingle();

    if (srErr) throw srErr;
    if (sr) {
      setSrStatus(sr.status || "");
      setServiceName(sr.service_name || sr.title || "Serviceopgave");
    }

    // 2) payments (nyeste for job)
    const { data: pay, error: payErr } = await supabase
      .from("payments")
      .select("id, status, external_id, created_at")
      .eq("service_request_id", jobId)
      .eq("provider", "stripe")
      .order("created_at", { ascending: false })
      .limit(1);

    if (payErr) throw payErr;
    const p0 = pay?.[0] || null;
    setPaymentStatus(p0?.status || "");
  }, [jobId]);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      await fetchLatest();
    } catch (e) {
      console.warn("[PaymentPending] refresh error:", e?.message || e);
      setLastErr(e?.message || "Kunne ikke hente status.");
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, [fetchLatest]);

  // Når den bliver paid -> videre
  useEffect(() => {
    if (!mountedRef.current) return;
    if (isPaid) {
      // webhook kan nå at opdatere lidt forskudt – men når vi ser paid/succeeded, går vi videre
      navigation.replace("LeaveReview", { jobId, providerId, ownerId });
    }
  }, [isPaid, navigation, jobId, providerId, ownerId]);

  // Init: fetch + realtime + poll fallback
  useEffect(() => {
    mountedRef.current = true;

    (async () => {
      setLoading(true);
      try {
        await fetchLatest();
      } catch (e) {
        setLastErr(e?.message || "Kunne ikke hente status.");
      } finally {
        setLoading(false);
      }
    })();

    // Realtime: lyt på service_requests + payments for netop denne jobId
    const channel = supabase
      .channel(`pending-${jobId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_requests", filter: `id=eq.${jobId}` },
        () => {
          // hent frisk (undgår at stole på payload-format)
          refresh(true);
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments", filter: `service_request_id=eq.${jobId}` },
        () => {
          refresh(true);
        }
      )
      .subscribe((status) => {
        // status: SUBSCRIBED/CHANNEL_ERROR/TIMED_OUT etc.
        // vi gør ikke noget her – polling er fallback
      });

    // Poll fallback (hver 2. sekund)
    pollRef.current = setInterval(() => {
      refresh(true);
    }, 2000);

    return () => {
      mountedRef.current = false;
      try {
        supabase.removeChannel(channel);
      } catch {}
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [jobId, fetchLatest, refresh]);

  const onRetryPayment = useCallback(() => {
    Alert.alert(
      "Betaling ikke gennemført",
      "Din betaling ser ikke ud til at være gennemført. Vil du prøve igen?",
      [
        { text: "Annuller", style: "cancel" },
        {
          text: "Prøv igen",
          onPress: () => {
            navigation.replace("OwnerCheckout", { jobId, providerId, ownerId });
          },
        },
      ]
    );
  }, [navigation, jobId, providerId, ownerId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
        <Text style={styles.muted}>Henter status…</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Betaling afventer</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{serviceName || "Serviceopgave"}</Text>
        <Text style={styles.subtitle}>Vi venter på bekræftelse…</Text>

        <View style={styles.pill}>
          <Text style={styles.pillText}>
            {isPaid ? "Betaling bekræftet ✅" : humanPaymentStatus(paymentStatus)}
          </Text>
        </View>

        <Text style={styles.meta}>Service status: {srStatus || "—"}</Text>
        <Text style={styles.meta}>Opgave: {jobId || "—"}</Text>
      </View>

      {!!lastErr && (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Fejl</Text>
          <Text style={styles.errorText}>{lastErr}</Text>
        </View>
      )}

      {isTerminalBad ? (
        <TouchableOpacity onPress={onRetryPayment} style={styles.primaryBtn} activeOpacity={0.85}>
          <Text style={styles.primaryBtnText}>Prøv betaling igen</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity
          onPress={() => refresh(false)}
          disabled={refreshing}
          style={[styles.primaryBtn, refreshing && styles.btnDisabled]}
          activeOpacity={0.85}
        >
          {refreshing ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryBtnText}>Opdatér status</Text>}
        </TouchableOpacity>
      )}

      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.secondaryBtn} activeOpacity={0.85}>
        <Text style={styles.secondaryBtnText}>Tilbage</Text>
      </TouchableOpacity>
    </View>
  );
}
