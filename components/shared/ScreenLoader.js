// components/shared/ScreenLoader.js
// Dinghy-branded fuldskærms-loader med båd-bobbing og bølgeanimation.
// Brug: <ScreenLoader message="Henter jobs…" />
import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  Animated,
  StyleSheet,
  Platform,
  Image,
} from "react-native";

const PRIMARY   = "#0A84FF";
const PRIMARY_L = "#EEF6FF";
const PRIMARY_B = "#C7E0FF";
const BG        = "#F0F6FF";
const NAVY      = "#0D2545";

export default function ScreenLoader({ message = "Sejler afsted\u2026" }) {
  const bob   = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  // 5 bølgebarer – staggeret fase
  const w1 = useRef(new Animated.Value(0)).current;
  const w2 = useRef(new Animated.Value(0)).current;
  const w3 = useRef(new Animated.Value(0)).current;
  const w4 = useRef(new Animated.Value(0)).current;
  const w5 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Båd-bobbing op/ned
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob,   { toValue: -10, duration: 800, useNativeDriver: true }),
        Animated.timing(bob,   { toValue:   0, duration: 800, useNativeDriver: true }),
      ])
    );
    // Pulserende vandring
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.16, duration: 1000, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,    duration: 1000, useNativeDriver: true }),
      ])
    );
    bobLoop.start();
    pulseLoop.start();

    // Staggerede bølger med forskudt start
    const waves = [w1, w2, w3, w4, w5];
    const delays = [0, 110, 220, 330, 440];
    const waveLoops = [];

    const timers = delays.map((delay, i) =>
      setTimeout(() => {
        const loop = Animated.loop(
          Animated.sequence([
            Animated.timing(waves[i], { toValue: -9, duration: 380, useNativeDriver: true }),
            Animated.timing(waves[i], { toValue:  0, duration: 380, useNativeDriver: true }),
          ])
        );
        loop.start();
        waveLoops.push(loop);
      }, delay)
    );

    return () => {
      bobLoop.stop();
      pulseLoop.stop();
      timers.forEach(clearTimeout);
      waveLoops.forEach((l) => l.stop());
    };
  }, [bob, pulse, w1, w2, w3, w4, w5]);

  return (
    <View style={ss.screen}>
      {/* Pulserende vandring bag ikon */}
      <Animated.View style={[ss.ring, { transform: [{ scale: pulse }] }]} />

      {/* Båd-ikon der bobber */}
      <Animated.View style={[ss.iconWrap, { transform: [{ translateY: bob }] }]}>
        <View style={ss.iconInner}>
          <Image
            source={require("../../assets/Dinghy-logo1.png")}
            style={ss.logoMini}
            resizeMode="contain"
          />
        </View>
      </Animated.View>

      {/* Tekst */}
      <Text style={ss.text}>{message}</Text>

      {/* Bølgebarer */}
      <View style={ss.waveRow}>
        {[w1, w2, w3, w4, w5].map((anim, i) => (
          <Animated.View
            key={i}
            style={[ss.waveBar, { transform: [{ translateY: anim }] }]}
          />
        ))}
      </View>
    </View>
  );
}

const ss = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
  },

  // Pulserende ring i baggrunden
  ring: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: PRIMARY_L,
    borderWidth: 1.5,
    borderColor: PRIMARY_B,
    top: "50%",
    marginTop: -150,
  },

  iconWrap: {
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY,
        shadowOpacity: 0.25,
        shadowRadius: 22,
        shadowOffset: { width: 0, height: 10 },
      },
      android: { elevation: 8 },
    }),
  },

  iconInner: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: PRIMARY_L,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  logoMini: {
    width: 54,
    height: 34,
  },

  text: {
    fontSize: 14,
    fontWeight: "700",
    color: NAVY,
    letterSpacing: 0.4,
    marginBottom: 22,
    opacity: 0.65,
  },

  // Bølgerække
  waveRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 7,
    height: 22,
  },
  waveBar: {
    width: 7,
    height: 18,
    borderRadius: 4,
    backgroundColor: PRIMARY_B,
  },
});
