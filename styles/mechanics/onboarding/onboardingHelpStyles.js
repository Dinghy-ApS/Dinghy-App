// styles/mechanics/requests/chooseWorkStyles.js
import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F3F4F6",
  surface: "#FFFFFF",
  border: "rgba(15, 23, 42, 0.08)",
  text: "#0F172A",
  muted: "#64748B",
  sub: "#334155",

  primary: "#0A84FF",
  primarySoft: "#EEF6FF",
  primarySoftBorder: "#D7E9FF",
};

export default StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },

  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
  },

  /* Loading */
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: C.muted, marginTop: 8, fontWeight: "700" },

  /* Search */
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 11 : 9,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
  },

  searchInput: {
    flex: 1,
    fontSize: 15,
    color: C.text,
    paddingVertical: 0,
    fontWeight: "700",
  },

  clearBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15, 23, 42, 0.04)",
  },

  /* Toolbar row */
  toolbarRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },

  toolbarPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },

  toolbarPillPrimary: {
    backgroundColor: C.primarySoft,
    borderColor: C.primarySoftBorder,
  },

  toolbarPillText: {
    fontWeight: "900",
    color: C.sub,
  },

  toolbarPillTextPrimary: {
    color: C.primary,
  },

  /* List */
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 160,
  },

  /* Category card */
  categoryCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: C.border,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  categoryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  categoryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    paddingRight: 10,
  },

  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
  },

  categoryTitle: { fontSize: 15, fontWeight: "900", color: C.text },
  categorySub: { marginTop: 2, color: C.muted, fontWeight: "700", fontSize: 12 },

  categoryRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  categoryCount: { color: C.muted, fontWeight: "900" },

  categoryActions: { marginTop: 10, marginBottom: 6, flexDirection: "row" },

  smallBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(15, 23, 42, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.06)",
  },
  smallBtnOn: {
    backgroundColor: C.primarySoft,
    borderColor: C.primarySoftBorder,
  },
  smallBtnText: { color: C.sub, fontWeight: "900" },
  smallBtnTextOn: { color: C.primary },

  subCategoryBlock: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(15, 23, 42, 0.06)",
  },
  subHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  subHeader: { fontWeight: "900", color: C.text },
  subSmallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(15, 23, 42, 0.04)",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.06)",
  },
  subSmallBtnText: { color: C.sub, fontWeight: "900", fontSize: 12 },

  /* Leaf rows */
  leafRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
  },
  leafRowOn: {
    backgroundColor: "rgba(10, 132, 255, 0.06)",
    borderColor: "rgba(10, 132, 255, 0.18)",
  },
  leafRowOff: { backgroundColor: "#FFFFFF", borderColor: "rgba(15, 23, 42, 0.08)" },
  leafText: { color: C.text, fontWeight: "700" },

  checkPill: {
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  checkPillOn: {
    backgroundColor: C.primarySoft,
    borderColor: C.primarySoftBorder,
  },
  checkPillOff: {
    backgroundColor: "rgba(15, 23, 42, 0.03)",
    borderColor: "rgba(15, 23, 42, 0.08)",
  },

  /* Bottom bar */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: Platform.OS === "ios" ? 24 : 14,
    backgroundColor: "rgba(243, 244, 246, 0.96)",
    borderTopWidth: 1,
    borderTopColor: "rgba(15, 23, 42, 0.08)",
  },

  bottomLeft: { alignItems: "center", marginBottom: 10 },
  selectedInfo: { textAlign: "center", color: C.muted, fontWeight: "900" },

  doneButton: {
    flexDirection: "row",
    gap: 10,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  doneButtonEnabled: { backgroundColor: C.primary },
  doneButtonDisabled: { backgroundColor: "rgba(148, 163, 184, 1)" },
  doneButtonText: { color: "white", fontWeight: "900", fontSize: 16 },

  cancelButton: { alignItems: "center", paddingVertical: 10, marginBottom: 8 },
  cancelButtonText: { color: C.sub, fontWeight: "800" },

  /* Success overlay */
  successOverlay: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },

  successCard: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.10)",
  },

  successIcon: {
    width: 44,
    height: 44,
    borderRadius: 18,
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
    alignSelf: "center",
  },

  successTitle: { textAlign: "center", fontWeight: "900", fontSize: 18, color: C.text },
  successSub: {
    textAlign: "center",
    marginTop: 6,
    color: C.muted,
    fontWeight: "700",
    lineHeight: 18,
    marginBottom: 14,
  },

  successBtn: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  successBtnText: { color: "#fff", fontWeight: "900", fontSize: 15 },

  successSecondary: { alignItems: "center", paddingVertical: 12 },
  successSecondaryText: { color: C.primary, fontWeight: "900" },
});