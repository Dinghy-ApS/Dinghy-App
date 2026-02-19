import { StyleSheet, Platform } from "react-native";

const PRIMARY = "#0A84FF";
const PAGE_TITLE_SIZE = 24;

export default StyleSheet.create({
  _primary: {
    color: PRIMARY,
  },

  container: {
    flex: 1,
    backgroundColor: "#F3F6FA",
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },
  pageHeader: {
    marginBottom: 10,
  },
  pageTitle: {
    fontSize: PAGE_TITLE_SIZE,
    lineHeight: 30,
    fontWeight: "900",
    color: "#0F172A",
    letterSpacing: 0.2,
  },
  pageSubtitle: {
    marginTop: 4,
    color: "#64748B",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
  },

  hero: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E6EEF5",
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroTextWrap: {
    flex: 1,
  },
  heroBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EAF3FF",
    borderWidth: 1,
    borderColor: "#D6E6FF",
  },

  header: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: "800",
    color: PRIMARY,
    letterSpacing: 0.2,
  },
  subHeader: {
    marginTop: 2,
    color: "#64748B",
    fontSize: 13,
    fontWeight: "600",
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E6EEF5",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.06,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
      },
      android: { elevation: 2 },
    }),
  },

  row: {
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#E9EFF6",
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 5,
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EDF5FF",
    borderWidth: 1,
    borderColor: "#D6E6FF",
  },

  label: {
    fontSize: 13,
    fontWeight: "800",
    color: PRIMARY,
  },

  value: {
    fontSize: 21,
    fontWeight: "500",
    color: "#1E293B",
  },

  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F3F6FA",
    paddingHorizontal: 20,
  },

  emptyText: {
    color: "#111827",
    fontSize: 14,
    textAlign: "center",
  },
});
