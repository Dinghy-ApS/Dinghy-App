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

  dangerBg: "#FEF2F2",
  dangerBorder: "#FECACA",
  dangerText: "#991B1B",
};

export const sliderColors = {
  minimumTrack: C.primary,
  maximumTrack: "#CFE0FF",
  thumb: C.primary,
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  /* Intro */
  introContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
  },

  introStepsCard: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  introBigTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: C.text,
    marginBottom: 12,
  },

  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },

  stepNum: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: { color: C.primary, fontWeight: "900" },

  stepTextWrap: { flex: 1 },
  stepTitle: { color: C.text, fontWeight: "900", fontSize: 15, marginBottom: 2 },
  stepDesc: { color: C.sub, fontWeight: "700", lineHeight: 18 },

  // ✅ Feather icon container (erstatter emojis)
  stepIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  stepDivider: {
    height: 1,
    backgroundColor: "#F3F4F6",
  },

  /* Form layout */
  formContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 26,
  },

  inlineError: {
    backgroundColor: C.dangerBg,
    borderWidth: 1,
    borderColor: C.dangerBorder,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  inlineErrorText: { color: C.dangerText, fontWeight: "800", lineHeight: 18 },

  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 14,
    marginBottom: 12,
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
    marginBottom: 8,
  },

  sectionTitle: { fontSize: 16, fontWeight: "900", color: C.text },
  sectionSub: { marginTop: 2, color: C.sub, fontWeight: "700", lineHeight: 18 },

  kmPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
  },
  kmPillText: { color: C.primary, fontWeight: "900" },

  label: { color: C.sub, fontWeight: "800", marginBottom: 8 },

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#fff",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },

  input: { flex: 1, fontSize: 15, fontWeight: "700", color: C.text },
  addressHintText: {
    marginTop: 8,
    marginBottom: 8,
    color: C.sub,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  addressSuggestStateRow: {
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addressSuggestStateText: {
    color: C.sub,
    fontSize: 12,
    fontWeight: "700",
  },
  addressSuggestErrorText: {
    marginBottom: 8,
    color: "#B91C1C",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  addressSuggestionsList: {
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  addressSuggestionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E8EEF5",
  },
  addressSuggestionRowLast: {
    borderBottomWidth: 0,
  },
  addressSuggestionIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.blueSoft,
    borderWidth: 1,
    borderColor: C.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  addressSuggestionTextWrap: { flex: 1 },
  addressSuggestionTitle: {
    color: C.text,
    fontSize: 13,
    fontWeight: "800",
  },
  addressSuggestionSubtitle: {
    marginTop: 2,
    color: C.sub,
    fontSize: 12,
    fontWeight: "700",
  },
  btnRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  mapBtnRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  btnBig: { flex: 1 },

  mapBtn: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  mapBtnText: { fontWeight: "900", color: "#fff", fontSize: 15 },
  outlineBtn: {
    borderWidth: 1.5,
    borderColor: C.primary,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtnText: { color: C.primary, fontWeight: "900", fontSize: 15 },

  pickedRow: { marginTop: 10, flexDirection: "row", alignItems: "center" },
  pickedLabel: { flex: 1, color: C.sub, fontWeight: "700", lineHeight: 18 },

  geoRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  geoText: { color: C.sub, fontWeight: "700" },

  presetRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  presetPill: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.border,
  },
  presetPillOn: { backgroundColor: C.blueSoft, borderColor: C.blueSoftBorder },
  presetPillText: { color: C.text, fontWeight: "900" },
  presetPillTextOn: { color: C.primary },

  /* Buttons */
  primaryBtn: {
    backgroundColor: C.primary,
    paddingVertical: 16,
    alignItems: "center",
    borderRadius: 18,
  },
  primaryBtnText: { color: "#fff", fontWeight: "900", fontSize: 16 },

  secondaryBtn: { alignItems: "center", paddingVertical: 12 },
  secondaryBtnText: { color: C.primary, fontWeight: "900" },

  // ✅ token så vi kan bruge farven i component uden at importere C
  _primary: { color: C.primary },
});
