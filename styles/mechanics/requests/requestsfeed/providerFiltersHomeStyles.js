// styles/mechanics/requests/requestsfeed/providerFiltersHomeStyles.js
import { StyleSheet, Platform } from "react-native";

export const COLORS = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",
  primary: "#0A84FF",
  blueSoft: "#EEF6FF",
  blueSoftBorder: "#D7E9FF",
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },

  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 10 : 6,
    paddingBottom: 10,
  },

  title: { fontSize: 22, fontWeight: "900", color: COLORS.text },

  subtitle: { marginTop: 4, color: COLORS.sub, fontWeight: "700" },

  content: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 28,
  },

  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 2 },
    }),
  },

  cardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingRight: 10,
  },

  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: COLORS.blueSoft,
    borderWidth: 1,
    borderColor: COLORS.blueSoftBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  cardTitle: { fontWeight: "900", fontSize: 16, color: COLORS.text },

  cardSub: {
    color: COLORS.sub,
    marginTop: 4,
    lineHeight: 18,
    fontWeight: "700",
  },
});