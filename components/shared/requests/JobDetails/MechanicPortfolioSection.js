import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import RequestImage from "../RequestImage";

function fmtDate(v) {
  if (!v) return "—";
  try {
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("da-DK");
  } catch {
    return "—";
  }
}

function DKK(n) {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return "—";
  return new Intl.NumberFormat("da-DK", {
    style: "currency",
    currency: "DKK",
    maximumFractionDigits: 0,
  }).format(x);
}

export default function MechanicPortfolioSection({ items = [], loading = false, onSeeAll }) {
  return (
    <View style={S.wrap}>
      <View style={S.header}>
        <Text style={S.title}>Tidligere opgaver</Text>
        <TouchableOpacity onPress={onSeeAll} activeOpacity={0.85}>
          <Text style={S.link}>Se alle</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <Text style={S.empty}>Henter portfolio…</Text>
      ) : items.length === 0 ? (
        <Text style={S.empty}>Ingen offentlige opgaver endnu.</Text>
      ) : (
        items.map((it) => (
          <View key={String(it.id)} style={S.card}>
            <View style={S.thumbWrap}>
              <RequestImage
                value={it?.image_url || it?.media?.[0]?.path || null}
                imageStyle={S.thumb}
                placeholderStyle={S.thumbPlaceholder}
                placeholderText="HarborHub"
              />
            </View>

            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={S.cardTitle} numberOfLines={1}>
                {it?.title || "Serviceopgave"}
              </Text>
              <Text style={S.meta} numberOfLines={1}>
                {it?.category || "Service"} • {fmtDate(it?.completed_at)}
              </Text>
              {!!it?.boat_type ? (
                <Text style={S.meta} numberOfLines={1}>
                  Bådtype: {it.boat_type}
                </Text>
              ) : null}
              {!!it?.description && (
                <Text style={S.desc} numberOfLines={2}>
                  {it.description}
                </Text>
              )}
              <View style={S.metaRow}>
                <Ionicons name="cash-outline" size={14} color="#64748B" />
                <Text style={S.meta}>{DKK(it?.price_min)}</Text>
              </View>
            </View>
          </View>
        ))
      )}
    </View>
  );
}

const S = StyleSheet.create({
  wrap: { marginTop: 14, borderWidth: 1, borderColor: "#D2DBE4", borderRadius: 16, padding: 12, backgroundColor: "#fff" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  title: { fontWeight: "900", color: "#0F172A", fontSize: 16 },
  link: { color: "#0A84FF", fontWeight: "900" },
  empty: { color: "#64748B", fontWeight: "700", paddingVertical: 8 },
  card: {
    flexDirection: "row",
    gap: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 8,
    marginTop: 8,
  },
  thumbWrap: { width: 68, height: 68, borderRadius: 10, overflow: "hidden" },
  thumb: { width: "100%", height: "100%" },
  thumbPlaceholder: { width: "100%", height: "100%", backgroundColor: "#EEF2F7" },
  cardTitle: { color: "#0F172A", fontWeight: "900" },
  meta: { color: "#64748B", fontWeight: "700", fontSize: 12 },
  desc: { marginTop: 4, color: "#334155", fontWeight: "700", fontSize: 12, lineHeight: 17 },
  metaRow: { marginTop: 6, flexDirection: "row", alignItems: "center", gap: 4 },
});
