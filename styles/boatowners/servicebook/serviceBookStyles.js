// /styles/boatowners/servicebook/serviceBookStyles.js
import { StyleSheet, Platform } from "react-native";

export const colors = {
  primary: "#0a84ff",
  bg: "#F6F8FB",
  card: "#FFFFFF",
  border: "#E6EEF5",
  text: "#0F172A",
  muted: "#64748B",
  chip: "#EAF3FF",
  chipBorder: "#D6E6FF",
  successBg: "#E7F7EE",
  successText: "#1C8B4A",
  warningBg: "#FFF7ED",
  warningText: "#B45309",
  dangerBg: "#FEE2E2",
  dangerText: "#B91C1C",
};

const shadow = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 2 },
});

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },

  // Common header
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  title: { fontSize: 24, fontWeight: "900", color: colors.text },
  subtitle: { marginTop: 4, color: colors.muted },

  // Cards
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    ...shadow,
  },

  // Boat picker
  boatList: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },
  boatRow: {
    marginBottom: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  boatIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  boatName: { fontSize: 16, fontWeight: "900", color: colors.text },
  boatMeta: { marginTop: 2, color: colors.muted, fontSize: 12 },

  // Timeline
  topTools: { paddingHorizontal: 16, paddingTop: 10 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  // Next due card
  nextDueCard: { marginTop: 12, padding: 14 },
  nextDueTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nextDueKicker: { color: colors.muted, fontWeight: "900", fontSize: 12, letterSpacing: 0.8 },
  nextDueTitle: { marginTop: 6, fontSize: 16, fontWeight: "900", color: colors.text },
  nextDueSub: { marginTop: 2, color: colors.text, fontWeight: "800" },
  nextDueHint: { marginTop: 2, color: colors.muted, fontWeight: "700" },

  overduePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.warningBg,
  },
  overduePillText: { color: colors.warningText, fontWeight: "900", fontSize: 11 },

  // Per-entry due text + pill
  dueEta: { marginTop: 6, color: colors.muted, fontSize: 12, fontWeight: "800" },

  nextPill: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#EEF2FF",
  },
  nextPillText: { color: "#3730A3", fontWeight: "900", fontSize: 11 },

  nextPillOverdue: { backgroundColor: colors.dangerBg },
  nextPillTextOverdue: { color: colors.dangerText },

  searchInput: { flex: 1, color: colors.text, fontWeight: "700" },

  chipsRow: { flexDirection: "row", gap: 10, paddingVertical: 12 },
  componentFilterRow: { flexDirection: "row", gap: 10, paddingBottom: 6 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  chipText: { fontWeight: "800", color: colors.text },
  chipTextActive: { color: "#fff" },
  componentFilterChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
  },
  componentFilterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  componentFilterChipText: { color: colors.text, fontWeight: "800", fontSize: 12 },
  componentFilterChipTextActive: { color: "#fff" },

  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    color: colors.muted,
    fontWeight: "900",
    textTransform: "uppercase",
    fontSize: 12,
    letterSpacing: 0.6,
  },

  entryList: { paddingHorizontal: 16, paddingBottom: 24 },
  entryRow: {
    marginBottom: 12,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  entryIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  entryMid: { flex: 1, minWidth: 0 },
  entryTitle: { fontSize: 16, fontWeight: "900", color: colors.text },
  entryMetaRow: { marginTop: 6, flexDirection: "row", alignItems: "center", gap: 8 },
  entryLine: { marginTop: 3, color: colors.muted, fontSize: 12 },
  entryRight: { alignItems: "flex-end" },
  entryDate: { color: colors.muted, fontSize: 12, fontWeight: "800" },
  entrySourcePill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  entrySourcePillVerified: {
    backgroundColor: colors.successBg,
    borderColor: "#B7EBC5",
  },
  entrySourcePillRegistered: {
    backgroundColor: "#EAF3FF",
    borderColor: "#D6E6FF",
  },
  entrySourcePillOwner: {
    backgroundColor: "#F8FAFC",
    borderColor: colors.border,
  },
  entrySourcePillText: { fontSize: 11, fontWeight: "900" },
  entrySourcePillTextVerified: { color: colors.successText },
  entrySourcePillTextRegistered: { color: colors.primary },
  entrySourcePillTextOwner: { color: colors.text },
  entryComponentRow: { flexDirection: "row", gap: 8, paddingTop: 8 },
  entryComponentChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: colors.border,
  },
  entryComponentChipText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 11,
  },

  badge: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.successBg,
  },
  badgeText: { color: colors.successText, fontWeight: "900", fontSize: 11 },

  // Detail
  detailBody: { padding: 16, paddingBottom: 110 },
  detailTopKicker: {
    color: colors.muted,
    fontWeight: "900",
    letterSpacing: 1,
    fontSize: 12,
  },
  detailH1: { marginTop: 8, fontSize: 24, fontWeight: "900", color: colors.text },
  detailMeta: { marginTop: 6, color: colors.muted },

  verifiedPill: {
    marginTop: 10,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: colors.successBg,
  },
  verifiedText: { fontWeight: "900", color: colors.successText },
  detailTrustCard: {
    padding: 14,
  },
  detailSourcePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  detailSourcePillVerified: {
    backgroundColor: colors.successBg,
    borderColor: "#B7EBC5",
  },
  detailSourcePillRegistered: {
    backgroundColor: "#EAF3FF",
    borderColor: "#D6E6FF",
  },
  detailSourcePillOwner: {
    backgroundColor: "#F8FAFC",
    borderColor: colors.border,
  },
  detailSourcePillText: {
    fontWeight: "900",
    fontSize: 12,
  },
  detailSourcePillTextVerified: { color: colors.successText },
  detailSourcePillTextRegistered: { color: colors.primary },
  detailSourcePillTextOwner: { color: colors.text },
  detailTrustText: {
    marginTop: 10,
    color: colors.muted,
    lineHeight: 20,
  },
  detailComponentsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  detailComponentChip: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: colors.border,
  },
  detailComponentChipText: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 12,
  },

  section: { marginTop: 16 },
  sectionTitle: { fontSize: 14, fontWeight: "900", color: colors.text, marginBottom: 10 },

  materialRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: 12,
  },
  swatch: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  materialMid: { flex: 1, minWidth: 0 },
  materialName: { fontWeight: "900", color: colors.text },
  materialSpec: { marginTop: 2, color: colors.muted, fontSize: 12 },
  materialQty: { fontWeight: "900", color: colors.text },

  mediaRow: { flexDirection: "row", gap: 10 },
  mediaImg: {
    width: 112,
    height: 82,
    borderRadius: 14,
    backgroundColor: "#E5E7EB",
    borderWidth: 1,
    borderColor: colors.border,
  },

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
    justifyContent: "space-between",
  },
  bottomLeft: { flex: 1 },
  bottomAmount: { fontSize: 18, fontWeight: "900", color: colors.text },
  bottomSub: { marginTop: 2, color: colors.muted, fontSize: 12 },

  ctaBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
    minWidth: 140,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: "#fff", fontWeight: "900", fontSize: 14 },

  emptyWrap: { padding: 24, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 16, fontWeight: "900", color: colors.text },
  emptySub: { marginTop: 6, color: colors.muted, textAlign: "center" },
});
