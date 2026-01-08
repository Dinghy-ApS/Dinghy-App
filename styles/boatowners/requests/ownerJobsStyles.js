// styles/boatowners/requests/ownerJobsStyles.js
import { StyleSheet } from "react-native";

const C = {
  bg: "#F7F8FB",
  surface: "#FFFFFF",
  border: "#E6EAF0",
  text: "#0B1220",
  muted: "#64748b",

  primary: "#0a84ff",
  success: "#10B981",
  darkText: "#111827",
};

export default StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg, padding: 16, paddingBottom: 0 },

  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.bg },
  loaderText: { marginTop: 8, color: C.muted },

  title: {
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.3,
    color: C.text,
    marginBottom: 12,
  },

  segment: {
    flexDirection: "row",
    backgroundColor: "#EEF2F7",
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
  },
  segmentBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  segmentBtnActive: { backgroundColor: "#FFFFFF" },
  segmentText: { fontWeight: "800", color: C.muted },
  segmentTextActive: { color: C.text },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
    marginTop: 6,
    marginBottom: 10,
  },

  emptyCard: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    paddingVertical: 22,
    paddingHorizontal: 18,
    backgroundColor: C.surface,
    alignItems: "center",
    gap: 10,
  },
  emptyText: { color: C.muted, textAlign: "center", fontWeight: "700" },

  card: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 14,
    backgroundColor: C.surface,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },

  cardHeader: { flexDirection: "row", alignItems: "center", marginBottom: 8 },

  serviceIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },

  cardTitle: { flex: 1, fontWeight: "900", fontSize: 15, color: C.text },

  cardDesc: { color: C.muted, marginTop: 2, fontSize: 14, lineHeight: 20 },

  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
  },
  metaLeft: { flexDirection: "row", alignItems: "center" },
  metaLabel: { color: C.muted, fontSize: 12, fontWeight: "800", marginLeft: 8 },
  metaValue: { color: "#111827", fontSize: 13, fontWeight: "800", maxWidth: "70%" },

  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    marginLeft: 10,
  },
  chipDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  chipText: { fontSize: 11, fontWeight: "900", textTransform: "uppercase", color: "#111827" },

  chip_open: { borderColor: "#BFDBFE", backgroundColor: "#EFF6FF" },
  chip_assigned: { borderColor: "#FDE68A", backgroundColor: "#FEF3C7" },
  chip_in_progress: { borderColor: "#FCD34D", backgroundColor: "#FEF3C7" },
  chip_completed: { borderColor: "#D1FAE5", backgroundColor: "#ECFDF5" },
  chip_paid: { borderColor: "#A7F3D0", backgroundColor: "#ECFDF5" },
  chip_reviewed: { borderColor: "#E9D5FF", backgroundColor: "#F5F3FF" },
  chip_unknown: { borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" },

  chipDot_open: { backgroundColor: "#3B82F6" },
  chipDot_assigned: { backgroundColor: "#F59E0B" },
  chipDot_in_progress: { backgroundColor: "#F59E0B" },
  chipDot_completed: { backgroundColor: "#10B981" },
  chipDot_paid: { backgroundColor: "#10B981" },
  chipDot_reviewed: { backgroundColor: "#8B5CF6" },
  chipDot_unknown: { backgroundColor: "#9CA3AF" },

  actionsRow: { flexDirection: "row", marginTop: 12, gap: 10 },

  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  btnDark: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    borderColor: "#D1D5DB",
    borderWidth: 1,
  },
  btnDarkText: { color: C.darkText, fontWeight: "900" },

  btnPrimary: {
    flex: 1,
    backgroundColor: C.primary,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  btnPrimaryLarge: {
    marginTop: 12,
    backgroundColor: C.primary,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
  },
  btnPrimaryText: { color: "#FFFFFF", fontWeight: "900" },

  btnSuccess: {
    marginTop: 10,
    backgroundColor: C.success,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: "center",
  },
  btnSuccessText: { color: "#FFFFFF", fontWeight: "900" },

  itemSeparator: { height: 12 },
  listContent: { paddingBottom: 110 },

  // “pseudo tokens” til icon farver (så du ikke hardcoder farver i JS)
  _iconMuted: { color: C.muted },
  _iconPrimary: { color: C.primary },
  _iconOnPrimary: { color: "#FFFFFF" },
  _iconOnDark: { color: C.darkText },
});