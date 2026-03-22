// components/mechanics/profile/StripeOnboardingPrepScreen.js
import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  StyleSheet,
} from "react-native";
import DinghyAlert from "../../../services/DinghyAlert";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as WebBrowser from "expo-web-browser";

import {
  connectCreateAccount,
  connectGetAccountLink,
  connectGetAccountStatus,
} from "../../../services/stripeConnectService";

const C = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  primary: "#0A84FF",
  primaryLight: "#EEF6FF",
  primaryBorder: "#D7E9FF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",
  green: "#16A34A",
  greenLight: "#F0FDF4",
  greenBorder: "#BBF7D0",
};

function CheckRow({ icon, color, bg, border, title, subtitle }) {
  return (
    <View style={ss.checkRow}>
      <View style={[ss.checkIcon, { backgroundColor: bg, borderColor: border }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={ss.checkText}>
        <Text style={ss.checkTitle}>{title}</Text>
        {!!subtitle && <Text style={ss.checkSub}>{subtitle}</Text>}
      </View>
    </View>
  );
}

function RequirementRow({ icon, label, description }) {
  return (
    <View style={ss.reqRow}>
      <View style={ss.reqIconWrap}>
        <Ionicons name={icon} size={16} color={C.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={ss.reqLabel}>{label}</Text>
        {!!description && <Text style={ss.reqDesc}>{description}</Text>}
      </View>
    </View>
  );
}

export default function StripeOnboardingPrepScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(false);

  const handleStart = async () => {
    if (loading) return;
    setLoading(true);
    try {
      await connectCreateAccount();

      const { url } = await connectGetAccountLink({
        return_url: "https://www.dinghy.dk/",
        refresh_url: "https://www.dinghy.dk/",
      });
      if (!url) throw new Error("Manglede onboarding URL.");

      await WebBrowser.openBrowserAsync(url);

      // Sync status efter retur
      try {
        await connectGetAccountStatus();
      } catch {
        // ignorér — status synces i baggrunden
      }

      navigation.goBack();
    } catch (e) {
      DinghyAlert.show("Noget gik galt", e?.message || "Prøv igen om lidt.", { type: "info" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[ss.screen, { paddingTop: insets.top }]}>
      {/* Topbar */}
      <View style={ss.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={ss.backBtn}
          activeOpacity={0.8}
          hitSlop={{ top: 10, left: 10, right: 10, bottom: 10 }}
        >
          <Ionicons name="chevron-back" size={20} color={C.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[ss.scroll, { paddingBottom: insets.bottom + 100 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={ss.heroWrap}>
          <View style={ss.heroIconOuter}>
            <View style={ss.heroIconInner}>
              <Ionicons name="card" size={34} color={C.primary} />
            </View>
          </View>
          <Text style={ss.heroTitle}>Tilknyt din bankkonto</Text>
          <Text style={ss.heroSub}>
            Så snart din konto er tilknyttet, kan du modtage betaling direkte for dine opgaver.
          </Text>
        </View>

        {/* Fordele */}
        <View style={ss.card}>
          <Text style={ss.cardTitle}>Hvorfor Stripe?</Text>

          <CheckRow
            icon="shield-checkmark"
            color={C.green}
            bg={C.greenLight}
            border={C.greenBorder}
            title="Sikker betaling"
            subtitle="Branchens mest betroede betalingsinfrastruktur"
          />
          <CheckRow
            icon="flash"
            color={C.primary}
            bg={C.primaryLight}
            border={C.primaryBorder}
            title="Hurtig udbetaling"
            subtitle="Pengene lander typisk inden for 2–3 hverdage"
          />
          <CheckRow
            icon="lock-closed"
            color="#7C3AED"
            bg="#F5F3FF"
            border="#DDD6FE"
            title="Krypteret & GDPR-sikret"
            subtitle="Dine oplysninger opbevares aldrig hos HarborHub"
          />
        </View>

        {/* Hvad skal du bruge */}
        <View style={ss.card}>
          <View style={ss.cardTitleRow}>
            <Text style={ss.cardTitle}>Det skal du have klar</Text>
            <View style={ss.timeBadge}>
              <Ionicons name="time-outline" size={13} color={C.primary} />
              <Text style={ss.timeBadgeText}>ca. 5 min</Text>
            </View>
          </View>

          <RequirementRow
            icon="person-outline"
            label="CPR-nummer"
            description="Til identitetsbekræftelse — opbevares kun af Stripe"
          />
          <View style={ss.reqDivider} />
          <RequirementRow
            icon="business-outline"
            label="CVR-nummer (hvis firma)"
            description="Kun nødvendigt hvis du er registreret erhvervsdrivende"
          />
          <View style={ss.reqDivider} />
          <RequirementRow
            icon="cash-outline"
            label="Kontonummer (IBAN)"
            description="Den konto dine udbetalinger overføres til"
          />
        </View>

        {/* Info note */}
        <View style={ss.note}>
          <Ionicons name="information-circle-outline" size={16} color="#0B5FA5" style={{ flexShrink: 0, marginTop: 1 }} />
          <Text style={ss.noteText}>
            Du bliver sendt videre til Stripe for at fuldføre opsætningen. Vend blot tilbage til appen, når du er færdig.
          </Text>
        </View>
      </ScrollView>

      {/* Sticky bund-knap */}
      <View style={[ss.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          style={[ss.cta, loading && ss.ctaDisabled]}
          onPress={handleStart}
          disabled={loading}
          activeOpacity={0.9}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={ss.ctaText}>Kom i gang</Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </>
          )}
        </TouchableOpacity>

        <View style={ss.stripeFooter}>
          <Ionicons name="lock-closed" size={11} color={C.sub} />
          <Text style={ss.stripeFooterText}>Sikret og drevet af Stripe</Text>
        </View>
      </View>
    </View>
  );
}

const ss = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  topBar: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 1 },
    }),
  },

  scroll: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 14,
  },

  /* Hero */
  heroWrap: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 16,
  },
  heroIconOuter: {
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: C.primaryLight,
    borderWidth: 1.5,
    borderColor: C.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    ...Platform.select({
      ios: { shadowColor: C.primary, shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
      android: { elevation: 3 },
    }),
  },
  heroIconInner: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: "900",
    color: C.text,
    textAlign: "center",
    marginBottom: 10,
  },
  heroSub: {
    fontSize: 15,
    fontWeight: "600",
    color: C.sub,
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 300,
  },

  /* Card */
  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    gap: 12,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 2 },
    }),
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },
  timeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: C.primaryLight,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  timeBadgeText: {
    fontSize: 12,
    fontWeight: "800",
    color: C.primary,
  },

  /* Check rows */
  checkRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  checkIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  checkText: {
    flex: 1,
    minWidth: 0,
    paddingTop: 2,
  },
  checkTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: C.text,
  },
  checkSub: {
    fontSize: 12,
    fontWeight: "600",
    color: C.sub,
    marginTop: 2,
    lineHeight: 16,
  },

  /* Requirement rows */
  reqRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  reqIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: C.primaryLight,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  reqLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: C.text,
    paddingTop: 2,
  },
  reqDesc: {
    fontSize: 12,
    fontWeight: "600",
    color: C.sub,
    marginTop: 2,
    lineHeight: 16,
  },
  reqDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 2,
  },

  /* Note */
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: C.primaryLight,
    borderWidth: 1,
    borderColor: C.primaryBorder,
    borderRadius: 14,
    padding: 12,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    color: "#0B5FA5",
    lineHeight: 18,
  },

  /* Bottom bar */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.bg,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: C.border,
    gap: 10,
  },
  cta: {
    backgroundColor: C.primary,
    borderRadius: 18,
    paddingVertical: 17,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...Platform.select({
      ios: { shadowColor: C.primary, shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
      android: { elevation: 4 },
    }),
  },
  ctaDisabled: { opacity: 0.6 },
  ctaText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 17,
  },
  stripeFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  stripeFooterText: {
    fontSize: 12,
    fontWeight: "700",
    color: C.sub,
  },
});
