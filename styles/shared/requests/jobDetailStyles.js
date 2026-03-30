// styles/shared/requests/jobDetailStyles.js
import { StyleSheet, Platform } from "react-native";

const PRIMARY = "#0a84ff";
const BG = "#F5F7FA";
const TEXT = "#0f1f2a";
const MUTED = "#6B7280";
const BORDER = "#e6eef4";
const DANGER = "#9F1239";

const GREEN = "#16A34A";
const GREEN_BG = "#ECFDF5";
const GREEN_BORDER = "#BBF7D0";

const RED = "#EF4444";
const RED_BG = "#FFF1F2";
const RED_BORDER = "#FECACA";

export default StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  screen: { flex: 1, backgroundColor: BG },
  scrollContent: { paddingBottom: 110 },

  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG },
  loaderText: { marginTop: 8, color: MUTED },

  notFound: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: BG },
  notFoundTitle: { fontWeight: "900", fontSize: 18, marginBottom: 6, color: TEXT },
  notFoundText: { color: MUTED, textAlign: "center" },

  mt14: { marginTop: 14 },

  /** Cover */
  coverWrap: { height: 360, backgroundColor: "#DCE6EE" },
  coverImage: { width: "100%", height: "100%" },
  coverPlaceholder: {
    width: "100%",
    height: "100%",
    backgroundColor: "#DCE6EE",
    alignItems: "center",
    justifyContent: "center",
  },

  topActions: {
    position: "absolute",
    top: Platform.OS === "ios" ? 56 : 28,
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topRightActions: { flexDirection: "row", gap: 10 },

  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },

  /** Sheet */
  sheet: {
    marginTop: -22,
    backgroundColor: "#fff",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 22,
    borderTopWidth: 1,
    borderColor: "rgba(0,0,0,0.05)",
  },

  sheetHeader: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  sheetHeaderLeft: { flex: 1 },

  title: { fontSize: 24, lineHeight: 28, fontWeight: "900", color: TEXT },
  created: { marginTop: 6, color: MUTED },
  subtle: { marginTop: 6, color: MUTED },

  /** Flash */
  flash: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: GREEN_BORDER,
    backgroundColor: GREEN_BG,
    marginBottom: 14,
  },
  flashIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  flashText: { flex: 1, color: "#065F46", fontWeight: "700", fontSize: 14, lineHeight: 20 },

  /** Pill */
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  pillDot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontWeight: "900", textTransform: "capitalize" },

  pillDefault: { backgroundColor: "#EEF2F7", borderColor: "#E5E7EB" },
  pillDefaultText: { color: "#374151" },
  pillDotDefault: { backgroundColor: "#9CA3AF" },

  pillOpen: { backgroundColor: "#EEF5FB", borderColor: "#D6E7F3" },
  pillOpenText: { color: PRIMARY },
  pillDotOpen: { backgroundColor: PRIMARY },

  pillAssigned: { backgroundColor: "#FEF3C7", borderColor: "#FDE68A" },
  pillAssignedText: { color: "#92400E" },
  pillDotAssigned: { backgroundColor: "#F59E0B" },

  pillInProgress: { backgroundColor: "#FFF7ED", borderColor: "#FED7AA" },
  pillInProgressText: { color: "#B45309" },
  pillDotInProgress: { backgroundColor: "#B45309" },

  pillCompleted: { backgroundColor: "#E7F7EE", borderColor: "#B7EBC5" },
  pillCompletedText: { color: "#1C8B4A" },
  pillDotCompleted: { backgroundColor: "#1C8B4A" },
  pillCancelled: { backgroundColor: RED_BG, borderColor: RED_BORDER },
  pillCancelledText: { color: RED },
  pillDotCancelled: { backgroundColor: RED },

  /** Facts row */
  factsRow: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FBFDFF",
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  fact: { flex: 1, alignItems: "center" },
  factIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 999,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },
  factLabel: { marginTop: 8, fontSize: 11, color: MUTED, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.3, textAlign: "center" },
  factValue: { marginTop: 4, color: TEXT, fontWeight: "800", fontSize: 15, textAlign: "center", lineHeight: 22 },
  factValueMulti: {},
  factDivider: { width: 1, height: 42, backgroundColor: BORDER, opacity: 0.9 },

  divider: { marginTop: 18, height: 1, backgroundColor: "#EEF2F7" },

  section: { marginTop: 16 },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: "900", color: TEXT },
  sectionText: { marginTop: 8, color: "#374151", lineHeight: 20 },
  descriptionMeasureWrap: {
    position: "absolute",
    opacity: 0,
    left: 0,
    right: 0,
    zIndex: -1,
  },

  transportCard: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    borderRadius: 16,
    backgroundColor: "#F8FBFF",
    padding: 12,
    gap: 8,
  },
  transportModePill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  transportModePillMechanicComes: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  transportModePillOwnerDelivers: {
    backgroundColor: "#EFF6FF",
    borderColor: "#BFDBFE",
  },
  transportModePillText: {
    fontWeight: "900",
    fontSize: 12,
  },
  transportModePillTextMechanicComes: { color: PRIMARY },
  transportModePillTextOwnerDelivers: { color: PRIMARY },
  transportHintText: { color: "#334155", fontWeight: "700", lineHeight: 18 },

  transportInlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  transportInlineText: {
    fontSize: 13,
    color: "#8A9BAD",
    fontWeight: "500",
  },

  linkBtn: { marginTop: 10, alignSelf: "flex-start", paddingVertical: 6 },
  linkBtnText: { color: TEXT, fontWeight: "900", textDecorationLine: "underline" },

  /** Map */
  mapCard: {
    marginTop: 12,
    height: 220,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#fff",
  },
  map: { flex: 1 },
  mapCta: {
    position: "absolute",
    right: 12,
    top: 12,
    backgroundColor: "rgba(255,255,255,0.95)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  mapCtaText: { fontWeight: "900", color: TEXT },
  tinyNote: { marginTop: 10, color: MUTED, fontSize: 12 },
  privacyNotice: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  privacyNoticeText: {
    flex: 1,
    color: "#0B5FA5",
    fontWeight: "700",
    lineHeight: 18,
  },

  /** Inputs */
  input: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#F9FAFB",
    color: TEXT,
    fontWeight: "700",
  },
  inputMultiline: { height: 92, textAlignVertical: "top" },

  myBidText: { color: "#374151", fontWeight: "700", flex: 1 },
  myBidStrong: { fontWeight: "900" },

  myBidRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },

  // Bruges sammen med myBidText, så teksten ikke får ekstra top-margin i row layout
  myBidTextInline: {
    marginTop: 0,
    flex: 1,
  },

  myBidActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.20)",
    backgroundColor: "rgba(255,241,242,0.95)",
  },

  myBidActionText: {
    fontWeight: "900",
    color: "#9F1239",
  },

  /** ✅ AI box */
  aiBox: {
    marginTop: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    padding: 12,
  },
  aiHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  aiTitle: { fontWeight: "950", color: "#0B5FA5" },
  aiText: { marginTop: 8, color: "#1F2937", fontWeight: "700", lineHeight: 18 },

  /** ✅ Bids section */
  bidsSection: { marginTop: 16 },
bidsHeaderRow: {
  flexDirection: "row",
  alignItems: "flex-end",
  justifyContent: "space-between",
  gap: 10,
},

bidsTitle: {
  fontSize: 16,
  fontWeight: "900",
  color: "#0F172A",
  flexShrink: 0,
},

bidsHint: {
  flex: 1,
  textAlign: "right",
  color: "#64748B",
  fontWeight: "800",
  fontSize: 12,
  lineHeight: 14,
},

  bidSortRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  bidSortBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#CFE2FF",
    backgroundColor: "#F7FAFF",
  },
  bidSortBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  bidSortBtnText: {
    color: "#1E3A5F",
    fontWeight: "900",
    fontSize: 12,
  },
  bidSortBtnTextActive: {
    color: "#FFFFFF",
  },


  bidsEmpty: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FBFDFF",
    borderRadius: 18,
    padding: 14,
    alignItems: "center",
    gap: 6,
  },
  bidsEmptyTitle: { marginTop: 4, fontWeight: "950", color: TEXT },
  bidsEmptySub: { textAlign: "center", color: MUTED, fontWeight: "800" },

  bidsList: { marginTop: 12, gap: 10 },

  /** ✅ Bid cards */
  bidCard: {
    borderWidth: 1,
    borderColor: "#E6EEF5",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    shadowColor: "#0B2A4A",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  bidCardAccepted: {
    borderColor: "#D8E6F7",
    backgroundColor: "#FFFFFF",
    borderLeftWidth: 3,
    borderLeftColor: "#22A06B",
  },
  bidCardRejected: {
    borderColor: RED_BORDER,
    backgroundColor: RED_BG,
    opacity: 0.85,
  },
  bidCardRecommended: {
    borderColor: "#B9DAFF",
    backgroundColor: "#F3F8FF",
  },

  bidTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },

  bidAvatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "#EAF3FF",
    borderWidth: 1,
    borderColor: "#CFE2FF",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden", // ✅ vigtigt for billede
  },
  bidAvatarImage: { width: "100%", height: "100%" }, // ✅ nyt
  bidAvatarText: { fontWeight: "900", color: PRIMARY },

  bidMain: { flex: 1, minWidth: 0, paddingRight: 4 },
  bidName: { fontWeight: "950", color: TEXT, fontSize: 15 },

  bidMetaRow: {
    marginTop: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minWidth: 0,
  },
  bidRatingRow: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0, flex: 1 },
  bidStars: { fontWeight: "900", color: "#F59E0B", fontSize: 14, lineHeight: 18 },
  bidStarsSub: { fontWeight: "900", color: MUTED, fontSize: 13 },
  bidMuted: { color: MUTED, fontWeight: "900" },
  bidReviews: { color: MUTED, fontWeight: "800", fontSize: 13, flexShrink: 1 },
  bidDistanceMeta: {
    color: "#0B5FA5",
    fontWeight: "900",
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    overflow: "hidden",
    flexShrink: 0,
  },

  bidRight: {
    alignItems: "flex-end",
    justifyContent: "flex-start",
    minWidth: 88,
    marginLeft: 4,
  },
  bidPrice: { fontWeight: "900", color: TEXT, fontSize: 18, letterSpacing: 0.2, textAlign: "right" },
  bidPriceAccepted: { color: TEXT },
  bidPriceRejected: { color: RED },

  bidBadgesRow: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
    alignItems: "flex-end",
    justifyContent: "flex-end",
    flexWrap: "wrap", // hvis der ikke er plads, går de ned på næste linje
  },

  bidBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  bidBadgeRecommended: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  bidBadgeActive: {
    backgroundColor: "#EDF4FF",
    borderColor: "#CFE2FF",
  },
  bidBadgeAccepted: {
    backgroundColor: "#EEF9F3",
    borderColor: "#BFE7CF",
  },
  bidBadgeRejected: {
    backgroundColor: RED_BG,
    borderColor: RED_BORDER,
  },

  bidBadgeText: { fontWeight: "950" },
  bidBadgeTextOnGreen: { fontWeight: "950", color: "#FFFFFF" },

  bidBadgeTextActive: { color: PRIMARY },
  bidBadgeTextAccepted: { color: "#065F46" },
  bidBadgeTextRejected: { color: RED },

  bidMessageBox: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#E8EEF5",
    backgroundColor: "#F9FBFD",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  bidMessage: {
    color: "#374151",
    fontWeight: "700",
    lineHeight: 18,
  },
  bidDeliveryBox: {
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
  },
  bidDeliveryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  bidDeliveryTitle: {
    fontWeight: "900",
    color: "#0B5FA5",
    flex: 1,
  },
  bidDeliveryDistance: {
    fontWeight: "900",
    color: "#0B5FA5",
    fontSize: 12,
  },

  transportBidCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#EFF6FF",
    borderRadius: 14,
    padding: 12,
  },
  transportBidHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  transportBidTitle: {
    fontWeight: "900",
    color: "#0B5FA5",
  },
  transportBidHint: {
    color: "#334155",
    fontWeight: "700",
    lineHeight: 18,
    marginBottom: 10,
  },
  transportBidInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 48,
  },
  transportBidInput: {
    flex: 1,
    color: TEXT,
    fontWeight: "700",
    paddingVertical: 12,
  },
  transportBidStateRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  transportBidStateText: {
    color: "#0B5FA5",
    fontWeight: "700",
  },
  transportBidErrorText: {
    marginTop: 10,
    color: "#B45309",
    fontWeight: "700",
  },
  transportBidSuggestionsList: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
  },
  transportBidSuggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#E0ECFF",
  },
  transportBidSuggestionRowLast: {
    borderBottomWidth: 0,
  },
  transportBidSuggestionIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
  },
  transportBidSuggestionTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  transportBidSuggestionTitle: {
    color: TEXT,
    fontWeight: "800",
  },
  transportBidSuggestionSubtitle: {
    marginTop: 2,
    color: MUTED,
    fontSize: 12,
  },
  transportBidText: {
    marginTop: 10,
    color: "#334155",
    fontWeight: "700",
    lineHeight: 18,
  },
  transportBidActions: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  transportBidBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#FFFFFF",
  },
  transportBidBtnText: {
    color: "#0B5FA5",
    fontWeight: "900",
  },
  transportBidAddressBtn: {
    minWidth: 136,
  },

  /** Secondary actions */
  sectionActions: { marginTop: 16, gap: 10 },

  btnRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },

  secondaryBtn: {
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  secondaryBtnText: { color: TEXT, fontWeight: "900", fontSize: 16 },

  dangerBtn: {
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FFF1F2",
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  dangerBtnText: { color: DANGER, fontWeight: "900", fontSize: 16 },

  /** Sticky bottom bar */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.08)",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === "ios" ? 22 : 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  bottomLeft: { flex: 1 },
  bottomPrice: { fontSize: 18, fontWeight: "900", color: TEXT },
  bottomSub: { marginTop: 2, color: MUTED, fontSize: 15, fontWeight: "700" },

  ctaBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
    minWidth: 118,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  ctaBtnDisabled: { opacity: 0.7 },
  ctaBtnText: { color: "#fff", fontWeight: "900", fontSize: 16 },

  /** “tokens” (så .color aldrig crasher) */
  _iconText: { color: TEXT },
  _iconMuted: { color: MUTED },
  _iconPrimary: { color: PRIMARY },
  _iconOnPrimary: { color: "#FFFFFF" },
  _iconDanger: { color: DANGER },
  _iconSuccess: { color: GREEN },

  _aiIcon: { color: PRIMARY },
  _badgeOnGreen: { color: "#FFFFFF" },

boatPressable: {
  marginTop: 16,
},

boatHeaderRow: {
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "space-between",
},

boatRight: {
  flexDirection: "row",
  alignItems: "center",
  gap: 6,
},

boatLink: {
  fontWeight: "900",
  color: PRIMARY,
},

  circleBtnPrimary: {
    backgroundColor: "rgba(239,246,255,0.92)",
    borderColor: "rgba(10,132,255,0.18)",
  },

  circleBtnDanger: {
    backgroundColor: "rgba(255,241,242,0.92)",
    borderColor: "rgba(239,68,68,0.18)",
  },

  // ── Ny budformular ────────────────────────────────────
  priceTypeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  priceTypeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
  },
  priceTypeBtnActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  priceTypeTxt: {
    fontSize: 13,
    fontWeight: "700",
    color: "#6B7280",
  },
  priceTypeTxtActive: {
    color: "#fff",
  },
  bidEstimateText: {
    fontSize: 12,
    color: "#6B7280",
    fontStyle: "italic",
    marginTop: -4,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  bidAddonWrap: {
    marginBottom: 8,
  },
  bidAddonToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  bidAddonCheck: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
    alignItems: "center",
    justifyContent: "center",
  },
  bidAddonCheckActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  bidAddonLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#6B7280",
  },
  bidAddonLabelActive: {
    color: PRIMARY,
  },
  bidAddonInput: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
    fontSize: 15,
    color: "#111827",
    backgroundColor: "#fff",
    marginTop: 4,
  },
  bidTotalRow: {
    marginTop: 4,
    marginBottom: 10,
  },
  bidTotalDivider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginBottom: 8,
  },
  bidTotalLineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  bidTotalLineLabel: {
    fontSize: 13,
    color: "#6B7280",
  },
  bidTotalLineValue: {
    fontSize: 13,
    color: "#374151",
    fontWeight: "600",
  },
  bidTotalSumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  bidTotalSumLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  bidTotalSumValue: {
    fontSize: 15,
    fontWeight: "800",
    color: PRIMARY,
  },

});
