// styles/boatowners/requests/requestBidsStyles.js
import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F3F6FB",
  card: "#FFFFFF",
  border: "#E6EAF2",
  text: "#0B1220",
  muted: "#64748b",

  primary: "#0B5FA5",
  danger: "#EF4444",
  success: "#10B981",

  chipBlueBg: "#EFF6FF",
  chipBlueBorder: "#BFDBFE",

  chipGrayBg: "#F3F4F6",
  chipGrayBorder: "#E5E7EB",

  greenBg: "#ECFDF5",
  greenBorder: "#86EFAC",

  shadow: "#000",
};

const shadowCard = Platform.select({
  ios: {
    shadowColor: C.shadow,
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  android: { elevation: 4 },
  default: {},
});

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },

  listContent: {
    padding: 16,
    paddingBottom: 120,
  },

  loader: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.bg,
  },
  loaderText: { marginTop: 8, color: C.muted, fontWeight: "800" },

  /* ---------- Topbar ---------- */
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },

  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    ...shadowCard,
  },

  topBarTitle: {
    fontWeight: "950",
    color: C.text,
  },

  title: {
    fontSize: 28,
    fontWeight: "950",
    letterSpacing: -0.4,
    color: C.text,
    marginTop: 6,
    marginBottom: 12,
  },

  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.greenBorder,
    backgroundColor: C.greenBg,
    marginBottom: 12,
  },
  noticeText: { color: "#065F46", fontWeight: "900", flex: 1, lineHeight: 18 },

  sectionRow: {
    marginTop: 14,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "950",
    color: "#111827",
  },

  smallPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: C.chipGrayBg,
    borderWidth: 1,
    borderColor: C.chipGrayBorder,
  },
  smallPillText: { fontWeight: "900", color: "#334155", fontSize: 12 },

  emptyWrap: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    padding: 18,
    alignItems: "center",
    gap: 8,
    ...shadowCard,
  },
  emptyTitle: { fontWeight: "950", color: C.text, fontSize: 16 },
  emptySub: {
    color: C.muted,
    textAlign: "center",
    fontWeight: "800",
    lineHeight: 18,
  },

  /* ---------- Buttons ---------- */
  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  btnPrimary: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  btnPrimaryText: { color: "#fff", fontWeight: "950", fontSize: 15 },

  btnRejectGhost: {
    marginTop: 10,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: "center",
  },
  btnRejectGhostText: { color: C.danger, fontWeight: "950", fontSize: 15 },

  btnDangerGhost: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: "#FFF1F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    marginBottom: 12,
  },
  btnDangerGhostText: { color: C.danger, fontWeight: "950", fontSize: 15 },

  btnDisabled: {
    opacity: 0.6,
  },

  /* ---------- Bid Card ---------- */
  bidCard: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
    ...shadowCard,
  },

  bidCardRecommended: {
    borderColor: "#A7F3D0",
    shadowOpacity: 0.12,
  },

  bidCardAccepted: {
    borderColor: "#93C5FD",
    shadowOpacity: 0.14,
  },

  bidTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  avatar: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontWeight: "950", color: C.primary },

  providerName: {
    fontWeight: "950",
    color: C.text,
    fontSize: 15,
  },

  // ✅ FIX: Denne kolonne må gerne shrinke, ellers overlapper den badges/pris
  providerCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: 12,
  },

  // ✅ FIX: rating + anmeldelser må gerne wrappe/shrinke
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
    flexWrap: "wrap",
  },

  reviewCountText: {
    color: C.muted,
    fontWeight: "800",
    fontSize: 12,
    flexShrink: 1,
  },

  // ✅ Pris i højre side skal have fast plads
  priceWrap: {
    alignItems: "flex-end",
    flexShrink: 0,
    minWidth: 130,
  },

  bidPrice: {
    fontSize: 20,
    fontWeight: "950",
    color: C.primary,
  },

  badgeRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 6,
    justifyContent: "flex-end",
    flexWrap: "wrap",
  },

  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },

  badgeRecommended: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  badgeAccepted: {
    backgroundColor: "#F3F4F6",
    borderColor: "#E5E7EB",
  },

  badgeTextOnGreen: { color: "#065F46", fontWeight: "950", fontSize: 12 },
  badgeTextOnGray: { color: "#111827", fontWeight: "950", fontSize: 12 },

  bidMessage: {
    marginTop: 12,
    color: "#334155",
    fontWeight: "800",
    lineHeight: 18,
  },

  acceptedFooter: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
    padding: 12,
    borderRadius: 16,
  },
  acceptedFooterText: { color: "#065F46", fontWeight: "900", flex: 1, lineHeight: 18 },

  /* ---------- Bottom sheet ---------- */
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.40)",
  },

  sheetWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 12,
  },

  sheetCard: {
    backgroundColor: C.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    ...shadowCard,
  },

  sheetHandle: {
    alignSelf: "center",
    width: 46,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    marginBottom: 10,
  },

  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  sheetAvatar: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },

  sheetAvatarText: { fontWeight: "950", color: C.primary, fontSize: 16 },

  sheetTitle: { fontWeight: "950", color: C.text, fontSize: 16 },

  sheetSubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 4,
    flexWrap: "wrap",
  },
  sheetSubText: { color: C.muted, fontWeight: "800", fontSize: 12, flexShrink: 1 },

  sheetCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },

  sheetPriceRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  sheetPrice: {
    fontSize: 24,
    fontWeight: "950",
    color: C.primary,
  },

  sheetBadges: { flexDirection: "row", gap: 8 },

  sheetInfoGrid: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },

  sheetInfoItem: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 10,
  },

  sheetInfoLabel: { color: C.muted, fontWeight: "900", fontSize: 12 },
  sheetInfoValue: { color: C.text, fontWeight: "950", marginTop: 4 },

  sheetMessageBox: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 12,
  },

  sheetMessageTitle: { fontWeight: "950", color: C.text, marginBottom: 6 },
  sheetMessageText: { color: "#334155", fontWeight: "800", lineHeight: 18 },
  sheetMessageEmpty: { color: C.muted, fontWeight: "800" },

  sheetClosePrimary: {
    marginTop: 12,
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  sheetClosePrimaryText: { color: "#fff", fontWeight: "950", fontSize: 15 },

  /* ---------- pseudo tokens ---------- */
  _iconOnPrimary: { color: "#FFFFFF" },
  _iconDark: { color: "#0B1220" },
  _mutedIcon: { color: C.muted },
  _pillIcon: { color: "#334155" },

  _dangerIcon: { color: C.danger },
  _successIcon: { color: C.success },

  _noticeIcon: { color: C.success },

  _badgeOnGreen: { color: "#065F46" },
  _badgeOnGray: { color: "#111827" },
});

const sx = StyleSheet.create({
  /* Job card */
  jobCard: {
    backgroundColor: C.card,
    borderRadius: 22,
    padding: 14,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
    ...shadowCard,
  },

  jobImageWrap: {
    height: 160,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#E5E7EB",
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,
  },

  jobImage: { width: "100%", height: "100%" },

  jobImagePlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  chipOnImage: {
    position: "absolute",
    top: 10,
    right: 10,
  },

  jobHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 8,
  },

  jobType: {
    flex: 1,
    fontSize: 16,
    fontWeight: "950",
    color: "#0B2740",
  },

  jobDesc: { color: "#374151", marginBottom: 10, lineHeight: 20, fontWeight: "800" },

  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  metaItem: {
    flexGrow: 1,
    flexBasis: "48%",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    padding: 12,
  },
  metaLabel: { color: C.muted, fontWeight: "900", fontSize: 12 },
  metaValue: { color: "#111827", fontWeight: "950", fontSize: 13, marginTop: 6 },

  /* Chips */
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: "#F3F4F6",
    borderColor: "#E5E7EB",
  },
  chipText: { fontSize: 11, fontWeight: "950", textTransform: "uppercase", color: "#111827" },

  chip_open: { borderColor: "#BFDBFE", backgroundColor: "#EFF6FF" },
  chip_assigned: { borderColor: "#FDE68A", backgroundColor: "#FEF3C7" },
  chip_in_progress: { borderColor: "#FCD34D", backgroundColor: "#FEF3C7" },
  chip_completed: { borderColor: "#D1FAE5", backgroundColor: "#ECFDF5" },
  chip_paid: { borderColor: "#A7F3D0", backgroundColor: "#ECFDF5" },
  chip_reviewed: { borderColor: "#E9D5FF", backgroundColor: "#F5F3FF" },
  chip_unknown: { borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" },

  /* AI */
  aiBox: {
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    padding: 14,
    borderRadius: 18,
    marginBottom: 12,
  },
  aiHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  aiTitle: { fontWeight: "950", color: "#0B2740" },
  aiText: { color: "#1F2937", fontWeight: "800", lineHeight: 18 },

  _aiIcon: { color: "#0B5FA5" },

  /* Rating */
  ratingText: { color: "#F59E0B", fontWeight: "950" },
  ratingSub: { color: "#64748b", fontWeight: "900" },
  ratingMuted: { color: "#94A3B8", fontWeight: "900" },
});

export default styles;
export { sx };
