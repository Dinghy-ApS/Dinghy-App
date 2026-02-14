// styles/shared/chat/chatScreenStyles.js
import { StyleSheet, Platform } from "react-native";

const colors = {
  bg: "#FFFFFF",
  surface: "#F3F4F6",
  border: "#E5E7EB",
  text: "#111827",
  muted: "#6B7280",
  primary: "#0A84FF",
  primaryDisabled: "#93C5FD",
  bubbleTheirs: "#E5E7EB",
  bubbleMine: "#0A84FF",
  bubbleMineText: "#FFFFFF",

  blueSoft: "#EEF6FF",
  blueSoftBorder: "#D7E9FF",
};

export default StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1 },

  headerTitleWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    maxWidth: 230,
  },
  headerAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(10, 132, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  headerAvatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 15,
  },
  headerAvatarText: {
    color: colors.primary,
    fontWeight: "900",
    fontSize: 12,
  },
  headerTitleText: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
    maxWidth: 186,
  },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  centerText: { marginTop: 8, color: colors.muted, fontWeight: "700" },

  listContent: {
    paddingTop: 10,
    paddingHorizontal: 8,
  },

  /* Message rows */
  msgRow: { paddingVertical: 4, paddingHorizontal: 6 },
  msgRowMine: { alignItems: "flex-end" },
  msgRowTheirs: { alignItems: "flex-start" },
  msgRowInner: {
    flexDirection: "row",
    alignItems: "flex-end",
    maxWidth: "92%",
  },
  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(10, 132, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  msgAvatarLeft: { marginRight: 6 },
  msgAvatarRight: { marginLeft: 6 },
  msgAvatarImage: {
    width: "100%",
    height: "100%",
    borderRadius: 14,
  },
  msgAvatarText: {
    color: colors.primary,
    fontWeight: "900",
    fontSize: 11,
  },

  /* Bubbles */
  bubble: {
    maxWidth: "80%",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  bubbleCornerMine: { borderBottomRightRadius: 6, borderBottomLeftRadius: 16 },
  bubbleCornerTheirs: { borderBottomRightRadius: 16, borderBottomLeftRadius: 6 },

  bubbleMine: { backgroundColor: colors.bubbleMine },
  bubbleTheirs: { backgroundColor: colors.bubbleTheirs },

  bubbleText: { fontSize: 16, color: colors.text, fontWeight: "600", lineHeight: 21 },
  bubbleTextMine: { color: colors.bubbleMineText },

  time: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: "flex-end",
    color: colors.muted,
    fontWeight: "800",
  },
  timeMine: { color: "rgba(255,255,255,0.8)" },

  /* Composer */
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
    backgroundColor: colors.bg,
  },

  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.blueSoft,
    borderWidth: 1,
    borderColor: colors.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnDisabled: { opacity: 0.45 },
  iconBtnIcon: { color: colors.primary },

  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    backgroundColor: colors.surface,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.06)",
  },

  sendBtn: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  sendBtnDisabled: { backgroundColor: colors.primaryDisabled },
  sendIcon: { color: "#FFFFFF" },

  /* Attachment preview row */
  attachWrap: {
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  attachRow: { gap: 10, paddingRight: 10 },

  attachCard: {
    width: 260,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 10,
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

  attachThumb: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#EEF2F7",
  },

  attachThumbVideo: {
    width: 52,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#F6F7FB",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  attachVideoLabel: { marginTop: 2, fontWeight: "900", fontSize: 10, opacity: 0.75 },

  attachMeta: { flex: 1 },
  attachTitle: { fontWeight: "900", color: colors.text },
  attachSub: { marginTop: 2, color: colors.muted, fontWeight: "700" },

  attachRemove: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },

  /* -------- Message media (carousel inside bubble) -------- */
  msgMediaWrap: {
    width: 230,
    height: 230,
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 8,
    backgroundColor: "#EEF2F7",
  },
  msgMediaScroll: { height: "100%" },
  msgMediaSlide: { height: "100%" },
  msgMediaImage: { width: "100%", height: "100%" },

  msgVideoPreview: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  msgPlayBadge: {
    position: "absolute",
    left: 12,
    top: 12,
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  msgVideoText: { marginTop: 10, color: "rgba(255,255,255,0.95)", fontWeight: "900" },
  msgVideoSubText: {
    marginTop: 6,
    color: "rgba(255,255,255,0.80)",
    fontWeight: "800",
    fontSize: 12,
  },

  msgZoomBadge: {
    position: "absolute",
    left: 12,
    bottom: 12,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 6 : 5,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  msgZoomText: { fontWeight: "900", fontSize: 12, color: "rgba(0,0,0,0.75)" },

  msgDotsWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 14,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  msgDot: { width: 7, height: 7, borderRadius: 7 },
  msgDotActive: { backgroundColor: "rgba(255,255,255,0.95)" },
  msgDotInactive: { backgroundColor: "rgba(255,255,255,0.45)" },

  msgCounterWrap: {
    position: "absolute",
    right: 14,
    bottom: 14,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 6 : 5,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },
  msgCounterText: { fontWeight: "900", fontSize: 12 },

  msgMediaLoading: {
    width: 230,
    height: 230,
    borderRadius: 14,
    backgroundColor: "#EEF2F7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  msgMediaLoadingText: { marginTop: 8, fontWeight: "800", opacity: 0.65 },

  // tokens
  _text: { color: colors.text },
});
