// styles/mechanics/requests/startTakingJobsStyles.js
import { StyleSheet, Platform } from "react-native";

const C = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",

  primary: "#0A84FF",
  blueSoft: "#EEF6FF",
  blueSoftBorder: "#D7E9FF",
};

export const sliderColors = {
  minimumTrack: C.primary,
  maximumTrack: "#CFE0FF",
  thumb: C.primary,
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 10 : 6,
  },

  header: {
    paddingBottom: 8,
  },

  stepLabel: {
    textAlign: "center",
    fontSize: 14,
    color: C.primary,
    fontWeight: "900",
    marginBottom: 8,
  },

  headerTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: C.text,
    textAlign: "center",
    marginBottom: 6,
  },

  subheader: {
    fontSize: 14,
    color: C.sub,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 10,
  },

  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 14,
    marginTop: 12,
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

  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },

  kmPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
  },

  kmPillText: {
    color: C.primary,
    fontWeight: "900",
  },

  label: {
    color: C.sub,
    fontWeight: "800",
    marginBottom: 8,
  },

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  input: {
    flex: 1,
    fontSize: 15,
    fontWeight: "700",
    color: C.text,
  },

  mapBtn: {
    marginTop: 12,
    backgroundColor: C.primary,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  mapBtnText: { fontWeight: "900", color: "#fff", fontSize: 15 },

  pickedRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  pickedLabel: {
    flex: 1,
    color: C.sub,
    fontWeight: "700",
    lineHeight: 18,
  },

  geoRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  geoText: { color: C.sub, fontWeight: "700" },

  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },

  nextBtn: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 16,
  },
  nextBtnText: { color: "#fff", fontWeight: "900", fontSize: 16 },

  skipBtn: { alignItems: "center", paddingVertical: 12 },
  skipBtnText: { color: C.primary, fontWeight: "900" },

  // lille token så du kan bruge primærfarve i component uden at importere C
  _primary: { color: C.primary },
});