// styles/shared/profile/loginStyles.js
import { StyleSheet, Platform } from "react-native";

const MAX_WIDTH = 420;
const BRAND_BLUE = "#2FA3E8";

export default StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },

  scrollContent: {
    flexGrow: 1,
    justifyContent: "flex-start",
    paddingHorizontal: 14,
    paddingTop: 2,
    paddingBottom: 16,
  },

  // ✅ når keyboard er åbent: undgå at content bliver skubbet ALT for langt op
  scrollContentKeyboard: {
    justifyContent: "flex-start",
    paddingTop: 0,
    paddingBottom: 24,
  },

  layout: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    alignItems: "center",
    marginTop: -38,
  },
  layoutKeyboard: {
    marginTop: -96,
  },
  logoSurface: {
    width: "100%",
    backgroundColor: "transparent",
    paddingHorizontal: 10,
    paddingVertical: 0,
    marginBottom: -22,
  },
  logoSurfaceKeyboard: {
    paddingVertical: 0,
    marginBottom: -30,
  },
  logoHeroSingle: {
    width: "100%",
    resizeMode: "contain",
    borderRadius: 16,
  },

  formCard: {
    width: "100%",
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: 0,
    paddingHorizontal: 18,
    paddingTop: 0,
    paddingBottom: 20,
    borderWidth: 0,
    marginTop: -10,
  },
  formCardKeyboard: {
    paddingTop: 0,
    marginTop: -18,
  },
  card: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.76)",
    ...Platform.select({
      ios: {
        shadowColor: "#0B1220",
        shadowOpacity: 0.2,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      },
      android: {
        elevation: 8,
      },
      default: {},
    }),
  },

  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0B1220",
    marginBottom: 4,
    textAlign: "center",
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#5B6775",
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 14,
  },

  socialContainer: {
    width: "100%",
    marginBottom: 12,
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
    fontWeight: "700",
    textTransform: "lowercase",
  },

  input: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#D6E2EE",
    backgroundColor: "#FFFFFF",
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
    backgroundColor: BRAND_BLUE,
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
    color: BRAND_BLUE,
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
