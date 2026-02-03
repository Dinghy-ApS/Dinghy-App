import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",

  primary: "#0A84FF",
  blueSoft: "#EEF6FF",
  blueSoftBorder: "#D7E9FF",
};

export default StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },

  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },

  /* Search */
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: C.border,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 1 },
      default: {},
    }),
  },

  searchInput: {
    flex: 1,
    color: C.text,
    fontWeight: "700",
    fontSize: 14,
  },

  clearBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  clearBtnText: { color: C.text, fontWeight: "900" },

  /* Toolbar row (Udfold/Fold + Ryd alle) */
  toolbarRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },

  toolbarPill: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  toolbarPillPrimary: {
    backgroundColor: C.blueSoft,
    borderColor: C.blueSoftBorder,
  },

  toolbarPillText: { color: C.text, fontWeight: "900" },
  toolbarPillTextPrimary: { color: C.primary },

  /* List */
  listContent: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 170 },

  /* Category card */
  categoryCard: {
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: C.border,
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

  categoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  categoryLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingRight: 10,
  },

  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  iconEmoji: { fontSize: 18 },

  categoryTitle: { fontSize: 16, fontWeight: "900", color: C.text },
  categorySub: { marginTop: 2, color: C.sub, fontWeight: "700" },

  categoryRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  categoryCount: { color: C.sub, fontWeight: "900" },
  chevron: { color: C.sub, fontWeight: "900", fontSize: 18 },

  categoryActions: { marginTop: 10, marginBottom: 6, flexDirection: "row" },

  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: C.border,
  },
  smallBtnOn: { backgroundColor: C.blueSoft, borderColor: C.blueSoftBorder },
  smallBtnText: { color: "#374151", fontWeight: "900" },
  smallBtnTextOn: { color: C.primary },

  subCategoryBlock: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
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
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
  },
  subSmallBtnText: { color: C.primary, fontWeight: "900" },

  /* Leaves */
  leafRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    marginBottom: 10,
    borderWidth: 1,
  },
  leafRowOn: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" },
  leafRowOff: { backgroundColor: "#FFFFFF", borderColor: C.border },

  leafText: { color: C.text, fontWeight: "800" },

  checkPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  checkPillOn: { backgroundColor: C.primary, borderColor: C.primary },
  checkPillOff: { backgroundColor: "#fff", borderColor: C.border },

  checkIcon: { fontWeight: "900", fontSize: 16 },
  checkIconOn: { color: "#fff" },
  checkIconOff: { color: C.text },

  /* Bottom bar (sticky) */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },

  selectedInfo: {
    textAlign: "center",
    color: C.sub,
    fontWeight: "800",
    marginBottom: 8,
  },

  doneButton: {
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
    marginBottom: 10,
  },
  doneButtonEnabled: { backgroundColor: C.primary },
  doneButtonDisabled: { backgroundColor: "#9CA3AF" },
  doneButtonText: { color: "white", fontWeight: "900", fontSize: 16 },

  cancelButton: { alignItems: "center", paddingVertical: 10 },
  cancelButtonText: { color: C.primary, fontWeight: "900" },

  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { color: C.sub, marginTop: 6, fontWeight: "700" },

  /* Success overlay */
  successOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(17,24,39,0.35)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  successCard: {
    width: "100%",
    backgroundColor: "#fff",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: C.border,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 10 },
      },
      android: { elevation: 5 },
      default: {},
    }),
  },
  successIcon: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  successIconText: { fontSize: 22 },

  successTitle: { fontSize: 20, fontWeight: "900", color: C.text, marginBottom: 6 },
  successSub: { color: C.sub, fontWeight: "700", lineHeight: 20, marginBottom: 14 },

  successBtn: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 18,
    alignItems: "center",
  },
  successBtnText: { color: "#fff", fontWeight: "900", fontSize: 16 },

  successSecondary: { alignItems: "center", paddingVertical: 12 },
  successSecondaryText: { color: C.primary, fontWeight: "900" },
});
