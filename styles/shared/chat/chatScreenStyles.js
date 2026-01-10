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
};

export default StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex1: { flex: 1 },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  centerText: { marginTop: 8, color: colors.muted },

  listContent: { paddingVertical: 10 },

  /* Message rows */
  msgRow: { paddingVertical: 4, paddingHorizontal: 10 },
  msgRowMine: { alignItems: "flex-end" },
  msgRowTheirs: { alignItems: "flex-start" },

  /* Bubbles */
  bubble: {
    maxWidth: "80%",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  bubbleCornerMine: { borderBottomRightRadius: 2, borderBottomLeftRadius: 14 },
  bubbleCornerTheirs: { borderBottomRightRadius: 14, borderBottomLeftRadius: 2 },
  bubbleMine: { backgroundColor: colors.bubbleMine },
  bubbleTheirs: { backgroundColor: colors.bubbleTheirs },

  bubbleText: { fontSize: 16, color: colors.text },
  bubbleTextMine: { color: colors.bubbleMineText },

  time: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: "flex-end",
    color: colors.muted,
  },
  timeMine: { color: "rgba(255,255,255,0.8)" },

  /* Composer */
  composer: {
    flexDirection: "row",
    alignItems: "center",
    padding: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: 8,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  sendBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: { backgroundColor: colors.primaryDisabled },
  sendBtnText: { color: "#FFFFFF", fontWeight: "600" },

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

  /* -------- Attachment preview: video thumb -------- */
  attachThumbVideo: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#F6F7FB",
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.10)",
    alignItems: "center",
    justifyContent: "center",
  },
  attachVideoLabel: { marginTop: 2, fontWeight: "900", fontSize: 10, opacity: 0.75 },
});
