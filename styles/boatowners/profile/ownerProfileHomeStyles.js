// styles/boatowners/profile/ownerProfileHomeStyles.js
import { StyleSheet, Platform } from "react-native";

export const COLORS = {
  // Mere grå baggrund (som mekaniker feel)
  bg: "#EEF2F6",

  // Alle kasser hvide
  card: "#FFFFFF",

  ink: "#111827",
  sub: "#4B5563",
  muted: "#6B7280",

  // lidt tydeligere border
  border: "#D9E2EE",

  accent: "#0A84FF",
  good: "#34A853",
  danger: "#B91C1C",

  chipBg: "#E6F0FF",
  chipBorder: "#CFE0FF",
};

const FONT_FAMILY = Platform.select({
  ios: "System",
  android: "Roboto",
  default: "System",
});

const RADIUS = 16;

// Lidt mere “dyb” shadow (som på reference)
const ELEV = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  android: { elevation: 5 },
  default: {
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
});

export default StyleSheet.create({
  /* ---------- Generelt ---------- */
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16 },

  pageTitle: {
    fontSize: 30,
    fontWeight: "900",
    color: COLORS.ink,
    fontFamily: FONT_FAMILY,
    marginBottom: 12,
  },

  /* ---------- Profilkort ---------- */
  profileCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    marginBottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    ...ELEV,
  },
  profileCardPressed: { opacity: 0.96, transform: [{ scale: 0.995 }] },

  profileLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    paddingRight: 12,
  },

  avatarWrap: { position: "relative" },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#E9EEF6", overflow: "hidden" },

  avatarFallback: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.chipBg,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.chipBorder,
  },
  avatarInitials: { fontFamily: FONT_FAMILY, fontWeight: "900", color: COLORS.accent, fontSize: 18 },

  avatarEditBadge: { position: "absolute", right: -2, bottom: -2, padding: 2 },
  avatarEditCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.10,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
      },
      android: { elevation: 3 },
      default: { elevation: 3 },
    }),
  },

  profileNameWrap: { flex: 1, minWidth: 0 },
  profileName: { fontFamily: FONT_FAMILY, fontWeight: "900", color: COLORS.ink, fontSize: 16 },
  profileSubtitle: { marginTop: 3, fontFamily: FONT_FAMILY, color: COLORS.muted, fontSize: 13 },
  profileHint: { marginTop: 3, fontFamily: FONT_FAMILY, color: "#94A3B8", fontSize: 12 },

  /* ---------- KPI / Stats ---------- */
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 10,
  },

  // Lavere end før
  kpiCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 10,
    flexBasis: "48%",
    minHeight: 76,
    ...ELEV,
  },

  // Wide card
  kpiCardWide: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    paddingHorizontal: 10,
    flexBasis: "100%",
    minHeight: 84,
    ...ELEV,
  },

  // Ingen baggrund bag ikon – kun spacing
  kpiIcon: { marginBottom: 6 },

  kpiValue: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.ink,
    marginTop: 0,
    fontFamily: FONT_FAMILY,
  },
  kpiValueWide: {
    fontSize: 20,
    fontWeight: "900",
    color: COLORS.ink,
    marginTop: 0,
    fontFamily: FONT_FAMILY,
  },
  kpiLabel: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 3,
    fontFamily: FONT_FAMILY,
  },

  /* ---------- Sektion overskrift ---------- */
  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.ink,
    marginTop: 10,
    marginBottom: 10,
    fontFamily: FONT_FAMILY,
  },

  /* ---------- Menu rows (INDIVIDUELT som mekaniker) ---------- */
  menuRow: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
    ...ELEV,
  },
  menuRowPressed: { opacity: 0.96, transform: [{ scale: 0.996 }] },

  menuIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.chipBg,
    borderWidth: 1,
    borderColor: COLORS.chipBorder,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  menuTitle: { fontFamily: FONT_FAMILY, fontWeight: "900", color: COLORS.ink, fontSize: 15 },
});