// components/shared/boats/BoatDetails/BoatDetailsScreen.js
import React, { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  StatusBar,
} from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

import styles from "../../../../styles/shared/boats/boatDetailStyles";
import { getBoatById } from "../../../../services/boats";
import DinghyAlert from "../../../../services/DinghyAlert";
import BoatImage from "../BoatImage";
import ScreenLoader from "../../ScreenLoader";

/* ---------- helpers ---------- */
function formatDateTimeDa(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("da-DK", { dateStyle: "medium", timeStyle: "short" }).format(d);
  } catch {
    return "";
  }
}

function fmtNum(v, { suffix = "" } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "—";
  const txt = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 2 }).format(n);
  return suffix ? `${txt} ${suffix}` : txt;
}

function prettyType(t) {
  const raw = String(t || "").trim().toLowerCase();
  if (!raw) return "—";
  const map = {
    sailboat: "Sejlbåd",
    sail: "Sejlbåd",
    motorboat: "Motorbåd",
    motor: "Motorbåd",
    rib: "RIB",
    yacht: "Yacht",
  };
  return map[raw] || raw.charAt(0).toUpperCase() + raw.slice(1);
}

function Row({ label, value, first = false }) {
  return (
    <View style={[styles.row, first && styles.rowFirst]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={2}>
        {value ?? "—"}
      </Text>
    </View>
  );
}

function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function BoolPill({ value }) {
  if (value === true) {
    return (
      <View style={styles.pillYes}>
        <Text style={styles.pillTextYes}>Ja</Text>
      </View>
    );
  }
  if (value === false) {
    return (
      <View style={styles.pillNo}>
        <Text style={styles.pillTextNo}>Nej</Text>
      </View>
    );
  }
  return <Text style={styles.rowValue}>—</Text>;
}

export default function BoatDetailsScreen() {
  const navigation = useNavigation();
  const route = useRoute();

  const boatId = route?.params?.boatId || null;

  const [loading, setLoading] = useState(true);
  const [boat, setBoat] = useState(null);

  const title = useMemo(() => boat?.name || "Båd", [boat]);

  const subtitle = useMemo(() => {
    const parts = [];
    if (boat?.model) parts.push(String(boat.model));
    if (boat?.year) parts.push(String(boat.year));
    return parts.length ? parts.join(" • ") : "—";
  }, [boat]);

  const updatedLabel = useMemo(() => {
    const t = formatDateTimeDa(boat?.updated_at || boat?.created_at);
    return t ? `Sidst opdateret: ${t}` : "";
  }, [boat]);

  const load = useCallback(async () => {
    if (!boatId) {
      setBoat(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const b = await getBoatById(boatId);
      setBoat(b || null);
    } catch (e) {
      console.error("BoatDetails load error:", e);
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke hente båd.", { type: "danger" });
      setBoat(null);
    } finally {
      setLoading(false);
    }
  }, [boatId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onBack = useCallback(() => navigation.goBack(), [navigation]);

  if (loading) {
    return <ScreenLoader message="Henter båd…" />;
  }

  if (!boat) {
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundTitle}>Båd ikke fundet</Text>
        <Text style={styles.notFoundText}>Enten findes den ikke, eller du har ikke adgang.</Text>

        <TouchableOpacity onPress={onBack} style={styles.ctaBtn} activeOpacity={0.9}>
          <Text style={styles.ctaBtnText}>Tilbage</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar translucent barStyle="dark-content" backgroundColor="transparent" />

      {/* Top bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={styles.circleBtn} activeOpacity={0.9}>
          <Ionicons name="arrow-back" size={18} color={styles._iconText.color} />
        </TouchableOpacity>

        <Text style={styles.topTitle} numberOfLines={1}>
          {title}
        </Text>

        <View style={{ width: 42 }} />
      </View>

      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <BoatImage
            value={boat?.image_path}
            imageStyle={styles.heroImage}
            placeholderStyle={styles.heroImagePlaceholder}
            placeholderText="Intet bådbillede"
          />

          <View style={styles.heroRow}>
            {!boat?.image_path ? (
              <View style={styles.heroIcon}>
                <Ionicons name="boat-outline" size={26} color={styles._iconPrimary.color} />
              </View>
            ) : (
              <View style={styles.heroImageBadge}>
                <Ionicons name="images-outline" size={16} color={styles._iconPrimary.color} />
              </View>
            )}

            <View style={styles.heroText}>
              <Text style={styles.heroTitle} numberOfLines={2}>
                {boat.name || "Båd"}
              </Text>
              <Text style={styles.heroSub} numberOfLines={2}>
                {subtitle}
              </Text>
            </View>
          </View>

          <View style={styles.heroMetaRow}>
            <View style={styles.chip}>
              <Text style={styles.chipText}>{prettyType(boat.type)}</Text>
            </View>

            {!!updatedLabel && (
              <View style={styles.chip}>
                <Text style={styles.chipText}>{updatedLabel}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Grundinfo */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Grundinfo</Text>
            <Text style={styles.cardSub}>Overblik</Text>
          </View>

          <View style={styles.divider} />

          <Row first label="Navn" value={boat.name || "—"} />
          <Row label="Model" value={boat.model || "—"} />
          <Row label="Type" value={prettyType(boat.type)} />
          <Row label="Årgang" value={boat.year ?? "—"} />
        </View>

        {/* Mål & performance */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Mål & performance</Text>
            <Text style={styles.cardSub}>Nøgletal</Text>
          </View>

          <View style={styles.statsGrid}>
            <Stat label="Længde" value={fmtNum(boat.length, { suffix: "m" })} />
            <Stat label="Bredde" value={fmtNum(boat.width, { suffix: "m" })} />
            <Stat label="Dybgang" value={fmtNum(boat.draft, { suffix: "m" })} />
            <Stat label="Gns. hastighed" value={fmtNum(boat.avg_speed, { suffix: "kn" })} />
            <Stat label="Brændstofforbrug" value={fmtNum(boat.fuel_consumption, { suffix: "L/t" })} />
          </View>
        </View>

        {/* Præferencer */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Præferencer</Text>
            <Text style={styles.cardSub}>Havn & valg</Text>
          </View>

          <View style={styles.divider} />

          <View style={[styles.row, styles.rowFirst]}>
            <Text style={styles.rowLabel}>Gratis havn</Text>
            <BoolPill value={boat.free_harbor} />
          </View>

          <Row label="Foretrukken havn" value={boat.preferred_harbor || "—"} />
        </View>
      </ScrollView>
    </View>
  );
}
