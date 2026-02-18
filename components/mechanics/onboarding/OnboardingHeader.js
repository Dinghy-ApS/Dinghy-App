import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

export default function OnboardingHeader({
  step, // 0..total (0 = intro)
  total = 3,
  title,
  subtitle,
  onClose,
  onBack,
  helpText,
  onHelp,
}) {
  const showProgress = typeof step === "number" && step > 0;
  const showBack = typeof onBack === "function";

  return (
    <View style={S.wrap}>
      <View style={S.topRow}>
        <TouchableOpacity
          onPress={onBack || onClose}
          style={S.iconBtn}
          accessibilityLabel={showBack ? "Tilbage" : "Luk"}
        >
          <Text style={[S.icon, showBack && S.iconBack]}>{showBack ? "‹" : "✕"}</Text>
        </TouchableOpacity>

        {!!helpText && (
          <TouchableOpacity onPress={onHelp} style={S.helpPill} activeOpacity={0.85}>
            <Text style={S.helpText}>{helpText}</Text>
          </TouchableOpacity>
        )}
      </View>

      {showProgress && (
        <View style={S.progressWrap}>
          <Text style={S.stepText}>{`Trin ${step} af ${total}`}</Text>

          <View style={S.progressRow}>
            {Array.from({ length: total }).map((_, i) => {
              const active = i < step;
              return <View key={i} style={[S.progressSeg, active && S.progressSegOn]} />;
            })}
          </View>
        </View>
      )}

      {!!title && <Text style={S.title}>{title}</Text>}
      {!!subtitle && <Text style={S.subtitle}>{subtitle}</Text>}
    </View>
  );
}

const S = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 6 },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  icon: { fontSize: 18, fontWeight: "900", color: "#111827" },
  iconBack: { fontSize: 26, lineHeight: 28 },

  helpPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  helpText: { fontWeight: "900", color: "#111827" },

  progressWrap: { marginTop: 10 },
  stepText: { color: "#6B7280", fontWeight: "800", marginBottom: 8 },
  progressRow: { flexDirection: "row", gap: 8 },
  progressSeg: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
  },
  progressSegOn: { backgroundColor: "#0A84FF" },

  title: { marginTop: 14, fontSize: 26, fontWeight: "900", color: "#111827" },
  subtitle: { marginTop: 8, fontSize: 15, fontWeight: "700", color: "#6B7280", lineHeight: 20 },
});
