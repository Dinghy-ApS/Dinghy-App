// components/shared/RealtimeStatusBanner.js
//
// Non-intrusive top banner that screens can show when a Supabase Realtime
// channel disconnects. Screens pass `visible` and optionally `onRetry`.
//
// Usage:
//   <RealtimeStatusBanner visible={isDisconnected} onRetry={reconnect} />
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function RealtimeStatusBanner({ visible, onRetry, message }) {
  if (!visible) return null;

  return (
    <View style={ss.banner}>
      <Ionicons name="cloud-offline-outline" size={15} color="#92400E" />
      <Text style={ss.text} numberOfLines={1}>
        {message ?? "Forbindelsen blev afbrudt — forsøger igen..."}
      </Text>
      {!!onRetry && (
        <TouchableOpacity onPress={onRetry} activeOpacity={0.8} style={ss.retryBtn}>
          <Text style={ss.retryText}>Genopret</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const ss = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEF3C7",
    borderBottomWidth: 1,
    borderBottomColor: "#FDE68A",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  text: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#92400E",
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "#F59E0B",
  },
  retryText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#fff",
  },
});
