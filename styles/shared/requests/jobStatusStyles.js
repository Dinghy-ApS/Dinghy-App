import { StyleSheet, Platform } from "react-native";

const PRIMARY = "#0A84FF";
const BG = "#F6F7FB";
const TEXT = "#0f1f2a";
const MUTED = "#6B7280";
const BORDER = "#E7EEF6";

const SUCCESS = "#16A34A";
const SUCCESS_BG = "#ECFDF5";
const SUCCESS_BORDER = "#BBF7D0";

const AMBER = "#B45309";

export default StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  screen: { flex: 1, backgroundColor: BG },
  content: { padding: 16, paddingBottom: 26 },

  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: BG },
  loaderText: { marginTop: 8, color: MUTED, fontWeight: "800" },

  notFound: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: BG },
  notFoundTitle: { fontWeight: "900", fontSize: 18, marginBottom: 6, color: TEXT },
  notFoundText: { color: MUTED, textAlign: "center", fontWeight: "700" },

  mt14: { marginTop: 14 },

  header: {
    paddingTop: Platform.OS === "ios" ? 56 : 26,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: BG,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0,0,0,0.04)",
  },

  headerTitle: { flex: 1, textAlign: "center", fontSize: 18, fontWeight: "950", color: TEXT },
  headerRight: { minWidth: 92, alignItems: "flex-end" },

  circleBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.94)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },

  cardTop: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 2,
  },

  cardTopRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardTopIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardTopDivider: { height: 1, backgroundColor: "#F0F4F8", marginTop: 14, marginBottom: 12 },

  title: { fontSize: 18, lineHeight: 22, fontWeight: "900", color: TEXT },
  subtle: { marginTop: 3, color: MUTED, fontWeight: "500", fontSize: 13 },
  progressText: { color: "#9CA3AF", fontWeight: "400", fontSize: 13, lineHeight: 18 },

  // Pill
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  pillDot: { width: 8, height: 8, borderRadius: 4 },
  pillText: { fontWeight: "950" },

  pill_open: { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" },
  pillText_open: { color: PRIMARY },
  pillDot_open: { backgroundColor: PRIMARY },

  pill_assigned: { backgroundColor: "#F3F4F6", borderColor: "#E5E7EB" },
  pillText_assigned: { color: "#111827" },
  pillDot_assigned: { backgroundColor: "#111827" },

  pill_in_progress: { backgroundColor: "#FFF7ED", borderColor: "#FED7AA" },
  pillText_in_progress: { color: AMBER },
  pillDot_in_progress: { backgroundColor: AMBER },

  pill_completed: { backgroundColor: SUCCESS_BG, borderColor: SUCCESS_BORDER },
  pillText_completed: { color: SUCCESS },
  pillDot_completed: { backgroundColor: SUCCESS },

  pill_paid: { backgroundColor: "#ECFDF5", borderColor: "#A7F3D0" },
  pillText_paid: { color: SUCCESS },
  pillDot_paid: { backgroundColor: SUCCESS },

  pill_reviewed: { backgroundColor: "#F5F3FF", borderColor: "#E9D5FF" },
  pillText_reviewed: { color: "#6D28D9" },
  pillDot_reviewed: { backgroundColor: "#6D28D9" },
  pill_cancelled: { backgroundColor: "#FFF1F2", borderColor: "#FECACA" },
  pillText_cancelled: { color: "#DC2626" },
  pillDot_cancelled: { backgroundColor: "#DC2626" },

  // Timeline
  timeline: { marginTop: 14 },

  stepRow: { flexDirection: "row", gap: 12, marginBottom: 12, alignItems: "flex-start" },
  stepLeft: { width: 32, alignItems: "center" },

  stepDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BORDER,
    backgroundColor: "#FFFFFF",
  },
  stepDotDone: { backgroundColor: SUCCESS, borderColor: SUCCESS },
  stepDotCurrent: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  stepDotLocked: { backgroundColor: "#F3F4F6", borderColor: "#E5E7EB" },

  stepLine: { flex: 1, width: 2, marginTop: 8, borderRadius: 2, backgroundColor: "#E5E7EB" },
  stepLineDone: { backgroundColor: SUCCESS },
  stepLineCurrent: { backgroundColor: PRIMARY },
  stepLineLocked: { backgroundColor: "#E5E7EB" },

  stepCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  stepCardCurrent: {
    borderColor: "rgba(10,132,255,0.4)",
    backgroundColor: "#FAFCFF",
    shadowOpacity: 0.08,
    elevation: 3,
  },
  stepCardLocked: {
    backgroundColor: "#F9FAFB",
    borderColor: "#EBEBEB",
    shadowOpacity: 0.0,
    elevation: 0,
  },

  stepTitle: { fontWeight: "800", color: TEXT, fontSize: 14 },
  stepSub: { marginTop: 5, color: "#6B7280", fontWeight: "400", fontSize: 13, lineHeight: 19 },
  stepTs: {
    marginTop: 8,
    color: MUTED,
    fontWeight: "500",
    fontSize: 11,
  },

  stepTitleLocked: { color: "#9CA3AF" },
  stepSubLocked: { color: "#9CA3AF" },
  stepTsLocked: { color: "#B0B7C3" },

  stepActionBtn: {
    marginTop: 12,
    backgroundColor: PRIMARY,
    borderRadius: 999,
    paddingVertical: 11,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.10,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  stepActionText: { color: "#FFFFFF", fontWeight: "950" },

  noteCard: {
    marginTop: 14,
    backgroundColor: "#F0F7FF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    padding: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  noteText: { flex: 1, color: "#4B6278", fontWeight: "400", fontSize: 13, lineHeight: 18 },

  primaryBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: "#fff", fontWeight: "950", fontSize: 16 },

  // tokens
  _iconText: { color: TEXT },
  _iconMuted: { color: MUTED },
  _iconPrimary: { color: PRIMARY },
  _iconOnPrimary: { color: "#FFFFFF" },
  _iconOnSuccess: { color: "#FFFFFF" },
});
