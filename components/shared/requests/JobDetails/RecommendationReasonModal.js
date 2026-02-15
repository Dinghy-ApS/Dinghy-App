import React from "react";
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function RecommendationReasonModal({
  visible,
  onClose,
  explanation,
  rank = null,
  total = null,
}) {
  if (!visible) return null;

  const b = explanation?.breakdown || {};
  const score = Number(explanation?.score || 0);

  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      <View style={S.backdrop}>
        <View style={S.sheet}>
          <View style={S.header}>
            <Text style={S.title}>Hvorfor anbefalet?</Text>
            <TouchableOpacity onPress={onClose} style={S.closeBtn} activeOpacity={0.85}>
              <Ionicons name="close" size={18} color="#0F172A" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
            <View style={S.scoreCard}>
              <Text style={S.scoreLabel}>Samlet score</Text>
              <Text style={S.scoreValue}>{score.toFixed(1)} / 100</Text>
              {rank != null && total != null ? (
                <Text style={S.rankText}>Rang #{rank} af {total}</Text>
              ) : null}
            </View>

            <View style={S.block}>
              <Text style={S.blockTitle}>Breakdown</Text>
              <Row label="Rating-score" value={`${Number(b.ratingScore || 0).toFixed(1)}%`} pts={b.ratingPoints} />
              <Row label="Pris-score" value={`${Number(b.priceScore || 0).toFixed(1)}%`} pts={b.pricePoints} />
              <Row label="Afstand-score" value={`${Number(b.distanceScore || 0).toFixed(1)}%`} pts={b.distancePoints} />
            </View>

            {!!explanation?.explanation ? (
              <View style={S.block}>
                <Text style={S.blockTitle}>Forklaring</Text>
                <Text style={S.text}>{explanation.explanation}</Text>
              </View>
            ) : null}

            {Array.isArray(explanation?.reasons) && explanation.reasons.length > 0 ? (
              <View style={S.block}>
                <Text style={S.blockTitle}>Styrker</Text>
                {explanation.reasons.map((t, idx) => (
                  <Text key={`${idx}-${t}`} style={S.listText}>• {t}</Text>
                ))}
              </View>
            ) : null}

            {Array.isArray(explanation?.tradeOffs) && explanation.tradeOffs.length > 0 ? (
              <View style={S.block}>
                <Text style={S.blockTitle}>Trade-offs</Text>
                {explanation.tradeOffs.map((t, idx) => (
                  <Text key={`${idx}-${t}`} style={S.listText}>• {t}</Text>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value, pts }) {
  return (
    <View style={S.row}>
      <Text style={S.rowLabel}>{label}</Text>
      <Text style={S.rowValue}>
        {value} {pts != null ? `(${Number(pts).toFixed(1)} pts)` : ""}
      </Text>
    </View>
  );
}

const S = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 12,
    maxHeight: "78%",
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  title: { fontSize: 18, fontWeight: "900", color: "#0F172A" },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  scoreCard: {
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 14,
    padding: 12,
  },
  scoreLabel: { fontWeight: "700", color: "#1F2937" },
  scoreValue: { marginTop: 2, fontSize: 24, fontWeight: "900", color: "#0A84FF" },
  rankText: { marginTop: 4, color: "#475569", fontWeight: "700" },
  block: { marginTop: 12, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 10 },
  blockTitle: { fontWeight: "900", color: "#0F172A", marginBottom: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 8 },
  rowLabel: { color: "#334155", fontWeight: "700", flex: 1 },
  rowValue: { color: "#0F172A", fontWeight: "900", textAlign: "right" },
  text: { color: "#374151", lineHeight: 20, fontWeight: "700" },
  listText: { color: "#374151", lineHeight: 20, fontWeight: "700", marginBottom: 4 },
});
