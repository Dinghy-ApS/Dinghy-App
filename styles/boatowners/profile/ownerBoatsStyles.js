// styles/boatowners/profile/ownerBoatsStyles.js
import { StyleSheet } from "react-native";

export const colors = {
  bg: "#F6F8FB",
  card: "#FFFFFF",
  border: "#E6EEF5",
  text: "#0f172a",
  muted: "#64748b",
  primary: "#0a84ff",
  danger: "#ef4444",
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: 16 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  muted: { marginTop: 8, color: colors.muted },

  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  title: { fontSize: 24, fontWeight: "900", color: colors.text },

  addBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addBtnPressed: { opacity: 0.9, transform: [{ scale: 0.997 }] },
  addBtnText: { color: "#fff", fontWeight: "900" },

  emptyCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 16,
  },
  emptyTitle: { fontSize: 16, fontWeight: "900", color: colors.text },
  emptyText: { marginTop: 6, color: colors.muted, lineHeight: 20 },

  primaryBtn: {
    marginTop: 14,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  primaryBtnPressed: { opacity: 0.9 },
  primaryBtnText: { color: "#fff", fontWeight: "900" },

  boatCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
  },
  boatCardPressed: { opacity: 0.96, transform: [{ scale: 0.998 }] },

  boatHeaderRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  boatHeaderTextWrap: { flex: 1, minWidth: 0 },

  boatThumb: {
    width: 72,
    height: 72,
    borderRadius: 14,
  },
  boatThumbPlaceholder: {
    width: 72,
    height: 72,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  boatTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  boatName: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: "900", color: colors.text },

  pill: {
    backgroundColor: "#EAF3FF",
    borderWidth: 1,
    borderColor: "#D6E6FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillText: { color: colors.primary, fontWeight: "900", fontSize: 12 },

  boatMeta: { marginTop: 8, color: colors.muted },

  actionsRow: { marginTop: 12, flexDirection: "row", gap: 10 },
  actionBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingVertical: 10,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  actionDanger: { borderColor: "#FCA5A5", backgroundColor: "#FFF5F5" },
  actionText: { fontWeight: "900", color: colors.primary },
});
