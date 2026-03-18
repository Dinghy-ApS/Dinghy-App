// styles/shared/chat/messagesHomeStyles.js
import { StyleSheet, Platform } from "react-native";

export const C = {
  bg: "#F6F7FB",
  surface: "#FFFFFF",
  border: "rgba(15, 23, 42, 0.08)",
  text: "#0F172A",
  muted: "#64748B",
  sub: "#334155",

  primary: "#0A84FF",
  primarySoft: "#EEF6FF",
  primarySoftBorder: "#D7E9FF",

  danger: "#EF4444",
  inputPlaceholder: "#94A3B8",
};

export default StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },

  /* ---------- Header ---------- */
  header: {
    paddingHorizontal: 16,
    paddingTop: 0,
    paddingBottom: 10,
    marginTop: Platform.OS === "ios" ? -1 : -1, // 👈 løfter det hele op

  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  headerTitle: {
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.4,
    color: C.text,
  },
  headerTitleCentered: {
    flex: 1,
    textAlign: "center",
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: 0,
  },
  headerTopSide: {
    width: 40,
    height: 40,
  },

  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  notifBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 999,
    backgroundColor: C.danger,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  notifBadgeText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 11,
  },

  /* ---------- Search ---------- */
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 11 : 9,
  },

  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
    color: C.text,
    paddingVertical: 0,
  },

  clearBtn: {
    marginLeft: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },

  /* ---------- Chips ---------- */
  chipsRow: {
    flexDirection: "row",
    marginTop: 10,
  },

  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "rgba(15, 23, 42, 0.05)",
    marginRight: 10,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.06)",
  },

  chipActive: {
    backgroundColor: C.primarySoft,
    borderColor: C.primarySoftBorder,
  },

  chipText: {
    fontWeight: "900",
    color: "#111827",
  },

  chipTextActive: {
    color: C.primary,
  },

  /* ---------- List / states ---------- */
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 140, // plads til tabbar + safe area
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  helper: {
    marginTop: 10,
    color: C.muted,
    fontWeight: "700",
  },

  empty: {
    flex: 1,
    padding: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(15, 23, 42, 0.05)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: C.text,
    marginBottom: 8,
    textAlign: "center",
  },
  emptySub: {
    textAlign: "center",
    color: C.muted,
    lineHeight: 20,
    fontWeight: "500",
    maxWidth: 280,
  },

  /* ---------- Conversation row ---------- */
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 12,

    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  rowUnread: {
    borderColor: "rgba(10, 132, 255, 0.25)",
    backgroundColor: "rgba(10, 132, 255, 0.03)",
  },

  avatar: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "rgba(10, 132, 255, 0.10)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  avatarUnread: {
    backgroundColor: "rgba(10, 132, 255, 0.16)",
  },

  avatarText: {
    color: C.primary,
    fontWeight: "900",
    fontSize: 16,
  },

  avatarTextUnread: {
    color: C.primary,
  },

  avatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 16,
  },

  rowBody: {
    flex: 1,
    minWidth: 0,
  },

  rowTop: {
    flexDirection: "row",
    alignItems: "center",
  },

  rowTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "900",
    color: C.text,
    paddingRight: 10,
  },

  rowTitleUnread: {
    color: "#0B1220",
  },

  rowRight: {
    flexDirection: "row",
    alignItems: "center",
  },

  time: {
    fontSize: 12,
    color: C.muted,
    fontWeight: "700",
  },

  timeUnread: {
    color: "#334155",
    fontWeight: "900",
  },

  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.primary,
    marginLeft: 10,
  },

  unreadBadge: {
    minWidth: 22,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },

  unreadBadgeText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 11,
  },

  rowService: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: "700",
    color: C.primary,
    opacity: 0.75,
    letterSpacing: 0.1,
  },

  rowSub: {
    marginTop: 3,
    fontSize: 13,
    color: C.sub,
    fontWeight: "700",
  },

  rowSubUnread: {
    color: "#0F172A",
    fontWeight: "800",
  },

  /* ---------- Notifications modal ---------- */
  notifOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    justifyContent: "flex-start",
    paddingTop: 90,
    paddingHorizontal: 16,
  },

  notifSheet: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.10)",
    overflow: "hidden",
    maxHeight: "80%",
  },

  notifHeader: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15, 23, 42, 0.08)",
  },
  notifHeaderActions: {
    flexDirection: "row",
    alignItems: "center",
  },

  notifTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },

  notifActionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(15, 23, 42, 0.06)",
  },

  notifActionText: {
    fontWeight: "900",
    fontSize: 12,
    color: C.text,
  },

  notifCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(15, 23, 42, 0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  notifCloseBtnWithMargin: {
    marginLeft: 10,
  },

  notifLoading: { padding: 18, alignItems: "center" },
  notifLoadingText: { marginTop: 10, fontWeight: "800", opacity: 0.65 },

  notifEmpty: { padding: 18, alignItems: "center" },
  notifEmptyTitle: { fontSize: 14, fontWeight: "900", color: C.text },
  notifEmptySub: { marginTop: 6, color: C.muted, textAlign: "center", fontWeight: "700" },

  notifList: { padding: 10 },

  notifRow: {
    flexDirection: "row",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.08)",
    backgroundColor: "#FFFFFF",
    marginBottom: 10,
  },

  notifRowUnread: {
    borderColor: "rgba(10, 132, 255, 0.25)",
    backgroundColor: "rgba(10, 132, 255, 0.05)",
  },

  notifDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  notifDotOn: { backgroundColor: C.primary },
  notifDotOff: { backgroundColor: "rgba(15, 23, 42, 0.18)" },

  notifRowTitle: { fontWeight: "900", color: C.text },
  notifRowBody: { marginTop: 2, color: "#334155", fontWeight: "700" },
  notifRowContent: { flex: 1, minWidth: 0 },
});
