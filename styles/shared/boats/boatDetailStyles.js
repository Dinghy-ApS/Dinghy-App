// styles/shared/boats/boatDetailStyles.js
import { StyleSheet, Platform } from "react-native";

const PRIMARY = "#0a84ff";
const BG = "#F5F7FA";
const TEXT = "#0f1f2a";
const MUTED = "#6B7280";
const BORDER = "#e6eef4";

const CARD_BG = "#FFFFFF";

const shadow = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
  },
  android: { elevation: 3 },
  default: {},
});

export default StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },

  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG },
  loaderText: { marginTop: 8, color: MUTED, fontWeight: "800" },

  notFound: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: BG },
  notFoundTitle: { fontWeight: "950", fontSize: 18, marginBottom: 6, color: TEXT },
  notFoundText: { color: MUTED, textAlign: "center", fontWeight: "700", marginBottom: 14 },

  screen: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 26 },

  topBar: {
    paddingTop: Platform.OS === "ios" ? 56 : 28,
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  topTitle: { flex: 1, fontWeight: "900", fontSize: 16, color: TEXT },

  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.94)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    ...shadow,
  },

  /** Hero card */
  hero: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD_BG,
    borderRadius: 22,
    padding: 16,
    ...shadow,
  },
  heroImage: {
    width: "100%",
    height: 180,
    borderRadius: 16,
  },
  heroImagePlaceholder: {
    width: "100%",
    height: 180,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 12 },

  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },
  heroImageBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    alignItems: "center",
    justifyContent: "center",
  },

  heroText: { flex: 1, minWidth: 0 },
  heroTitle: { fontSize: 22, fontWeight: "950", color: TEXT },
  heroSub: { marginTop: 6, color: MUTED, fontWeight: "800" },

  heroMetaRow: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  chipText: { color: "#334155", fontWeight: "900", fontSize: 12 },

  /** Section cards */
  card: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: CARD_BG,
    borderRadius: 22,
    padding: 14,
    ...shadow,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontWeight: "950", color: TEXT, fontSize: 14 },
  cardSub: { color: MUTED, fontWeight: "800", fontSize: 12 },

  divider: { marginTop: 12, height: 1, backgroundColor: "#EEF2F7" },

  /** Rows (grundinfo/præferencer) */
  row: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#EEF2F7",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  rowFirst: { borderTopWidth: 0, paddingTop: 6 },
  rowLabel: { width: 120, color: MUTED, fontWeight: "900" },
  rowValue: { flex: 1, color: TEXT, fontWeight: "900" },

  /** Stats grid (mål & performance) */
  statsGrid: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  stat: {
    width: "48%",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FBFDFF",
    borderRadius: 18,
    padding: 12,
  },
  statLabel: { color: MUTED, fontWeight: "900", fontSize: 12 },
  statValue: { marginTop: 6, color: TEXT, fontWeight: "950", fontSize: 16 },

  /** Bool pill */
  pillYes: {
    alignSelf: "flex-start",
    backgroundColor: "#ECFDF5",
    borderColor: "#BBF7D0",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillNo: {
    alignSelf: "flex-start",
    backgroundColor: "#FFF1F2",
    borderColor: "#FECACA",
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  pillTextYes: { color: "#065F46", fontWeight: "950", fontSize: 12 },
  pillTextNo: { color: "#9F1239", fontWeight: "950", fontSize: 12 },

  ctaBtn: {
    marginTop: 8,
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
    minWidth: 140,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaBtnText: { color: "#fff", fontWeight: "950", fontSize: 16 },

  _iconText: { color: TEXT },
  _iconPrimary: { color: PRIMARY },
  _iconMuted: { color: MUTED },
});
