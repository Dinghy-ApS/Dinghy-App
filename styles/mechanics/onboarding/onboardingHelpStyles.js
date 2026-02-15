import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  border: "rgba(15, 23, 42, 0.08)",
  text: "#0F172A",
  muted: "#64748B",
  primary: "#0A84FF",
  primarySoft: "#EEF6FF",
  primarySoftBorder: "#D7E9FF",
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
  },

  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 14,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  cardTitle: { fontSize: 18, fontWeight: "900", color: C.text },
  cardSub: { marginTop: 6, color: C.muted, fontWeight: "700", lineHeight: 19 },
  divider: { marginTop: 12, marginBottom: 12, height: 1, backgroundColor: C.border },

  row: {
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, paddingRight: 10 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
  },
  rowTitle: { color: C.text, fontWeight: "900", fontSize: 15 },
  rowSub: { color: C.muted, fontWeight: "700", marginTop: 2, lineHeight: 18 },

  tipCard: {
    marginTop: 12,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
    backgroundColor: C.primarySoft,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  tipIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
  },
  tipTitle: { fontSize: 14, fontWeight: "900", color: C.text, marginTop: 2 },
  tipText: { marginTop: 4, color: C.muted, fontWeight: "700", lineHeight: 18 },

  secondaryBtn: { alignItems: "center", paddingVertical: 14, marginTop: 14 },
  secondaryBtnText: { color: C.primary, fontWeight: "900", fontSize: 15 },

  iconColor: { color: C.primary },
  chevronColor: { color: C.muted },
});

export default styles;
