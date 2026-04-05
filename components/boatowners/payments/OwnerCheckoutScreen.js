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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import { initPaymentSheet, presentPaymentSheet } from "@stripe/stripe-react-native";
import { Ionicons, Feather } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { createPaymentIntentForServiceRequest } from "../../../services/paymentsService";
import styles, { C } from "../../../styles/boatowners/payments/ownerCheckoutStyles";
import DinghyAlert from "../../../services/DinghyAlert";
import { normalizeTransportMode, ownerTransports } from "../../../constants/transportModes";
import { capturePaymentCompleted } from "../../../lib/analytics";

const FEE_RATE = 0.01;

// Maps Stripe decline codes / PaymentSheet error codes to Danish user-facing messages.
function stripeErrorMessage(error) {
  if (!error) return "Betalingen mislykkedes. Prøv igen eller kontakt support.";

  // User deliberately cancelled — not an error worth surfacing as danger
  if (error.code === "Canceled" || error.code === "canceled") return null;

  const code = error.declineCode || error.code || "";
  const msg  = String(error.message || "").toLowerCase();

  if (code === "card_declined"       || msg.includes("card_declined"))       return "Dit kort blev afvist. Prøv et andet kort.";
  if (code === "insufficient_funds"  || msg.includes("insufficient_funds"))  return "Utilstrækkelig dækning på kortet.";
  if (code === "expired_card"        || msg.includes("expired_card"))        return "Kortet er udløbet. Prøv et andet kort.";
  if (code === "incorrect_cvc"       || msg.includes("incorrect_cvc"))       return "Forkert sikkerhedskode (CVC). Tjek kortet og prøv igen.";
  if (code === "lost_card"           || msg.includes("lost_card"))           return "Dette kort er spærret. Kontakt din bank.";
  if (code === "stolen_card"         || msg.includes("stolen_card"))         return "Dette kort er spærret. Kontakt din bank.";
  if (code === "do_not_honor"        || msg.includes("do_not_honor"))        return "Din bank afviste betalingen. Kontakt din bank for hjælp.";

  return "Betalingen mislykkedes. Prøv igen eller kontakt support.";
}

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
  const fee   = Math.round(jobPrice * FEE_RATE * 100) / 100;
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
  const navigation = useNavigation();
  const route      = useRoute();
  const insets     = useSafeAreaInsets();
  const scrollRef  = useRef(null);

  const { jobId, providerId, ownerId, amount } = route.params || {};

  const amountMajorFromParams = useMemo(() => {
    const v = Number(amount);
    return Number.isFinite(v) && v > 0 ? v : null;
  }, [amount]);

  const [loading, setLoading]           = useState(true);
  const [paying, setPaying]             = useState(false);
  const [clientSecret, setClientSecret] = useState(null);
  const [lastError, setLastError]       = useState("");
  const [jobTitle, setJobTitle]         = useState("");
  const [amounts, setAmounts]           = useState(() => calcAmounts(amountMajorFromParams));
  const [today]                         = useState(formatDate());
  const [bidBreakdown, setBidBreakdown] = useState(null);
  const [ownerDeliversBoat, setOwnerDeliversBoat] = useState(false);

  // Animations
  const revealAnim = useRef(new Animated.Value(0)).current;  // 0→1, receipt opacity
  const printAnim  = useRef(new Animated.Value(0)).current;  // 0→900, clip height
  const bounceAnim = useRef(new Animated.Value(0)).current;  // translateY bounce
  const btnAnim    = useRef(new Animated.Value(0)).current;  // 0→1, button fade

  useEffect(() => {
    if (!loading) {
      revealAnim.setValue(0);
      printAnim.setValue(0);
      bounceAnim.setValue(0);
      btnAnim.setValue(0);

      // Step 1: fade in
      Animated.timing(revealAnim, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }).start();

      // Step 2: smooth linear print
      Animated.timing(printAnim, {
        toValue: 900,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start(() => {
        // Step 3: bounce — springer op og lander
        Animated.sequence([
          Animated.timing(bounceAnim, {
            toValue: -14,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.spring(bounceAnim, {
            toValue: 0,
            friction: 4,
            tension: 180,
            useNativeDriver: true,
          }),
        ]).start();

        // Step 4: knap fader ind
        Animated.timing(btnAnim, {
          toValue: 1,
          duration: 250,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }).start(() => {
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        });
      });
    }
  }, [loading]);

  const hydrateJob = useCallback(async () => {
    if (!jobId) return { amountMajor: null, title: "" };
    const { data, error } = await supabase
      .from("service_requests")
      .select(`
        accepted_price, service_name, title, status,
        accepted_provider_id, owner_id, accepted_bid_id, transport_mode, owner_delivers_boat,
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
    setOwnerDeliversBoat(
      ownerTransports(normalizeTransportMode(data.transport_mode)) ||
      Boolean(data.owner_delivers_boat)
    );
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
      if (e?.status === 429) {
        DinghyAlert.show("Vent lidt", "Prøv igen om et øjeblik", { type: "info" });
        setLastError("Prøv igen om et øjeblik");
        return;
      }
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
        const danish = stripeErrorMessage(error);
        if (danish) {
          DinghyAlert.show("Betaling mislykkedes", danish, { type: "danger" });
        }
        return;
      }
      capturePaymentCompleted({ job_id: jobId, amount: amounts?.total ?? null });
      navigation.replace("PaymentPending", { jobId, providerId, ownerId });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Noget gik galt under betalingen.", { type: "danger" });
    } finally {
      setPaying(false);
    }
  }, [clientSecret, paying, navigation, jobId, providerId, ownerId]);

  if (loading) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={C.primary} />
          <Text style={styles.centerText}>Forbereder kvittering…</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScrollView
        ref={scrollRef}
        style={styles.scrollArea}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Kvittering — glider ind og printes smooth */}
        <Animated.View style={{ opacity: revealAnim, transform: [{ translateY: bounceAnim }] }}>
          <Animated.View style={[styles.receiptClip, { maxHeight: printAnim }]}>
            <View style={styles.receipt}>

              <PerforatedEdge />

              <View style={styles.receiptHeader}>
                <Text style={styles.receiptBrand}>DINGHY</Text>
                <Text style={styles.receiptType}>BETALINGSKVITTERING</Text>
                <Text style={styles.receiptDate}>{today}</Text>
              </View>

              <DashedLine />

              <View style={styles.receiptSection}>
                <Text style={styles.receiptSectionLabel}>OPGAVE</Text>
                <Text style={styles.receiptJobTitle}>{jobTitle || "Serviceopgave"}</Text>
              </View>

              <DashedLine />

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
                    {Number(bidBreakdown.transport_cost) > 0 && !ownerDeliversBoat && (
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

        {!!lastError && (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Kunne ikke starte betaling</Text>
            <Text style={styles.errorText}>{lastError}</Text>
          </View>
        )}
      </ScrollView>

      {/* Fast betalingsknap i bunden */}
      <Animated.View style={[styles.btnFooter, { paddingBottom: insets.bottom + 12, opacity: btnAnim }]}>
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
    </View>
  );
}
