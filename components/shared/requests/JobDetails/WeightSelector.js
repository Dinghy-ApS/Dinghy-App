import React, { useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import Slider from "@react-native-community/slider";

const PRESETS = {
  balanced: { label: "Balanceret", weights: { rating: 50, price: 30, distance: 20 } },
  cheapest: { label: "Billigst", weights: { rating: 20, price: 60, distance: 20 } },
  rated: { label: "Bedst rated", weights: { rating: 70, price: 15, distance: 15 } },
  closest: { label: "Tættest", weights: { rating: 20, price: 20, distance: 60 } },
};

function normalize(w) {
  const r = Math.max(0, Number(w?.rating ?? 0));
  const p = Math.max(0, Number(w?.price ?? 0));
  const d = Math.max(0, Number(w?.distance ?? 0));
  const sum = r + p + d;
  if (sum <= 0) return PRESETS.balanced.weights;
  return {
    rating: Math.round((r / sum) * 100),
    price: Math.round((p / sum) * 100),
    distance: Math.max(0, 100 - Math.round((r / sum) * 100) - Math.round((p / sum) * 100)),
  };
}

export default function WeightSelector({
  value,
  onChange,
  onPresetChange,
  activePreset = "balanced",
  disabled = false,
}) {
  const weights = useMemo(() => normalize(value), [value]);

  const setOne = (key, nextVal) => {
    const n = Math.max(0, Math.min(100, Math.round(Number(nextVal) || 0)));
    const restKeys = ["rating", "price", "distance"].filter((k) => k !== key);
    const restSum = restKeys.reduce((acc, k) => acc + Math.max(1, weights[k]), 0);
    const remaining = Math.max(0, 100 - n);

    const next = { ...weights, [key]: n };
    restKeys.forEach((k) => {
      next[k] = Math.round((Math.max(1, weights[k]) / restSum) * remaining);
    });

    const fixedSum = next.rating + next.price + next.distance;
    if (fixedSum !== 100) {
      next[restKeys[0]] = Math.max(0, next[restKeys[0]] + (100 - fixedSum));
    }
    onChange?.(next);
    onPresetChange?.(null);
  };

  return (
    <View style={S.wrap}>
      <Text style={S.title}>Prioritering</Text>

      <View style={S.presetRow}>
        {Object.entries(PRESETS).map(([id, p]) => {
          const active = activePreset === id;
          return (
            <TouchableOpacity
              key={id}
              style={[S.pill, active && S.pillOn]}
              onPress={() => {
                onChange?.(p.weights);
                onPresetChange?.(id);
              }}
              disabled={disabled}
              activeOpacity={0.85}
            >
              <Text style={[S.pillText, active && S.pillTextOn]}>{p.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={S.sliderBlock}>
        <Text style={S.label}>Rating: {weights.rating}%</Text>
        <Slider
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={weights.rating}
          onValueChange={(v) => setOne("rating", v)}
          minimumTrackTintColor="#0A84FF"
          maximumTrackTintColor="#D1D5DB"
          thumbTintColor="#0A84FF"
          disabled={disabled}
        />
      </View>

      <View style={S.sliderBlock}>
        <Text style={S.label}>Pris: {weights.price}%</Text>
        <Slider
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={weights.price}
          onValueChange={(v) => setOne("price", v)}
          minimumTrackTintColor="#0A84FF"
          maximumTrackTintColor="#D1D5DB"
          thumbTintColor="#0A84FF"
          disabled={disabled}
        />
      </View>

      <View style={S.sliderBlock}>
        <Text style={S.label}>Afstand: {weights.distance}%</Text>
        <Slider
          minimumValue={0}
          maximumValue={100}
          step={1}
          value={weights.distance}
          onValueChange={(v) => setOne("distance", v)}
          minimumTrackTintColor="#0A84FF"
          maximumTrackTintColor="#D1D5DB"
          thumbTintColor="#0A84FF"
          disabled={disabled}
        />
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  wrap: {
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#F8FBFF",
    borderRadius: 14,
    padding: 10,
    marginTop: 10,
  },
  title: { fontWeight: "900", color: "#0F172A", marginBottom: 8 },
  presetRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#fff",
  },
  pillOn: { borderColor: "#BFDBFE", backgroundColor: "#EFF6FF" },
  pillText: { fontWeight: "800", color: "#374151", fontSize: 12 },
  pillTextOn: { color: "#0A84FF" },
  sliderBlock: { marginTop: 8 },
  label: { fontWeight: "800", color: "#374151", fontSize: 12 },
});

