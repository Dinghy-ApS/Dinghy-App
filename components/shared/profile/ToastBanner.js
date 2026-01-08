// components/shared/profile/ToastBanner.js
import React, { useEffect, useRef } from "react";
import { Animated, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";

export default function ToastBanner({ visible, type = "success", message, onHide }) {
  const y = useRef(new Animated.Value(-20)).current;
  const op = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    Animated.parallel([
      Animated.timing(y, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();

    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(y, { toValue: -20, duration: 180, useNativeDriver: true }),
        Animated.timing(op, { toValue: 0, duration: 180, useNativeDriver: true }),
      ]).start(() => onHide?.());
    }, 2200);

    return () => clearTimeout(t);
  }, [visible, y, op, onHide]);

  if (!visible) return null;

  const isSuccess = type === "success";
  const bg = isSuccess ? "#E9F7EF" : "#FEE2E2";
  const border = isSuccess ? "#B7E4C7" : COLORS.dangerBorder;
  const ink = isSuccess ? "#0B6B3A" : COLORS.badgeBadText;
  const icon = isSuccess ? "check-circle" : "alert-triangle";

  return (
    <Animated.View style={[styles.toastWrap, { opacity: op, transform: [{ translateY: y }] }]}>
      <View style={[styles.toast, { backgroundColor: bg, borderColor: border }]}>
        <Feather name={icon} size={16} color={ink} />
        <Text style={[styles.toastText, { color: ink }]} numberOfLines={2}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}
