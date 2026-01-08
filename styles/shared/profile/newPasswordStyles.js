// styles/shared/profile/newPasswordStyles.js
import { StyleSheet } from "react-native";

const PRIMARY = "#2F6FED";
const BORDER = "#E6EAF2";
const INPUT_BG = "#F6F8FC";
const TEXT = "#0F172A";
const MUTED = "#64748B";

export default StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    padding: 24,
    justifyContent: "center",
  },

  title: {
    fontSize: 22,
    fontWeight: "800",
    color: TEXT,
    textAlign: "center",
    marginBottom: 8,
  },

  subtitle: {
    fontSize: 14.5,
    color: MUTED,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 14,
  },

  banner: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
    borderWidth: 1,
  },

  bannerSuccess: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },

  bannerError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },

  bannerText: {
    color: TEXT,
    textAlign: "center",
    fontWeight: "700",
    fontSize: 14,
    lineHeight: 18,
  },

  input: {
    backgroundColor: INPUT_BG,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    fontSize: 16,
    marginTop: 10,
    color: TEXT,
  },

  button: {
    backgroundColor: PRIMARY,
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 16,
  },

  buttonDisabled: {
    opacity: 0.6,
  },

  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },

  link: {
    color: PRIMARY,
    fontSize: 14,
    textAlign: "center",
    marginTop: 16,
    fontWeight: "600",
  },
});
