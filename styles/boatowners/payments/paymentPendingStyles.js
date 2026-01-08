// styles/boatowners/payments/ownerCheckoutStyles.js
import { StyleSheet } from "react-native";

const colors = {
  bg: "#ffffff",
  border: "#E5E7EB",
  text: "#0f172a",
  muted: "#6B7280",
  primary: "#0A84FF",
  dark: "#111827",
  errorBg: "#FEF2F2",
  errorBorder: "#FCA5A5",
  errorText: "#991B1B",
  pillBg: "#F1F5F9",
  successBg: "#ECFDF5",
  successBorder: "#6EE7B7",
  successText: "#065F46",
};

export default StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
    backgroundColor: colors.bg,
  },

  title: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
  },

  subtitle: {
    marginTop: 8,
    color: colors.muted,
    lineHeight: 20,
  },

  card: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 16,
    backgroundColor: colors.bg,
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },

  meta: {
    marginTop: 6,
    color: colors.muted,
    fontSize: 12,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    backgroundColor: colors.bg,
  },

  centerInline: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    gap: 8,
  },

  muted: {
    color: colors.muted,
  },

  errorBox: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    borderRadius: 8,
    padding: 12,
  },
  errorTitle: { color: colors.errorText, fontWeight: "700", marginBottom: 4 },
  errorText: { color: colors.errorText },

  successBox: {
    backgroundColor: colors.successBg,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: 8,
    padding: 12,
  },
  successTitle: { color: colors.successText, fontWeight: "800", marginBottom: 4 },
  successText: { color: colors.successText },

  pill: {
    alignSelf: "flex-start",
    backgroundColor: colors.pillBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 10,
  },
  pillText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },

  primaryBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "700" },

  secondaryBtn: {
    backgroundColor: colors.dark,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  secondaryBtnText: { color: "#fff", fontWeight: "600" },

  btnDisabled: { opacity: 0.7 },
});
