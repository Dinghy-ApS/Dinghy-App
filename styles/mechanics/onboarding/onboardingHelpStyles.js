// /styles/mechanics/onboarding/onboardingHelpStyles.js
import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  primary: "#0A84FF",
  blueSoft: "#EEF6FF",
  blueSoftBorder: "#D7E9FF",
};

const S = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 18 },

  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  cardTitle: { fontSize: 16, fontWeight: "900", color: C.text, marginBottom: 6 },
  cardSub: { color: C.muted, fontWeight: "700", lineHeight: 18 },

  divider: { height: 1, backgroundColor: "#F3F4F6", marginVertical: 14 },

  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    marginBottom: 6,
  },

  rowLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1, paddingRight: 10 },

  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 18,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  rowTitle: { fontSize: 15, fontWeight: "900", color: C.text },
  rowSub: { marginTop: 2, color: C.muted, fontWeight: "700", lineHeight: 18 },

  tipCard: {
    marginTop: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 14,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.04,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 1 },
      default: {},
    }),
  },

  tipIcon: {
    width: 44,
    height: 44,
    borderRadius: 18,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  tipEmoji: { fontSize: 18 },

  tipTitle: { fontWeight: "900", color: C.text, marginBottom: 2 },
  tipText: { color: C.muted, fontWeight: "700", lineHeight: 18 },

  secondaryBtn: { alignItems: "center", paddingVertical: 14, marginTop: 10 },
  secondaryBtnText: { color: C.primary, fontWeight: "900" },

  // Small “exports” for the screen to use colors without re-importing C
  __C: C,
});

export default S;
