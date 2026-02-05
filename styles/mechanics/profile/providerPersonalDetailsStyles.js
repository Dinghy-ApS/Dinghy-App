import { StyleSheet, Platform } from "react-native";

const PRIMARY = "#0A84FF";

export default StyleSheet.create({
  _primary: {
    color: PRIMARY,
  },

  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    backgroundColor: "#F3F6FA",
  },

  header: {
    fontSize: 24,
    fontWeight: "800",
    color: PRIMARY,
    textAlign: "center",
    marginBottom: 16,
    letterSpacing: 0.2,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.08,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 4 },
    }),
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.06)",
  },

  row: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E7EEF3",
  },
  rowLast: {
    borderBottomWidth: 0,
  },

  label: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY,
    marginBottom: 4,
  },

  value: {
    fontSize: 16,
    color: "#111827",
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
