// components/shared/ScreenLoader.js
// Delt loader-komponent brugt på tværs af hele appen.
// Brug: <ScreenLoader message="Henter jobs…" />
import React, { useEffect, useRef } from "react";
import { View, Text, ActivityIndicator, Animated, StyleSheet, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const PRIMARY = "#0A84FF";
const BG = "#F3F4F6";

export default function ScreenLoader({ message = "Indlæser…" }) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.08,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  return (
    <View style={ss.screen}>
      {/* Pulserende ikon-badge */}
      <Animated.View style={[ss.iconOuter, { transform: [{ scale: pulse }] }]}>
        <View style={ss.iconInner}>
          <Ionicons name="compass" size={26} color={PRIMARY} />
        </View>
      </Animated.View>

      {/* Spinner */}
      <ActivityIndicator
        size="large"
        color={PRIMARY}
        style={ss.spinner}
      />

      {/* Tekst */}
      <Text style={ss.text}>{message}</Text>
    </View>
  );
}

const ss = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
    gap: 0,
  },
  iconOuter: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: "#EEF6FF",
    borderWidth: 1.5,
    borderColor: "#C7E0FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY,
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 3 },
    }),
  },
  iconInner: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: "#DBEAFE",
    alignItems: "center",
    justifyContent: "center",
  },
  spinner: {
    marginBottom: 14,
  },
  text: {
    fontSize: 14,
    fontWeight: "700",
    color: "#6B7280",
    letterSpacing: 0.1,
  },
});
