// components/shared/ErrorBoundary.js
import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import * as Sentry from "@sentry/react-native";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    Sentry.captureException(error, { extra: { componentStack: info.componentStack } });
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <View style={ss.screen}>
        <Text style={ss.emoji}>⚠️</Text>
        <Text style={ss.title}>Noget gik galt</Text>
        <Text style={ss.body}>
          Der opstod en uventet fejl. Vores team er notificeret. Prøv at genstarte appen.
        </Text>
        <TouchableOpacity
          style={ss.btn}
          activeOpacity={0.85}
          onPress={() => this.setState({ hasError: false })}
        >
          <Text style={ss.btnText}>Prøv igen</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const ss = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F5F8FB",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  emoji: { fontSize: 48, marginBottom: 16 },
  title: { fontSize: 22, fontWeight: "900", color: "#0F172A", marginBottom: 10 },
  body: {
    fontSize: 15,
    color: "#475569",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 28,
  },
  btn: {
    backgroundColor: "#0A84FF",
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 32,
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
