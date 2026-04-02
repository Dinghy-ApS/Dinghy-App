import { StyleSheet, Platform } from "react-native";

export const colors = {
  primary: "#0a84ff",
  bg: "#F5F8FB",
  text: "#0F172A",
  border: "#D2DBE4",
  white: "#FFFFFF",
  muted: "#64748B",
  chipBg: "#EFF6FF",
  chipBorder: "#BFDBFE",
  danger: "#EF4444",
  dangerBg: "#FFF1F2",
  dangerBorder: "#FECACA",
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: colors.bg,
  },
  centerText: { fontWeight: "900", color: colors.muted },

  /* Topbar */
  topBar: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.text,
    letterSpacing: 0.2,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.05,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  scrollContent: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 140 },

  /* Card */
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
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

  row: { flexDirection: "row", alignItems: "center", gap: 12 },

  avatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: colors.chipBg,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden", // ✅ vigtigt for billede
  },
  avatarImg: { width: "100%", height: "100%" }, // ✅ billede fylder rammen
  avatarText: { fontWeight: "900", color: colors.primary, fontSize: 16 },

  name: { fontWeight: "900", color: colors.text, fontSize: 16 },

  ratingRow: { marginTop: 5, flexDirection: "row", alignItems: "center", gap: 6 },
  ratingText: { fontWeight: "900", color: colors.muted },
  ratingSub: { fontWeight: "800", color: colors.muted },

  priceBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: colors.border,
  },
  price: { fontSize: 26, fontWeight: "900", color: colors.primary },
  priceSub: { marginTop: 6, fontWeight: "800", color: colors.muted },

  messageBox: {
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: colors.border,
  },
  messageTitle: { fontWeight: "900", color: colors.text, marginBottom: 6 },
  messageText: { fontWeight: "700", color: "#334155", lineHeight: 18 },
  messageMeta: { marginTop: 8, fontWeight: "800", color: colors.muted },
  sectionCard: {
    marginTop: 14,
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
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
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: colors.text,
  },
  sectionSubtitle: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
  },
  sectionLink: {
    color: colors.primary,
    fontWeight: "900",
    fontSize: 13,
  },
  sectionLoading: {
    paddingVertical: 20,
    alignItems: "center",
  },
  reviewCard: {
    marginTop: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#F8FAFC",
  },
  reviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },
  reviewTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 14,
  },
  reviewMeta: {
    marginTop: 3,
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  reviewText: {
    color: "#334155",
    fontWeight: "600",
    lineHeight: 20,
  },
  reviewTextMuted: {
    color: colors.muted,
    fontStyle: "italic",
    lineHeight: 20,
  },
  reviewEmptyBox: {
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
  },
  reviewEmptyTitle: {
    color: colors.text,
    fontWeight: "900",
  },
  reviewEmptyText: {
    marginTop: 6,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
  },

  locked: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    borderRadius: 16,
  },
  lockedText: { color: colors.muted, fontWeight: "900", flex: 1 },

  /* Bottom actions */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },

  btnRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },

  primaryBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  primaryText: { color: colors.white, fontWeight: "900", fontSize: 15 },

  dangerBtn: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: "center",
  },
  dangerText: { color: colors.danger, fontWeight: "900", fontSize: 15 },

  disabled: { opacity: 0.6 },

  /* tokens */
  _iconText: { color: colors.text },
  _iconMuted: { color: colors.muted },
  _iconOnPrimary: { color: colors.white },
  _iconDanger: { color: colors.danger },

  /* Prisspecifikation */
  priceBreakdown: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 10,
    gap: 5,
  },
  priceBreakdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  priceBreakdownLabel: {
    fontSize: 13,
    color: colors.muted,
    flexShrink: 0,
  },
  priceBreakdownValue: {
    fontSize: 13,
    color: colors.text,
    fontWeight: "600",
    textAlign: "right",
    flex: 1,
  },
  priceBreakdownTotal: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },
  priceBreakdownTotalLabel: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text,
  },
  priceBreakdownTotalValue: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.primary,
    flex: 1,
    textAlign: "right",
  },
});
