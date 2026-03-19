// styles/mechanics/requests/requestsfeed/providerJobTypesStyles.js
import { StyleSheet, Platform } from "react-native";

export const COLORS = {
  bg: "#F6FAFF",
  card: "#FFFFFF",
  text: "#0F172A",
  sub: "#475569",
  muted: "#6B7280",
  border: "#E5EAF5",
  primary: "#0A84FF",
  chipBg: "#E6F0FF",
};

const C = COLORS;

const ELEV = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 3 },
  default: { elevation: 3 },
});

export default StyleSheet.create({
  _primary: { color: C.primary },
  _muted: { color: C.muted },

  container: {
    flex: 1,
    backgroundColor: C.bg,
  },

  /* ---------- Loading ---------- */
  loadingContainer: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 16,
  },
  loadingText: {
    color: C.muted,
    fontWeight: "800",
  },

  /* ---------- Header ---------- */
  header: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
    backgroundColor: C.bg,
  },
  subtitle: {
    color: C.muted,
    fontWeight: "900",
    letterSpacing: 0.2,
    fontSize: 12,
    textTransform: "uppercase",
  },
  title: {
    marginTop: 4,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900",
    color: C.text,
  },

  /* ---------- Search ---------- */
  searchRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    ...ELEV,
  },
  searchInput: {
    flex: 1,
    color: C.text,
    fontWeight: "700",
    paddingVertical: 0,
  },
  clearBtn: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  /* ---------- List ---------- */
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
  },

  /* ---------- Category card ---------- */
  categoryCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    marginBottom: 12,
    overflow: "hidden",
    ...ELEV,
  },
  categoryHeader: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    paddingRight: 10,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: "#D6E6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  categoryTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },
  categorySub: {
    marginTop: 2,
    fontSize: 12.5,
    color: C.muted,
    fontWeight: "700",
  },
  categoryRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  categoryCount: {
    color: C.sub,
    fontWeight: "900",
  },

  expandedDivider: {
    height: 1,
    backgroundColor: C.border,
    marginHorizontal: 14,
  },
  categoryActions: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "flex-start",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  smallBtnOn: {
    backgroundColor: C.chipBg,
    borderColor: "#BBD7FF",
  },
  smallBtnText: {
    color: C.sub,
    fontWeight: "900",
    fontSize: 13,
  },
  smallBtnTextOn: {
    color: C.primary,
  },

  /* ---------- Subcategories ---------- */
  subCategoryBlock: {
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  subHeaderRow: {
    marginTop: 6,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  subHeader: {
    flex: 1,
    fontSize: 14,
    fontWeight: "900",
    color: C.text,
  },
  subSmallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#F1F5FF",
    borderWidth: 1,
    borderColor: "#D6E6FF",
  },
  subSmallBtnText: {
    fontWeight: "900",
    color: C.primary,
    fontSize: 12.5,
  },

  /* ---------- Leaf rows ---------- */
  leafRow: {
    marginBottom: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  leafRowOff: {
    backgroundColor: C.card,
    borderColor: C.border,
  },
  leafRowOn: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BBD7FF",
  },
  leafText: {
    flex: 1,
    paddingRight: 12,
    color: C.text,
    fontWeight: "800",
    fontSize: 14,
  },

  checkPill: {
    width: 34,
    height: 28,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  checkPillOff: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
  },
  checkPillOn: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },

  /* ---------- Bottom bar ---------- */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.10,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: -6 },
      },
      android: { elevation: 10 },
      default: { elevation: 10 },
    }),
  },
  selectedInfo: {
    color: C.muted,
    fontWeight: "900",
  },

  doneButton: {
    width: "100%",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  doneButtonEnabled: {
    backgroundColor: C.primary,
  },
  doneButtonDisabled: {
    backgroundColor: "#94A3B8",
  },
  doneButtonText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
  },

  cancelButton: {
    width: "100%",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#F8FAFC",
  },
  cancelButtonText: {
    color: C.text,
    fontWeight: "900",
    fontSize: 15,
  },
});
