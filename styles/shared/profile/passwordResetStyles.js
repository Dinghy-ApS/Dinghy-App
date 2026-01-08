// styles/shared/profile/passwordResetStyles.js
import { StyleSheet } from "react-native";

const PRIMARY = "#2F6FED"; // match jeres login-knap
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

  card: {
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 18,
    padding: 20,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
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

  input: {
    backgroundColor: INPUT_BG,
    borderWidth: 1,
    borderColor: BORDER,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 14,
    fontSize: 16,
    marginTop: 10,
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

  banner: {
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 8,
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
    fontWeight: "600",
  },
});
