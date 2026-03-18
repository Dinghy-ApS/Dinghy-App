// styles/boatowners/profile/chatBotStyles.js
import { Platform, StyleSheet } from "react-native";

export const colors = {
  bg: "#F6FAFF",
  card: "#FFFFFF",
  text: "#111827",
  muted: "#667085",
  primary: "#0A84FF",
  border: "#E5E7EB",
  assistantBg: "#F3F4F6",
  placeholder: "#98A2B3",
  white: "#FFFFFF",
};

const shadow = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  android: { elevation: 5 },
  default: {},
});

export default StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1 },

  /* Header */
  header: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    opacity: 0.9,
  },
  headerTitle: { fontSize: 16, fontWeight: "900", color: colors.text },

  newChatBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#D7E9FF",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
  },
  newChatText: { color: colors.primary, fontWeight: "900", fontSize: 12 },

  /* List */
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },

  /* Bubbles */
  bubbleBase: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    marginVertical: 6,
    maxWidth: "82%",
  },
  bubbleUser: { alignSelf: "flex-end", backgroundColor: colors.primary },
  bubbleAssistant: {
    alignSelf: "flex-start",
    backgroundColor: colors.assistantBg,
    borderWidth: 1,
    borderColor: "rgba(17,24,39,0.06)",
  },

  bubbleText: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "600",
  },
  bubbleTextUser: { color: colors.white, fontWeight: "700" },

  /* Composer */
  composer: {
    position: "absolute",
    left: 12,
    right: 12,
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 10,
    ...shadow,
  },

  input: {
    flex: 1,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    fontSize: 15,
    maxHeight: 120,
    color: colors.text,
    fontWeight: "600",
  },

  sendBtn: {
    marginLeft: 10,
    backgroundColor: colors.primary,
    borderRadius: 16,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    backgroundColor: "#E5E7EB",
  },

  /* Header subtitle */
  headerSub: {
    fontSize: 11,
    fontWeight: "500",
    color: colors.muted,
    marginTop: 1,
  },

  /* Typing indicator bubble */
  typingBubble: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 2,
  },
  typingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  typingText: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.muted,
  },

  /* Suggestion chips */
  suggestionsWrap: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  suggestionsContent: {
    paddingHorizontal: 12,
    gap: 8,
  },
  suggestionChip: {
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#D7E9FF",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
  },
  suggestionChipText: {
    color: colors.primary,
    fontWeight: "700",
    fontSize: 13,
  },

  /* Utilities */
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  disabled: { opacity: 0.6 },
});
