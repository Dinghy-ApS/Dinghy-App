import { StyleSheet, Platform } from "react-native";

const PRIMARY = "#0A84FF";
const PANEL_BG = "#FFFFFF";
const PRIMARY_SOFT = "#EEF6FF";
const PRIMARY_SOFT_BORDER = "#D7E9FF";

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F3F4F6" },
  map: { flex: 1 },

  topPanel: {
    position: "absolute",
    left: 12,
    right: 12,
    backgroundColor: PANEL_BG,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E6EEF3",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
      },
      android: { elevation: 3 },
    }),
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PRIMARY_SOFT,
    borderWidth: 1,
    borderColor: PRIMARY_SOFT_BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  backBtnSpacer: { width: 34, height: 34 },
  topBarTitle: { color: "#0F172A", fontSize: 18, fontWeight: "900" },
  topSubtitle: { marginTop: 8, marginBottom: 10, color: "#64748B", fontSize: 12, fontWeight: "700", lineHeight: 16 },

  panel: {
    position: "absolute",
    left: 12,
    right: 12,
    backgroundColor: PANEL_BG,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E6EEF3",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.12,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 3 },
    }),
  },

  row: { flexDirection: "row", alignItems: "center" },
  panelHeadingRow: { flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 6 },
  panelHeading: { color: "#0F172A", fontSize: 13, fontWeight: "900" },
  addr: { flex: 1, color: "#0F172A", fontSize: 14, fontWeight: "700", lineHeight: 19 },
  addrPlaceholder: { flex: 1, color: "#64748B", fontSize: 14, fontWeight: "700", lineHeight: 19 },

  btn: {
    marginTop: 12,
    backgroundColor: PRIMARY,
    borderRadius: 14,
    alignItems: "center",
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: PRIMARY,
  },
  btnDisabled: { opacity: 0.5 },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 15 },

  fab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    justifyContent: "center",
    backgroundColor: PRIMARY_SOFT,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: PRIMARY_SOFT_BORDER,
  },
  fabText: { color: PRIMARY, fontWeight: "800" },
  _primary: { color: PRIMARY },
});
