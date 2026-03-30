// styles/mechanics/requests/requestsfeed/jobsFeedStyles.js
import { StyleSheet, Platform, Dimensions } from "react-native";

const COLORS = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",

  // ✅ App-blå
  primary: "#0A84FF",
};

const W = Dimensions.get("window").width;
const TILE_W = Math.min(260, Math.round(W * 0.68));
const TILE_IMG_H = Math.round(TILE_W * 0.78);

export default StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  screen: { flex: 1, backgroundColor: COLORS.bg },

  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: COLORS.bg,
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
  topRowLeft: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: "center",
  },

  topRowSpacer: { width: 86 },

  headerTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900",
    color: COLORS.text,
    textAlign: "center",
  },

  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterBtnText: { color: COLORS.primary, fontWeight: "900" },

  /* ✅ Search trigger */
  searchTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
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

  searchIconBox: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#EEF6FF",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#D7E9FF",
  },

  searchTriggerTitle: { color: COLORS.text, fontWeight: "900", fontSize: 14 },
  searchTriggerSub: { color: COLORS.sub, fontWeight: "700", marginTop: 1 },

  /* ✅ Segment (Liste/Kort) */
  segment: {
    flexDirection: "row",
    alignSelf: "flex-start",
    backgroundColor: "#E5E7EB",
    borderRadius: 14,
    padding: 4,
  },
  segmentBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  segmentBtnActive: { backgroundColor: "#FFFFFF" },

  segmentIcon: { marginRight: 8 },

  segmentText: { color: "#374151", fontWeight: "800" },
  segmentTextActive: { color: COLORS.primary },

  notice: {
    marginTop: 10,
    backgroundColor: "#EEF6FF",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: "#D7E9FF",
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
  },
  noticeText: { color: "#0B5FA5", fontWeight: "800", lineHeight: 18, flex: 1 },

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
  groupTitle: { fontSize: 20, fontWeight: "900", color: COLORS.text },
  groupCount: { color: COLORS.sub, fontWeight: "800" },

  hRowContent: { paddingHorizontal: 16, gap: 12 },

  /* ---------- TILE CARD ---------- */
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
    borderColor: COLORS.border,
  },

  tileImage: { width: "100%", height: "100%" },

  tileImagePlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  tileImagePlaceholderText: { color: "#6B7280", fontWeight: "900" },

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
    borderColor: COLORS.border,
  },
  tileHeartText: { fontSize: 16, fontWeight: "900", color: "#0f172a" },

  tileBadge: {
    position: "absolute",
    top: 10,
    left: 10,
    maxWidth: "88%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#D7E9FF",
  },
  tileBadgeOwnerDelivers: {
    backgroundColor: "#EEF6FF",
    borderColor: "#D7E9FF",
  },
  tileBadgeText: { fontWeight: "900", color: COLORS.primary, fontSize: 12, flexShrink: 1, lineHeight: 15 },
  tileBadgeTextOwnerDelivers: { color: COLORS.primary },

  tileTitle: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: "900",
    color: COLORS.text,
  },
  tileInfoList: {
    marginTop: 6,
    gap: 4,
  },
  tileInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  tileMeta: {
    color: COLORS.sub,
    fontWeight: "800",
    lineHeight: 17,
    flex: 1,
  },
  tilePrice: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: "900",
    color: COLORS.text,
  },

  /* ---------- Map ---------- */
  mapWrap: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 12,
  },
  mapSurface: {
    flex: 1,
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D7E9FF",
    backgroundColor: "#EAF3FF",
    ...Platform.select({
      ios: {
        shadowColor: "#0A84FF",
        shadowOpacity: 0.12,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  map: { flex: 1 },

  mapLegendPill: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: "#D7E9FF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  legendDotBlue: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#0A84FF",
  },
  legendDotRed: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
  },
  legendText: {
    color: "#1F2937",
    fontWeight: "800",
    fontSize: 12,
  },
  legendDivider: {
    width: 1,
    height: 14,
    backgroundColor: "#D1D5DB",
  },

  mapJobBannerWrap: {
    position: "absolute",
    left: 12,
    right: 12,
    bottom: 16,
  },
  mapJobBanner: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#D7E9FF",
    padding: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#0A84FF",
        shadowOpacity: 0.14,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  mapJobBannerRow: {
    flexDirection: "row",
    gap: 10,
  },
  mapJobImageWrap: {
    width: 108,
    height: 108,
    borderRadius: 12,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#D7E9FF",
    backgroundColor: "#EEF6FF",
  },
  mapJobImage: {
    width: "100%",
    height: "100%",
  },
  mapJobImagePlaceholder: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  mapJobBody: {
    flex: 1,
    minWidth: 0,
  },
  mapJobBannerTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  mapJobBannerTitle: {
    flex: 1,
    color: COLORS.text,
    fontWeight: "900",
    fontSize: 16,
  },
  mapJobBannerPrice: {
    color: "#0A84FF",
    fontWeight: "900",
    fontSize: 15,
  },
  mapJobBannerMetaRow: {
    marginTop: 8,
    gap: 6,
  },
  mapJobMetaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  mapJobMetaText: {
    flex: 1,
    color: "#4B5563",
    fontWeight: "700",
    fontSize: 12,
  },
  mapJobBannerCta: {
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: "#0A84FF",
    paddingVertical: 9,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  mapJobBannerCtaText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 14,
  },

  mapEmptyOverlay: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 18,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  mapEmptyTitle: { fontWeight: "900", color: COLORS.text, marginBottom: 2 },
  mapEmptySub: { color: COLORS.sub, fontWeight: "700" },

  /* ---------- Loading / empty ---------- */
  loader: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  loaderText: { color: COLORS.sub, fontWeight: "800" },

  emptyWrap: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: COLORS.text,
    marginBottom: 6,
    textAlign: "center",
  },
  emptySubtitle: { color: COLORS.sub, textAlign: "center", lineHeight: 18 },

  /* =========================================================
     ✅ MODAL STYLES (til JobsSearchModal.js)
     ========================================================= */
  modalOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
  },

  modalWrap: {
    flex: 1,
    justifyContent: "flex-end",
  },

  modalSheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: "hidden",
    maxHeight: "92%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: -10 },
      },
      android: { elevation: 8 },
      default: {},
    }),
  },

  modalTopBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
    flexDirection: "row",
    alignItems: "center",
  },

  modalCloseBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },

  modalSummary: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  modalSummaryTitle: { fontSize: 26, fontWeight: "900", color: COLORS.text },
  modalSummarySub: { marginTop: 4, color: COLORS.sub, fontWeight: "700" },

  modalScroll: { backgroundColor: COLORS.bg },
  modalContent: { paddingHorizontal: 16, paddingBottom: 10 },

  modalCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  modalCardTitle: { fontSize: 18, fontWeight: "900", color: COLORS.text, marginBottom: 10 },

  modalCardHeaderRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  modalLinkBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalLinkBtnText: { color: "#374151", fontWeight: "800" },

  modalInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  modalInput: { flex: 1, color: COLORS.text, fontWeight: "700" },

  modalMiniClear: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },

  modalSuggestBlock: { marginTop: 12 },
  modalSuggestTitle: { color: COLORS.sub, fontWeight: "800", marginBottom: 8 },

  modalSuggestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },

  modalSuggestIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#D7E9FF",
    alignItems: "center",
    justifyContent: "center",
  },

  modalSuggestMain: { fontWeight: "900", color: COLORS.text, fontSize: 16 },
  modalSuggestSub: { color: COLORS.sub, fontWeight: "700", marginTop: 2 },

  modalChipRow: { flexDirection: "row", gap: 10, marginBottom: 6 },
  modalChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalChipOn: { backgroundColor: "#EEF6FF", borderColor: "#D7E9FF" },
  modalChipText: { color: "#374151", fontWeight: "800" },
  modalChipTextOn: { color: COLORS.primary },

  modalHint: { marginTop: 8, color: COLORS.sub, fontWeight: "700", lineHeight: 18 },

  modalTypesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },

  modalTypePill: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
  },

  modalTypePillOn: { backgroundColor: "#EEF6FF", borderColor: "#D7E9FF" },
  modalTypeText: { fontWeight: "800", color: "#374151" },
  modalTypeTextOn: { color: COLORS.primary },

  modalSmallGhost: {
    marginTop: 10,
    alignSelf: "flex-start",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
  },
  modalSmallGhostText: { fontWeight: "800", color: "#374151" },

  modalBottomBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: "#fff",
  },

  modalClearBtn: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  modalClearText: { color: COLORS.text, fontWeight: "900", textDecorationLine: "underline" },

  modalApplyBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  modalApplyText: { color: "#fff", fontWeight: "900", fontSize: 16 },
});
