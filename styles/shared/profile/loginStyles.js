// styles/shared/profile/loginStyles.js
import { StyleSheet, Platform } from "react-native";

const MAX_WIDTH = 420;
const BRAND = "#2FA3E8";
const BRAND_DARK = "#1A8BD4";
const BG = "#EBF3FC";
const TEXT = "#0D1B2E";
const TEXT_MUTED = "#5C6E82";
const INPUT_BG = "#FFFFFF";
const INPUT_BORDER = "#D8E7F3";
const CARD_BG = "#FFFFFF";

export default StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: BG,
  },

  scrollContent: {
    flexGrow: 1,
  },

  // ─── Outer layout ──────────────────────────────────────────────
  layout: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
  },

  // Unused — kept as no-ops so component refs don't crash
  layoutKeyboard: {},
  scrollContentKeyboard: {},

  // ─── Logo section ──────────────────────────────────────────────
  logoSurface: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 28,
  },

  logoSurfaceKeyboard: {
    paddingBottom: 12,
  },

  logoHeroSingle: {
    width: "88%",
    resizeMode: "contain",
  },

  // ─── Form card ─────────────────────────────────────────────────
  formCard: {
    backgroundColor: CARD_BG,
    borderRadius: 32,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 28,
    marginHorizontal: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.12,
        shadowRadius: 28,
        shadowOffset: { width: 0, height: 8 },
      },
      android: { elevation: 6 },
    }),
  },

  formCardKeyboard: {
    paddingTop: 24,
    paddingBottom: 20,
  },

  // ─── Headings ──────────────────────────────────────────────────
  headerTitle: {
    fontSize: 26,
    fontWeight: "900",
    color: TEXT,
    marginBottom: 6,
    textAlign: "center",
    letterSpacing: -0.3,
  },

  headerSubtitle: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: "600",
    textAlign: "center",
    marginBottom: 28,
    lineHeight: 20,
  },

  // ─── Apple ─────────────────────────────────────────────────────
  socialContainer: {
    width: "100%",
    marginBottom: 4,
  },

  appleWrap: {
    width: "100%",
    marginBottom: 8,
    position: "relative",
  },

  appleButton: {
    width: "100%",
    height: 46,
    borderRadius: 14,
    backgroundColor: "#000000",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 4,
  },

  appleButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
    letterSpacing: 0.1,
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
    opacity: 0.65,
  },

  // ─── Divider ───────────────────────────────────────────────────
  dividerRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 20,
  },

  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#D8E7F3",
  },

  dividerText: {
    marginHorizontal: 12,
    fontSize: 12,
    color: TEXT_MUTED,
    fontWeight: "700",
    letterSpacing: 0.5,
  },

  // ─── Inputs ────────────────────────────────────────────────────
  input: {
    width: "100%",
    borderWidth: 1.5,
    borderColor: INPUT_BORDER,
    backgroundColor: INPUT_BG,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === "ios" ? 15 : 13,
    borderRadius: 16,
    marginBottom: 12,
    fontSize: 15,
    color: TEXT,
    fontWeight: "500",
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },

  // ─── Primary button ────────────────────────────────────────────
  primaryButton: {
    width: "100%",
    height: 54,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND,
    marginTop: 8,
    ...Platform.select({
      ios: {
        shadowColor: BRAND_DARK,
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 4 },
    }),
  },

  primaryButtonText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 16,
    letterSpacing: 0.2,
  },

  // ─── Footer links ──────────────────────────────────────────────
  linkButton: {
    marginTop: 18,
    alignSelf: "center",
  },

  linkText: {
    color: BRAND,
    fontWeight: "700",
    fontSize: 14,
    textAlign: "center",
  },

  footerText: {
    color: TEXT_MUTED,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "600",
  },

  footerTextStrong: {
    color: BRAND,
    fontWeight: "800",
  },
});
