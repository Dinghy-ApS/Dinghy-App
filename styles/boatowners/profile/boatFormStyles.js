// styles/boatowners/profile/boatFormStyles.js
import { StyleSheet, Platform } from "react-native";

/* Airbnb-ish palette */
const C = {
  bg: "#F6F7FB",
  surface: "#FFFFFF",
  border: "rgba(15, 23, 42, 0.10)",
  borderSoft: "rgba(15, 23, 42, 0.06)",

  text: "#0F172A",
  muted: "#64748B",
  sub: "#334155",

  primary: "#0A84FF",
  primarySoft: "#EEF6FF",
  primarySoftBorder: "#D7E9FF",

  danger: "#EF4444",
};

/* Spacing */
const S = {
  pagePadH: 16,
  pagePadV: 12,
  cardPad: 14,
  gap: 12,
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },

  container: {
    paddingHorizontal: S.pagePadH,
    paddingTop: S.pagePadV,
    paddingBottom: 28,
  },

  title: {
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.4,
    color: C.text,
    marginBottom: 12,
  },

  imageLabel: {
    color: C.sub,
    fontWeight: "900",
    marginBottom: 8,
    marginTop: 2,
  },

  imagePreviewCard: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
  },

  boatImage: {
    width: "100%",
    height: 190,
  },

  boatImagePlaceholder: {
    width: "100%",
    height: 190,
    backgroundColor: "rgba(15, 23, 42, 0.04)",
  },

  imageActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    marginBottom: 12,
  },

  imageActionBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
    backgroundColor: C.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },

  imageActionBtnText: {
    color: C.primary,
    fontWeight: "900",
  },

  imageActionDanger: {
    borderColor: "rgba(239, 68, 68, 0.35)",
    backgroundColor: "rgba(239, 68, 68, 0.08)",
  },

  imageActionDangerText: {
    color: C.danger,
  },

  imagePendingRemove: {
    color: C.muted,
    fontWeight: "700",
    marginBottom: 12,
    marginTop: -4,
  },

  /* -------- Inputs -------- */
  input: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 12,
    fontSize: 16,
    fontWeight: "700",
    color: C.text,
    marginBottom: S.gap,

    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.04,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 1 },
      default: {},
    }),
  },

  /* -------- 2 columns row (optional) -------- */
  row: {
    flexDirection: "row",
    gap: 12,
    marginBottom: S.gap,
  },
  col: { flex: 1 },

  /* -------- Type selector -------- */
  typeRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: S.gap,
    marginTop: 2,
  },

  typeBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },

  typeBtnActive: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },

  typeBtnInactive: {
    backgroundColor: C.surface,
    borderColor: C.border,
  },

  typeBtnText: {
    fontWeight: "900",
    fontSize: 15,
  },

  typeBtnTextActive: { color: "#FFFFFF" },
  typeBtnTextInactive: { color: C.text },

  /* -------- Switch row -------- */
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 2,
    marginBottom: 16,

    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.03,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 1 },
      default: {},
    }),
  },

  switchLabel: {
    color: C.text,
    fontWeight: "700",
    fontSize: 16,
  },

  /* -------- Save button -------- */
  saveBtn: {
    backgroundColor: C.primary,
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },

  saveBtnDisabled: { opacity: 0.75 },

  saveBtnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  saveBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
    letterSpacing: 0.2,
  },

  /* ---------- Success modal ---------- */
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },

  modalCard: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(15, 23, 42, 0.10)",
  },

  modalBadge: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: C.primarySoft,
    borderWidth: 1,
    borderColor: C.primarySoftBorder,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 10,
  },

  modalBadgeText: {
    fontSize: 26,
    fontWeight: "900",
    color: C.primary,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: C.text,
    textAlign: "center",
    marginBottom: 6,
  },

  modalSubtitle: {
    fontSize: 14,
    color: C.muted,
    textAlign: "center",
    lineHeight: 20,
    fontWeight: "700",
    marginBottom: 14,
  },

  modalBtnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },

  modalPrimaryBtn: {
    flex: 1,
    backgroundColor: C.primary,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  modalPrimaryText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },

  modalSecondaryBtn: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.04)",
    borderWidth: 1,
    borderColor: C.borderSoft,
    paddingVertical: 12,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  modalSecondaryText: {
    color: C.text,
    fontWeight: "900",
    fontSize: 15,
  },
  /* ---------- Validation ---------- */
  inputError: {
    borderColor: "#EF4444",
  },
  errorText: {
    marginTop: -8,
    marginBottom: 10,
    color: "#EF4444",
    fontWeight: "800",
  },

  errorBanner: {
    backgroundColor: "rgba(239, 68, 68, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(239, 68, 68, 0.25)",
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  errorBannerTitle: {
    color: "#0F172A",
    fontWeight: "900",
    marginBottom: 4,
    fontSize: 14,
  },
  errorBannerText: {
    color: "#991B1B",
    fontWeight: "800",
    lineHeight: 20,
  },
  errorBannerBtn: {
    marginTop: 10,
    alignSelf: "flex-start",
    backgroundColor: "#EF4444",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  errorBannerBtnText: {
    color: "#fff",
    fontWeight: "900",
  },

  requiredHint: {
    marginTop: 10,
    marginBottom: 6,
    color: "#64748B",
    fontWeight: "700",
    textAlign: "center",
  },

});
