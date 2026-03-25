// styles/boatowners/payments/ownerCheckoutStyles.js
import { StyleSheet } from "react-native";

export const C = {
  bg:          "#EEF2F7",
  paper:       "#FAFAF7",
  primary:     "#0A84FF",
  primaryDark: "#0060CF",
  text:        "#0F1F2A",
  sub:         "#374151",
  muted:       "#6B7280",
  mutedLight:  "#94A3B8",
  border:      "#E2E8F0",
  hole:        "#EEF2F7",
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
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  scrollArea: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  centerText: {
    color: C.mutedLight,
    fontSize: 14,
  },

  // ─── Kvittering clip ───────────────────────────────────────
  receiptClip: {
    overflow: "hidden",
    borderRadius: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 6,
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
    paddingTop: 16,
    paddingBottom: 12,
    paddingHorizontal: 24,
    gap: 2,
  },
  receiptBrand: {
    fontSize: 20,
    fontWeight: "900",
    color: C.text,
    letterSpacing: 4,
  },
  receiptType: {
    fontSize: 9,
    fontWeight: "700",
    color: C.mutedLight,
    letterSpacing: 2.5,
    marginTop: 1,
  },
  receiptDate: {
    fontSize: 12,
    color: C.muted,
    marginTop: 4,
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
    paddingVertical: 10,
  },
  receiptSectionLabel: {
    fontSize: 9,
    fontWeight: "700",
    color: C.mutedLight,
    letterSpacing: 2,
    marginBottom: 4,
  },
  receiptJobTitle: {
    fontSize: 15,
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
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 24,
    gap: 4,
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

  // ─── Betalingsknap (fast bund) ─────────────────────────────
  btnFooter: {
    paddingHorizontal: 20,
    paddingTop: 10,
    backgroundColor: C.bg,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  payBtn: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  payBtnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 17,
    letterSpacing: 0.2,
  },
  payBtnSub: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 12,
    marginTop: 3,
  },
  retryBtn: {
    backgroundColor: C.primary,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
  },
  retryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  btnDisabled: { opacity: 0.55 },
});
