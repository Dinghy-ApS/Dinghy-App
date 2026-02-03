// styles/shared/profile/loginStyles.js
import { StyleSheet, Platform } from "react-native";

const MAX_WIDTH = 420;

export default StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#fff",
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 24,
  },

  card: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    alignItems: "center",
  },

  headerTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0B1220",
    marginBottom: 18,
    textAlign: "center",
  },

  logoImage: {
    resizeMode: "contain",
    marginBottom: 18,
  },

  socialContainer: {
    width: "100%",
    marginBottom: 14,
  },

  appleWrap: {
    width: "100%",
    marginBottom: 10,
    position: "relative",
  },

  appleButton: {
    width: "100%",
    height: 52,
    borderRadius: 14,
  },

  // ✅ Overlay så Apple-knappen tydeligt “loader”
  appleLoadingOverlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.18)",
  },

  facebookButton: {
    width: "100%",
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1877F2",
  },

  facebookText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 15,
  },

  buttonDisabledOpacity: {
    opacity: 0.7,
  },

  dividerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },

  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#E5E7EB",
  },

  dividerText: {
    marginHorizontal: 10,
    fontSize: 12,
    color: "#6B7280",
    fontWeight: "600",
    textTransform: "lowercase",
  },

  input: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 12,
    borderRadius: 14,
    marginBottom: 12,
    fontSize: 15,
    color: "#111827",
  },

  primaryButton: {
    width: "100%",
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0B6EEF",
    marginTop: 6,
  },

  primaryButtonText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
  },

  linkButton: {
    marginTop: 14,
  },

  linkText: {
    color: "#0B6EEF",
    fontWeight: "700",
    textAlign: "center",
  },

  footerText: {
    color: "#111827",
    textAlign: "center",
    fontSize: 14,
  },

  footerTextStrong: {
    fontWeight: "800",
  },
});
