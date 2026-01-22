// styles/mechanics/requests/chooseWorkStyles.js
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
  shadow: "rgba(0,0,0,0.12)",
};

export default StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },

  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 10 : 6,
    paddingBottom: 10,
  },

  subtitle: { color: C.primary, fontWeight: "900", marginBottom: 4 },
  title: { fontSize: 22, fontWeight: "900", marginBottom: 10, color: C.text },

  /* Search */
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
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
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  listContent: { paddingHorizontal: 16, paddingTop: 6 },

  /* Category card */
  categoryCard: {
    backgroundColor: "#fff",
    borderRadius: 18,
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
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  categoryTitle: { fontSize: 16, fontWeight: "900", color: C.text },
  categorySub: { marginTop: 2, color: C.sub, fontWeight: "700" },

  categoryRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  categoryCount: { color: C.sub, fontWeight: "800" },

  categoryActions: { marginTop: 10, marginBottom: 6, flexDirection: "row" },

  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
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
    paddingHorizontal: 10,
    borderRadius: 14,
    marginBottom: 8,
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

  /* Bottom bar (sticky) */
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },

  selectedInfo: { textAlign: "center", color: C.sub, fontWeight: "800", marginBottom: 8 },

  doneButton: {
    paddingVertical: 14,
    borderRadius: 16,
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

  // tokens
  _primary: { color: C.primary },
  _muted: { color: C.sub },
});