// /styles/mechanics/requests/mediaViewerStyles.js
import { StyleSheet } from "react-native";

export default StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },

  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    zIndex: 5,
  },

  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },

  headerBtnGhost: { width: 44, height: 44 },

  headerCenter: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },

  headerText: { color: "#fff", fontWeight: "900", fontSize: 13 },

  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingBottom: 18,
    paddingTop: 10,
  },

  footerText: { color: "rgba(255,255,255,0.85)", fontWeight: "800", fontSize: 12 },

  // Fallback (når params mangler)
  fallbackWrap: { flex: 1, paddingHorizontal: 14, paddingTop: 8 },
  fallbackCenter: { flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 40 },
  fallbackTitle: { marginTop: 12, color: "#fff", fontWeight: "900", fontSize: 16 },
  fallbackSub: { marginTop: 6, color: "rgba(255,255,255,0.75)", fontWeight: "700", textAlign: "center" },

  // Video
  videoRoot: { flex: 1, backgroundColor: "#000" },

  videoHeader: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 8,
    zIndex: 5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  videoHeaderCenter: {
    flex: 1,
    marginHorizontal: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.35)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },

  videoTitle: { color: "#fff", fontWeight: "900", fontSize: 13, textAlign: "center" },

  videoStage: { flex: 1, alignItems: "center", justifyContent: "center" },

  video: { width: "100%", height: "100%" },

  videoLoading: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.10)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },

  videoLoadingText: { marginTop: 8, color: "rgba(255,255,255,0.85)", fontWeight: "800", fontSize: 12 },

  videoFooter: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    paddingBottom: 18,
    paddingTop: 10,
  },
});
