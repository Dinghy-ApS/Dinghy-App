// styles/mechanics/requests/requestsfeed/providerLocationRadiusStyles.js
import { StyleSheet, Platform } from "react-native";

export const COLORS = {
  bg: "#F6FAFF",
  card: "#FFFFFF",
  text: "#0F172A",
  sub: "#475569",
  muted: "#6B7280",
  border: "#E5EAF5",
  primary: "#0A84FF",
  good: "#10B981",
};

const C = COLORS;

export const sliderColors = {
  minimumTrack: C.primary,
  maximumTrack: "#D6E6FF",
  thumb: C.primary,
};

const ELEV = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  android: { elevation: 3 },
  default: { elevation: 3 },
});

export default StyleSheet.create({
  _primary: { color: C.primary },
  _muted: { color: C.muted },

  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 12,
  },

  /* ---------- Header ---------- */
  header: {
    paddingTop: 2,
    paddingBottom: 4,
  },
  stepLabel: {
    color: C.muted,
    fontWeight: "900",
    letterSpacing: 0.2,
    fontSize: 12,
    textTransform: "uppercase",
  },
  headerTitle: {
    marginTop: 4,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900",
    color: C.text,
  },
  subheader: {
    marginTop: 6,
    color: C.sub,
    fontWeight: "700",
    lineHeight: 20,
  },

  /* ---------- Cards ---------- */
  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 14,
    ...ELEV,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },

  kmPill: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "#E6F0FF",
    borderWidth: 1,
    borderColor: "#D6E6FF",
  },
  kmPillText: {
    fontWeight: "900",
    color: C.primary,
  },

  label: {
    color: C.sub,
    fontWeight: "900",
    marginBottom: 10,
  },

  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    color: C.text,
    fontWeight: "700",
    paddingVertical: 0,
  },
  addressHintText: {
    marginTop: 8,
    color: C.muted,
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 17,
  },
  addressSuggestStateRow: {
    marginTop: 8,
    marginBottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addressSuggestStateText: {
    color: C.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  addressSuggestErrorText: {
    marginTop: 8,
    marginBottom: 6,
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  addressSuggestionsList: {
    marginTop: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    backgroundColor: C.card,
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
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#D7E9FF",
    alignItems: "center",
    justifyContent: "center",
  },
  addressSuggestionTextWrap: {
    flex: 1,
  },
  addressSuggestionTitle: {
    color: C.text,
    fontSize: 13,
    fontWeight: "800",
  },
  addressSuggestionSubtitle: {
    marginTop: 2,
    color: C.muted,
    fontSize: 12,
    fontWeight: "700",
  },
  btnRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  mapBtnRow: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
  },
  btnBig: {
    flex: 1,
  },

  mapBtn: {
    backgroundColor: C.primary,
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
  },
  mapBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
  },
  outlineBtn: {
    borderRadius: 16,
    paddingVertical: 13,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: C.primary,
    backgroundColor: C.card,
  },
  outlineBtnText: {
    color: C.primary,
    fontWeight: "900",
    fontSize: 15,
  },

  pickedRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#ECFDF5",
    borderWidth: 1,
    borderColor: "#A7F3D0",
  },
  pickedLabel: {
    flex: 1,
    color: C.text,
    fontWeight: "800",
  },

  geoRow: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  geoText: {
    color: C.muted,
    fontWeight: "800",
  },

  /* ---------- Bottom bar ---------- */
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    gap: 10,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.10,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: -6 },
      },
      android: { elevation: 10 },
      default: { elevation: 10 },
    }),
  },

  nextBtn: {
    width: "100%",
    backgroundColor: C.primary,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  nextBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
  },

  skipBtn: {
    width: "100%",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#F8FAFC",
  },
  skipBtnText: {
    color: C.text,
    fontWeight: "900",
    fontSize: 15,
  },
});
