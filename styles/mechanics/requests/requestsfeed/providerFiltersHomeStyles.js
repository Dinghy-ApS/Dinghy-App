// styles/mechanics/requests/requestsfeed/providerFiltersHomeStyles.js
import { StyleSheet, Platform } from "react-native";

export const COLORS = {
  bg: "#F6FAFF",
  card: "#FFFFFF",
  text: "#0F172A",
  sub: "#475569",
  muted: "#6B7280",
  border: "#E5EAF5",
  primary: "#0A84FF",
  chipBg: "#E6F0FF",
};

const C = COLORS;

const ELEV = Platform.select({
  ios: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  android: { elevation: 2 },
  default: { elevation: 2 },
});

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 8 : 4,
    paddingBottom: 10,
  },

  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "900",
    color: C.text,
  },
  subtitle: {
    marginTop: 4,
    color: C.sub,
    fontWeight: "700",
    lineHeight: 18,
  },

  content: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 20,
    gap: 12,
  },

  card: {
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 18,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    ...ELEV,
  },

  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    paddingRight: 10,
  },

  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 16,
    backgroundColor: C.chipBg,
    borderWidth: 1,
    borderColor: "#D6E6FF",
    alignItems: "center",
    justifyContent: "center",
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: C.text,
  },

  cardSub: {
    marginTop: 3,
    color: C.muted,
    fontWeight: "700",
    lineHeight: 18,
  },
});
