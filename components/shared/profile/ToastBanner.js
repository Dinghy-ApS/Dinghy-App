// components/shared/profile/ToastBanner.js
// Dinghy-branded toast-banner — vises øverst på skærmen.
// Standalone: ingen ekstern style-afhængighed.
//
// Brug:
//   <ToastBanner visible={toast.visible} type={toast.type} message={toast.message} onHide={() => setToast(t => ({...t, visible: false}))} />
//
// type: "success" | "error" | "info" | "warning"
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Text,
  View,
  StyleSheet,
  Platform,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// Nautiske ikoner pr. type
const TYPES = {
  success: {
    bg:     "#ECFDF5",
    border: "#6EE7B7",
    text:   "#065F46",
    icon:   "checkmark-circle",
    color:  "#16A34A",
  },
  error: {
    bg:     "#FEF2F2",
    border: "#FECACA",
    text:   "#991B1B",
    icon:   "alert-circle",
    color:  "#DC2626",
  },
  info: {
    bg:     "#EFF6FF",
    border: "#BFDBFE",
    text:   "#1E40AF",
    icon:   "compass-outline",
    color:  "#2563EB",
  },
  warning: {
    bg:     "#FFFBEB",
    border: "#FDE68A",
    text:   "#92400E",
    icon:   "flag-outline",
    color:  "#D97706",
  },
};

export default function ToastBanner({ visible, type = "success", message, onHide }) {
  const insets = useSafeAreaInsets();
  const y      = useRef(new Animated.Value(-120)).current;
  const op     = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      y.setValue(-120);
      op.setValue(0);
      return;
    }

    // Slide ind med spring
    Animated.parallel([
      Animated.spring(y,  { toValue: 0, useNativeDriver: true, tension: 130, friction: 10 }),
      Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();

    // Auto-dismiss efter 3s
    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(y,  { toValue: -120, duration: 240, useNativeDriver: true }),
        Animated.timing(op, { toValue: 0,    duration: 240, useNativeDriver: true }),
      ]).start(() => onHide?.());
    }, 3000);

    return () => clearTimeout(t);
  }, [visible, y, op, onHide]);

  if (!visible) return null;

  const def = TYPES[type] || TYPES.info;

  return (
    <Animated.View
      style={[
        ss.wrapper,
        { top: insets.top + 8, transform: [{ translateY: y }], opacity: op },
      ]}
      pointerEvents="none"
    >
      <View style={[ss.toast, { backgroundColor: def.bg, borderColor: def.border }]}>
        {/* Dinghy-logo */}
        <Image
          source={require("../../../assets/Dinghy-logo1.png")}
          style={ss.logoMark}
          resizeMode="contain"
        />

        <View style={ss.divider} />

        {/* Nautisk type-ikon */}
        <Ionicons name={def.icon} size={19} color={def.color} style={ss.typeIcon} />

        {/* Besked */}
        <Text style={[ss.text, { color: def.text }]} numberOfLines={2}>
          {message}
        </Text>
      </View>

      {/* Tynd farvet streg i bunden */}
      <View style={[ss.bottomLine, { backgroundColor: def.color }]} />
    </Animated.View>
  );
}

const ss = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 9999,
  },

  toast: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    paddingVertical: 13,
    paddingHorizontal: 14,
    gap: 10,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.13,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 7 },
      },
      android: { elevation: 9 },
    }),
  },

  // Tyk streg i bunden som accent
  bottomLine: {
    height: 3,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    opacity: 0.7,
  },

  logoMark: {
    width: 44,
    height: 16,
    opacity: 0.65,
  },

  divider: {
    width: 1,
    height: 20,
    backgroundColor: "rgba(0,0,0,0.12)",
    borderRadius: 1,
  },

  typeIcon: {
    flexShrink: 0,
  },

  text: {
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    letterSpacing: 0.1,
  },
});
