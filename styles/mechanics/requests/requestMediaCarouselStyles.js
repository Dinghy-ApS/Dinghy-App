import { StyleSheet, Platform } from "react-native";

export default StyleSheet.create({
  wrap: { flex: 1 },
  scrollContent: { height: "100%" },

  center: { alignItems: "center", justifyContent: "center" },

  placeholderText: { fontWeight: "900", opacity: 0.55 },

  slide: { height: "100%" },

  // Video preview tile
  videoPreview: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },

  playBadge: {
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

  videoText: {
    marginTop: 10,
    color: "rgba(255,255,255,0.95)",
    fontWeight: "900",
  },

  videoSubText: {
    marginTop: 6,
    color: "rgba(255,255,255,0.80)",
    fontWeight: "800",
    fontSize: 12,
  },

  // Zoom badge
  zoomBadge: {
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

  zoomText: { fontWeight: "900", fontSize: 12, color: "rgba(0,0,0,0.75)" },

  // Dots
  dotsWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 14,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },

  dot: { width: 7, height: 7, borderRadius: 7 },
  dotActive: { backgroundColor: "rgba(255,255,255,0.95)" },
  dotInactive: { backgroundColor: "rgba(255,255,255,0.45)" },

  // Counter
  counterWrap: {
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

  counterText: { fontWeight: "900", fontSize: 12 },
});
