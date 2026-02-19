// styles/boatowners/requests/ownerJobsStyles.js
import { StyleSheet, Platform, Dimensions } from "react-native";

export const COLORS = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",
  primary: "#0A84FF",
  success: "#10B981",
};

const C = COLORS;

const W = Dimensions.get("window").width;
const TILE_W = Math.min(260, Math.round(W * 0.68));
const TILE_IMG_H = Math.round(TILE_W * 0.78);

export default StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  screen: { flex: 1, backgroundColor: C.bg },

  /* ---------- Header ---------- */
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: C.bg,
  },

  topRow: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 42,
    paddingTop: Platform.OS === "android" ? 10 : 6,
    marginBottom: 10,
  },

  headerTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900",
    color: C.text,
    textAlign: "center",
  },

/* ---------- Segment (Åbne / I gang) ---------- */
segmentWrap: {
  width: "100%",
  alignItems: "center",
  marginTop: 2,
},

segment: {
  flexDirection: "row",
  alignSelf: "center",
  backgroundColor: "#EEF2F7",
  borderRadius: 999,
  padding: 4,
  borderWidth: 1,
  borderColor: "#DCE3EF",
  ...Platform.select({
    ios: {
      shadowColor: "#000",
      shadowOpacity: 0.06,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 2 },
    default: { elevation: 2 },
  }),
},

segmentBtn: {
  flexDirection: "row",
  alignItems: "center",
  paddingVertical: 9,
  paddingHorizontal: 14,
  borderRadius: 999,
  minWidth: 140,
  justifyContent: "center",
},

segmentBtnActive: {
  backgroundColor: "#FFFFFF",
  borderWidth: 1,
  borderColor: "#E5EAF5",
  ...Platform.select({
    ios: {
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 3 },
    default: { elevation: 3 },
  }),
},

segmentIcon: { marginRight: 8 },

segmentLabel: {
  color: "#4B5563",
  fontWeight: "900",
  fontSize: 13,
},

segmentLabelActive: {
  color: C.primary, // blå når aktiv
},

segmentCount: {
  marginLeft: 6,
  fontWeight: "900",
  fontSize: 16,
  color: C.text,
},

segmentCountActive: {
  color: C.primary, // blå når aktiv
},

  /* ---------- Groups list ---------- */
  groupListContent: {
    paddingTop: 8,
    paddingBottom: 130,
  },

  groupSection: { marginBottom: 18 },

  groupHeader: {
    paddingHorizontal: 16,
    marginBottom: 10,
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },

  groupTitle: { fontSize: 20, fontWeight: "900", color: C.text },
  groupCount: { color: C.sub, fontWeight: "800" },

  hRowContent: { paddingHorizontal: 16, gap: 12 },

  /* ---------- Tile Card ---------- */
  tileCard: {
    width: TILE_W,
    borderRadius: 18,
  },

  tileImageWrap: {
    width: "100%",
    height: TILE_IMG_H,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#E5E7EB",
    borderWidth: 1,
    borderColor: C.border,
  },

  tileImage: { width: "100%", height: "100%" },

  tileImagePlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  tileHeart: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  tileHeartText: { fontSize: 16, fontWeight: "900", color: "#0f172a" },

  /* ---------- Status chip overlay ---------- */
  tileStatusChip: {
    position: "absolute",
    top: 10,
    left: 10,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  tileStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  tileStatusText: {
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    color: C.text,
  },

  /* ---------- Flex badge overlay ---------- */
  tileBadge: {
    position: "absolute",
    top: 48,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: C.border,
  },
  tileBadgeText: { fontWeight: "900", color: "#0B5FA5", fontSize: 12 },

  /* ---------- Texts ---------- */
  tileTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },
  tileMeta: {
    marginTop: 4,
    color: C.sub,
    fontWeight: "700",
    lineHeight: 18,
  },
  tilePrice: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },

  /* ---------- Tile Actions ---------- */
  tilePrimaryCta: {
    marginTop: 12,
    backgroundColor: C.primary,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: "center",
  },
  tilePrimaryCtaText: { color: "#fff", fontWeight: "900", fontSize: 15 },

  tileActionsRow: {
    flexDirection: "row",
    marginTop: 12,
    gap: 10,
  },

  tileGhostBtn: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    borderColor: "#D1D5DB",
    borderWidth: 1,
  },
  tileGhostText: { color: C.text, fontWeight: "900" },

  tilePrimaryBtn: {
    flex: 1,
    backgroundColor: C.primary,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  tilePrimaryBtnText: { color: "#FFFFFF", fontWeight: "900" },

  tileSuccessCta: {
    marginTop: 10,
    backgroundColor: C.success,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: "center",
  },
  tileSuccessCtaText: { color: "#fff", fontWeight: "900", fontSize: 15 },

  /* ---------- Loading / empty ---------- */
  loader: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loaderText: { color: C.sub, fontWeight: "800" },

  emptyWrap: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: C.text,
    marginBottom: 6,
    textAlign: "center",
  },
  emptySubtitle: { color: C.sub, textAlign: "center", lineHeight: 18 },

  /* ---------- Status chip colors ---------- */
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

  btnContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  _iconMuted: { color: C.sub },
  _iconPrimary: { color: C.primary },
  _iconOnPrimary: { color: "#FFFFFF" },
  _iconOnDark: { color: C.text },
});
