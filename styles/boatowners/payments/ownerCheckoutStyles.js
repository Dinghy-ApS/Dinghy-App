// styles/boatowners/payments/ownerCheckoutStyles.js
import { StyleSheet } from "react-native";

export const C = {
  bg:          "#EEF2F7",   // lys blå-grå baggrund
  paper:       "#FAFAF7",   // varm kvitterings-papir
  primary:     "#0A84FF",   // Dinghy blå (bruges til printer OG knap)
  primaryDark: "#0060CF",
  text:        "#0F1F2A",
  sub:         "#374151",
  muted:       "#6B7280",
  mutedLight:  "#94A3B8",
  border:      "#E2E8F0",
  hole:        "#EEF2F7",   // samme som bg → huleffekt
  led:         "#34D399",
  errorBg:     "#FEF2F2",
  errorBorder: "#FCA5A5",
  errorText:   "#991B1B",
};

export default StyleSheet.create({

  // ─── Layout ────────────────────────────────────────────────
  screen: {
    flex: 1,
    backgroundColor: C.bg,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 48,
    alignItems: "stretch",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.bg,
    gap: 4,
  },
  centerText: {
    color: C.mutedLight,
    fontSize: 13,
    marginTop: 2,
  },

  // ─── Printer-maskine ───────────────────────────────────────
  printerBody: {
    backgroundColor: C.primary,
    borderRadius: 14,
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 0,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 8,
    zIndex: 2,
  },
  printerBodyLoader: {
    width: 240,
    backgroundColor: C.primary,
    borderRadius: 14,
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 0,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 7,
  },
  printerTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  printerBrandText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#64748B",
    letterSpacing: 3,
  },
  printerLed: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: C.led,
    shadowColor: C.led,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 5,
  },
  printerSlot: {
    height: 7,
    backgroundColor: "rgba(0,0,0,0.25)",
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    marginHorizontal: -18,
  },

  // ─── Kvittering clip (maxHeight animation) ─────────────────
  receiptClip: {
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 5,
  },

  // ─── Kvitterings-papir ─────────────────────────────────────
  receipt: {
    backgroundColor: C.paper,
  },

  // ─── Perforerede kanter ────────────────────────────────────
  perforated: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    backgroundColor: C.primary,
    paddingVertical: 6,
  },
  perfHole: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.hole,
  },

  // ─── Kvitterings-header ────────────────────────────────────
  receiptHeader: {
    alignItems: "center",
    paddingTop: 24,
    paddingBottom: 20,
    paddingHorizontal: 24,
    gap: 3,
  },
  receiptLogoRow: {
    marginBottom: 8,
  },
  receiptBrand: {
    fontSize: 22,
    fontWeight: "900",
    color: C.text,
    letterSpacing: 4,
  },
  receiptType: {
    fontSize: 10,
    fontWeight: "700",
    color: C.mutedLight,
    letterSpacing: 2.5,
    marginTop: 2,
  },
  receiptDate: {
    fontSize: 13,
    color: C.muted,
    marginTop: 6,
  },

  // ─── Dashed separator ──────────────────────────────────────
  dashed: {
    color: C.border,
    fontSize: 10,
    textAlign: "center",
    letterSpacing: 2,
    paddingHorizontal: 20,
  },

  // ─── Sektioner ─────────────────────────────────────────────
  receiptSection: {
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  receiptSectionLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: C.mutedLight,
    letterSpacing: 2,
    marginBottom: 6,
  },
  receiptJobTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: C.text,
  },

  // ─── Linjeposter ───────────────────────────────────────────
  lineRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  lineLabel: {
    fontSize: 14,
    color: C.sub,
    flex: 1,
    marginRight: 12,
  },
  lineValue: {
    fontSize: 14,
    fontWeight: "700",
    color: C.text,
  },
  lineLabelMuted: {
    fontSize: 13,
    color: C.muted,
  },
  lineSubMuted: {
    fontSize: 11,
    color: C.mutedLight,
    marginTop: 2,
  },
  lineValueMuted: {
    fontSize: 13,
    color: C.muted,
  },

  // ─── Total ─────────────────────────────────────────────────
  totalLabel: {
    fontSize: 17,
    fontWeight: "900",
    color: C.text,
    letterSpacing: 0.5,
    flex: 1,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: "900",
    color: C.text,
  },

  // ─── Footer ────────────────────────────────────────────────
  receiptFooter: {
    alignItems: "center",
    paddingTop: 14,
    paddingBottom: 18,
    paddingHorizontal: 24,
    gap: 6,
  },
  receiptFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  receiptFooterText: {
    fontSize: 12,
    color: C.mutedLight,
    fontWeight: "600",
  },
  receiptFooterSmall: {
    fontSize: 11,
    color: C.mutedLight,
    textAlign: "center",
    lineHeight: 17,
  },

  // ─── Fejl ──────────────────────────────────────────────────
  errorBox: {
    backgroundColor: C.errorBg,
    borderWidth: 1,
    borderColor: C.errorBorder,
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  errorTitle: { color: C.errorText, fontWeight: "700", marginBottom: 4 },
  errorText:  { color: C.errorText, fontSize: 14 },

  // ─── Betalingsknap ─────────────────────────────────────────
  btnWrap: {
    marginTop: 20,
  },
  payBtn: {
    backgroundColor: C.primary,
    paddingVertical: 20,
    borderRadius: 18,
    alignItems: "center",
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    elevation: 7,
  },
  payBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 18,
    letterSpacing: 0.2,
  },
  payBtnSub: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 12,
    marginTop: 4,
  },
  retryBtn: {
    backgroundColor: C.primary,
    paddingVertical: 18,
    borderRadius: 18,
    alignItems: "center",
  },
  retryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  btnDisabled: { opacity: 0.55 },
});
