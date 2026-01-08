// styles/shared/chat/messagesHomeStyles.js
import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F6F7FB",
  surface: "#FFFFFF",
  border: "rgba(15, 23, 42, 0.08)",
  text: "#0F172A",
  muted: "#64748B",
  sub: "#334155",
  accent: "#0B5FA5",
};

export default StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },

  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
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

  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 10 : 8,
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
  },

  chipActive: {
    backgroundColor: "#111827",
  },

  chipText: {
    fontWeight: "800",
    color: "#111827",
  },

  chipTextActive: {
    color: "#FFFFFF",
  },

  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 120, // plads til “pill” tab bar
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
  },

  empty: {
    flex: 1,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: C.text,
    marginBottom: 6,
  },
  emptySub: {
    textAlign: "center",
    color: C.muted,
    lineHeight: 20,
  },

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
    }),
  },

  rowUnread: {
    borderColor: "rgba(11, 95, 165, 0.25)",
  },

  avatar: {
    width: 46,
    height: 46,
    borderRadius: 16,
    backgroundColor: "rgba(11, 95, 165, 0.10)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  avatarUnread: {
    backgroundColor: "rgba(11, 95, 165, 0.16)",
  },

  avatarText: {
    color: C.accent,
    fontWeight: "900",
    fontSize: 16,
  },

  avatarTextUnread: {
    color: C.accent,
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
  },

  timeUnread: {
    color: "#334155",
    fontWeight: "700",
  },

  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.accent,
    marginLeft: 10,
  },

  unreadBadge: {
    minWidth: 22,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 999,
    backgroundColor: C.accent,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },

  unreadBadgeText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 11,
  },

  rowSub: {
    marginTop: 4,
    fontSize: 13,
    color: C.sub,
  },

  rowSubUnread: {
    color: "#0F172A",
    fontWeight: "700",
  },
});
