// /styles/mechanics/providerMessagesHomeStyles.js
import { StyleSheet, Platform } from "react-native";

const colors = {
  bg: "#F6F7FB",
  card: "#FFFFFF",
  border: "rgba(15, 23, 42, 0.08)",
  text: "#0F172A",
  muted: "#64748B",
  sub: "#334155",
  accent: "#2563EB",
};

export default StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },

  listContent: {
    padding: 16,
    paddingBottom: 24,
  },

  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  helper: {
    marginTop: 10,
    color: colors.muted,
  },

  empty: {
    flex: 1,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 6,
  },
  emptySub: {
    textAlign: "center",
    color: colors.muted,
    lineHeight: 20,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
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

  avatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(37, 99, 235, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  avatarText: {
    color: colors.accent,
    fontWeight: "900",
    fontSize: 16,
  },

  cardBody: {
    flex: 1,
    minWidth: 0,
  },

  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "900",
    color: colors.text,
  },

  time: {
    fontSize: 12,
    color: colors.muted,
  },

  cardSub: {
    marginTop: 4,
    fontSize: 13,
    color: colors.sub,
  },
});
