// components/boatowners/payments/OwnerCheckoutScreen.js
import React, { useEffect, useRef, useMemo, useState, useCallback } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  Dimensions,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { initPaymentSheet, presentPaymentSheet } from "@stripe/stripe-react-native";
import { Ionicons, Feather } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { createPaymentIntentForServiceRequest } from "../../../services/paymentsService";
import styles, { C } from "../../../styles/boatowners/payments/ownerCheckoutStyles";
import DinghyAlert from "../../../services/DinghyAlert";

const FEE_RATE = 0.01;
const SCREEN_H = Dimensions.get("window").height;
// Approx height of printer machine (measured from layout)
const PRINTER_H = 72;

const DKK = (n) =>
  Number.isFinite(Number(n))
    ? new Intl.NumberFormat("da-DK", {
        style: "currency",
        currency: "DKK",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(n))
    : "—";

function calcAmounts(jobPrice) {
  if (!Number.isFinite(jobPrice) || jobPrice <= 0) return null;
  const fee  = Math.round(jobPrice * FEE_RATE * 100) / 100;
  const total = Math.round((jobPrice + fee) * 100) / 100;
  return { jobPrice, fee, total };
}

function formatDate(d = new Date()) {
  return d.toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });
}

const PERF_COUNT = 22;

const PerforatedEdge = () => (
  <View style={styles.perforated}>
    {Array.from({ length: PERF_COUNT }).map((_, i) => (
      <View key={i} style={styles.perfHole} />
    ))}
  </View>
);

const DashedLine = () => (
  <Text style={styles.dashed}>{"- - - - - - - - - - - - - - - - - - - - -"}</Text>
);

export default function OwnerCheckoutScreen() {
  const navigation  = useNavigation();
  const route       = useRoute();
  const scrollRef   = useRef(null);

  const { jobId, providerId, ownerId, amount } = route.params || {};

  const amountMajorFromParams = useMemo(() => {
    const v = Number(amount);
    return Number.isFinite(v) && v > 0 ? v : null;
  }, [amount]);

  const [loading, setLoading]       = useState(true);
  const [paying, setPaying]         = useState(false);
  const [clientSecret, setClientSecret] = useState(null);
  const [lastError, setLastError]   = useState("");
  const [jobTitle, setJobTitle]     = useState("");
  const [amounts, setAmounts]       = useState(() => calcAmounts(amountMajorFromParams));
  const [today]                     = useState(formatDate());
  const [bidBreakdown, setBidBreakdown] = useState(null);

  // Animations
  const printAnim = useRef(new Animated.Value(0)).current;
  const bounceY   = useRef(new Animated.Value(0)).current;
  const btnAnim   = useRef(new Animated.Value(0)).current;
  const btnScale  = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    if (!loading) {
      printAnim.setValue(0);
      bounceY.setValue(0);
      btnAnim.setValue(0);
      btnScale.setValue(0.9);

      // Scroll to top when printing starts
      scrollRef.current?.scrollTo({ y: 0, animated: false });

      // As receipt grows, scroll down so bottom of receipt stays visible
      const listenerId = printAnim.addListener(({ value }) => {
        // Bottom of receipt = printer height + printed so far
        const bottomOfReceipt = PRINTER_H + value;
        // Only scroll when receipt bottom goes below visible area
        const scrollTarget = bottomOfReceipt - (SCREEN_H - 120);
        if (scrollTarget > 0) {
          scrollRef.current?.scrollTo({ y: scrollTarget, animated: false });
        }
      });

      Animated.timing(printAnim, {
        toValue: 900,
        duration: 1800,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start(() => {
        printAnim.removeListener(listenerId);

        // Bounce once fully printed
        bounceY.setValue(16);
        Animated.sequence([
          Animated.spring(bounceY, {
            toValue: 0,
            friction: 3.5,
            tension: 110,
            useNativeDriver: true,
          }),
          Animated.parallel([
            Animated.timing(btnAnim, { toValue: 1, duration: 220, useNativeDriver: true }),
            Animated.spring(btnScale, { toValue: 1, friction: 6, tension: 130, useNativeDriver: true }),
          ]),
        ]).start(() => {
          // Scroll to reveal button after bounce
          scrollRef.current?.scrollToEnd({ animated: true });
        });
      });

      return () => printAnim.removeListener(listenerId);
    }
  }, [loading]);

  const hydrateJob = useCallback(async () => {
    if (!jobId) return { amountMajor: null, title: "" };
    const { data, error } = await supabase
      .from("service_requests")
      .select(`
        accepted_price, service_name, title, status,
        accepted_provider_id, owner_id, accepted_bid_id,
        accepted_bid:bids!service_requests_accepted_bid_fk(
          price_type, hourly_rate, estimated_hours,
          transport_cost, materials_cost, price
        )
      `)
      .eq("id", jobId)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error("Service request blev ikke fundet.");
    if (ownerId && data.owner_id && String(data.owner_id) !== String(ownerId))
      throw new Error("Du har ikke adgang til at betale for denne opgave.");
    if (providerId && data.accepted_provider_id && String(data.accepted_provider_id) !== String(providerId))
      throw new Error("Opgaven er ikke tildelt den valgte mekaniker.");
    const title = data.service_name || data.title || "Serviceopgave";
    const v = Number(data.accepted_price);
    const bid = data.accepted_bid || null;
    if (bid) setBidBreakdown(bid);
    return { amountMajor: Number.isFinite(v) && v > 0 ? v : null, title };
  }, [jobId, ownerId, providerId]);

  const setupPaymentSheet = useCallback(async () => {
    setLoading(true);
    setLastError("");
    setClientSecret(null);
    try {
      if (!jobId || !providerId || !ownerId)
        throw new Error("Mangler jobId, providerId eller ownerId.");
      const { amountMajor: dbAmount, title } = await hydrateJob();
      setJobTitle(title);
      const resolvedAmount = amountMajorFromParams ?? dbAmount;
      if (resolvedAmount == null) throw new Error("Mangler gyldigt beløb (accepted_price).");
      setAmounts(calcAmounts(resolvedAmount));
      const res = await createPaymentIntentForServiceRequest({ service_request_id: jobId });
      const secret = res?.clientSecret || null;
      if (!secret) throw new Error("Manglende clientSecret fra serveren.");
      if (Number.isFinite(Number(res?.jobPriceDKK)))
        setAmounts(calcAmounts(Number(res.jobPriceDKK)));
      const { error } = await initPaymentSheet({
        paymentIntentClientSecret: secret,
        merchantDisplayName: "Dinghy",
        allowsDelayedPaymentMethods: false,
      });
      if (error) throw new Error(error.message);
      setClientSecret(secret);
    } catch (e) {
      console.error("[OwnerCheckout]", e);
      setLastError(e?.message || "Kunne ikke initialisere betaling.");
    } finally {
      setLoading(false);
    }
  }, [jobId, providerId, ownerId, hydrateJob, amountMajorFromParams]);

  useEffect(() => { setupPaymentSheet(); }, [setupPaymentSheet]);

  const onPay = useCallback(async () => {
    if (!clientSecret || paying) return;
    try {
      setPaying(true);
      const { error } = await presentPaymentSheet();
      if (error) {
        DinghyAlert.show("Betaling afbrudt", error.message || "Betaling blev ikke gennemført.", { type: "info" });
        return;
      }
      navigation.replace("PaymentPending", { jobId, providerId, ownerId });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Noget gik galt under betalingen.", { type: "danger" });
    } finally {
      setPaying(false);
    }
  }, [clientSecret, paying, navigation, jobId, providerId, ownerId]);

  if (loading) {
    return (
      <View style={styles.center}>
        <View style={styles.printerBodyLoader}>
          <View style={styles.printerTopRow}>
            <Feather name="anchor" size={13} color="rgba(255,255,255,0.6)" />
            <Text style={styles.printerBrandText}>DINGHY</Text>
            <View style={styles.printerLed} />
          </View>
          <View style={styles.printerSlot} />
        </View>
        <ActivityIndicator size="small" color="#94A3B8" style={{ marginTop: 12 }} />
        <Text style={styles.centerText}>Forbereder kvittering…</Text>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      scrollEnabled
    >
      {/* Printer-maskine */}
      <View style={styles.printerBody}>
        <View style={styles.printerTopRow}>
          <Feather name="anchor" size={14} color="rgba(255,255,255,0.7)" />
          <Text style={styles.printerBrandText}>DINGHY</Text>
          <View style={styles.printerLed} />
        </View>
        <View style={styles.printerSlot} />
      </View>

      {/* Kvittering — print-animation + bounce */}
      <Animated.View style={{ transform: [{ translateY: bounceY }] }}>
        <Animated.View style={[styles.receiptClip, { maxHeight: printAnim }]}>
          <View style={styles.receipt}>

            <PerforatedEdge />

            {/* Header */}
            <View style={styles.receiptHeader}>
              <Feather name="anchor" size={20} color={C.primary} style={{ marginBottom: 10 }} />
              <Text style={styles.receiptBrand}>DINGHY</Text>
              <Text style={styles.receiptType}>BETALINGSKVITTERING</Text>
              <Text style={styles.receiptDate}>{today}</Text>
            </View>

            <DashedLine />

            {/* Opgave */}
            <View style={styles.receiptSection}>
              <Text style={styles.receiptSectionLabel}>OPGAVE</Text>
              <Text style={styles.receiptJobTitle}>{jobTitle || "Serviceopgave"}</Text>
            </View>

            <DashedLine />

            {/* Linjer */}
            <View style={styles.receiptSection}>
              {bidBreakdown?.price_type === "hourly" ? (
                <>
                  <View style={styles.lineRow}>
                    <Text style={styles.lineLabel}>Timepris</Text>
                    <Text style={styles.lineValue}>{DKK(bidBreakdown.hourly_rate)}/time</Text>
                  </View>
                  <View style={[styles.lineRow, { marginTop: 8 }]}>
                    <Text style={styles.lineLabelMuted}>× {Number(bidBreakdown.estimated_hours)} timer</Text>
                    <Text style={styles.lineValueMuted}>{DKK(Math.round(Number(bidBreakdown.hourly_rate) * Number(bidBreakdown.estimated_hours)))}</Text>
                  </View>
                  {Number(bidBreakdown.transport_cost) > 0 && (
                    <View style={[styles.lineRow, { marginTop: 8 }]}>
                      <Text style={styles.lineLabelMuted}>Transport</Text>
                      <Text style={styles.lineValueMuted}>{DKK(bidBreakdown.transport_cost)}</Text>
                    </View>
                  )}
                  {Number(bidBreakdown.materials_cost) > 0 && (
                    <View style={[styles.lineRow, { marginTop: 8 }]}>
                      <Text style={styles.lineLabelMuted}>Materialer</Text>
                      <Text style={styles.lineValueMuted}>{DKK(bidBreakdown.materials_cost)}</Text>
                    </View>
                  )}
                  <View style={[styles.lineRow, { marginTop: 10 }]}>
                    <Text style={styles.lineLabel}>Servicepris til mekaniker</Text>
                    <Text style={styles.lineValue}>{amounts ? DKK(amounts.jobPrice) : "—"}</Text>
                  </View>
                </>
              ) : (
                <View style={styles.lineRow}>
                  <Text style={styles.lineLabel}>Servicepris til mekaniker</Text>
                  <Text style={styles.lineValue}>{amounts ? DKK(amounts.jobPrice) : "—"}</Text>
                </View>
              )}
              <View style={[styles.lineRow, { marginTop: 10 }]}>
                <View>
                  <Text style={styles.lineLabelMuted}>Servicegebyr (1%)</Text>
                  <Text style={styles.lineSubMuted}>Dinghy platformsgebyr</Text>
                </View>
                <Text style={styles.lineValueMuted}>{amounts ? DKK(amounts.fee) : "—"}</Text>
              </View>
            </View>

            <DashedLine />

            {/* Total */}
            <View style={styles.receiptSection}>
              <View style={styles.lineRow}>
                <Text style={styles.totalLabel}>I ALT</Text>
                <Text style={styles.totalValue}>{amounts ? DKK(amounts.total) : "—"}</Text>
              </View>
              <View style={[styles.lineRow, { marginTop: 8 }]}>
                <Text style={styles.lineLabelMuted}>Betalt beløb</Text>
                <Text style={styles.lineValueMuted}>{amounts ? DKK(amounts.total) : "—"}</Text>
              </View>
            </View>

            <DashedLine />

            {/* Footer */}
            <View style={styles.receiptFooter}>
              <View style={styles.receiptFooterRow}>
                <Ionicons name="lock-closed" size={11} color="#94A3B8" />
                <Text style={styles.receiptFooterText}>Sikret af Stripe</Text>
              </View>
              <Text style={styles.receiptFooterSmall}>
                Kortoplysninger deles ikke med Dinghy.{"\n"}
                Mekanikeren modtager 100% af serviceprisen.
              </Text>
            </View>

            <PerforatedEdge />
          </View>
        </Animated.View>
      </Animated.View>

      {/* Fejl */}
      {!!lastError && (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Kunne ikke starte betaling</Text>
          <Text style={styles.errorText}>{lastError}</Text>
        </View>
      )}

      {/* Betalingsknap */}
      <Animated.View style={[styles.btnWrap, { opacity: btnAnim, transform: [{ scale: btnScale }] }]}>
        {clientSecret ? (
          <TouchableOpacity
            onPress={onPay}
            disabled={paying}
            style={[styles.payBtn, paying && styles.btnDisabled]}
            activeOpacity={0.88}
          >
            {paying ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Text style={styles.payBtnText}>Betal {amounts ? DKK(amounts.total) : ""}</Text>
                <Text style={styles.payBtnSub}>Sikker betaling via Stripe</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={setupPaymentSheet} style={styles.retryBtn} activeOpacity={0.85}>
            <Text style={styles.retryBtnText}>Prøv igen</Text>
          </TouchableOpacity>
        )}
      </Animated.View>

    </ScrollView>
  );
}
