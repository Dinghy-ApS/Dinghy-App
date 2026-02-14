// styles/boatowners/requests/newRequestStyles.js
import { StyleSheet, Platform } from "react-native";

export const colors = {
  primary: "#0a84ff",
  bg: "#F5F8FB",
  text: "#0F172A",
  border: "#D2DBE4",
  white: "#FFFFFF",
  muted: "#64748B",
  chipBg: "#EFF6FF",
  chipBorder: "#BFDBFE",
};

export default StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 14 },
  scrollContent: { paddingBottom: 200 },

  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },

  /* Header */
  headerWrap: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    marginBottom: 12,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: colors.chipBg,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTextWrap: { flex: 1 },
  header: {
    fontSize: 22,
    fontWeight: "900",
    color: colors.text,
    letterSpacing: 0.2,
  },
  headerSub: {
    marginTop: 4,
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },

  /* Cards */
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.08,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 2 },
      default: {},
    }),
  },

  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  sectionIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 999,
    backgroundColor: colors.chipBg,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: { fontSize: 16, fontWeight: "900", color: colors.text },

  label: { fontSize: 13, fontWeight: "800", color: colors.text, marginBottom: 8 },

  /* Inputs */
  inputWrapper: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  inputRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: { flex: 1, fontSize: 15, color: colors.text, fontWeight: "700" },
  inputMultiline: { minHeight: 110, textAlignVertical: "top" },

  /* Buttons */
  btnRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },

  mapBtnRow: { flexDirection: "row", gap: 10, marginTop: 6 },
  btnBig: { flex: 1 },

  primaryBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  outlineBtn: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.white,
    alignItems: "center",
  },
  primaryBtnText: { color: colors.white, fontWeight: "900", fontSize: 14 },
  outlineBtnText: { color: colors.primary, fontWeight: "900", fontSize: 14 },

  pickedRow: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  pickedLabel: { color: colors.muted, flex: 1 },

  /* Empty boat */
  emptyBoatWrap: { paddingTop: 2 },
  emptyBoatTitle: { fontSize: 14, fontWeight: "900", color: colors.text },
  emptyBoatText: { marginTop: 6, color: colors.muted, fontWeight: "700", lineHeight: 18 },

  /* Select grids */
  buttonGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  selectButton: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  selectButtonSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  selectBtnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  selectButtonText: { fontSize: 14, color: colors.text, fontWeight: "800" },
  selectButtonTextSelected: { color: colors.white },

  selectedPill: {
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  selectedPillText: { color: "#fff", fontWeight: "900", flex: 1 },

  /* Options */
  optionRow: { flexDirection: "row", gap: 10 },
  optionButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    backgroundColor: colors.white,
  },
  optionButtonSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionBtnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  optionText: { color: colors.text, fontWeight: "900" },
  optionTextSelected: { color: colors.white },

  dateCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: colors.chipBorder,
    backgroundColor: colors.chipBg,
    borderRadius: 16,
    padding: 12,
  },
  dateCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  dateCardLabelRow: { flexDirection: "row", alignItems: "center", gap: 7, flex: 1 },
  dateCardLabel: { fontSize: 12, fontWeight: "900", color: colors.muted, textTransform: "uppercase" },
  dateCardButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  dateCardButtonText: { color: colors.white, fontWeight: "900", fontSize: 12 },
  dateCardValue: { marginTop: 8, fontWeight: "900", color: colors.text, fontSize: 18 },
  dateCardHint: { marginTop: 6, color: colors.muted, fontWeight: "700", lineHeight: 17 },
  datePickerWrap: {
    marginTop: 8,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },

  /* Specific time */
  checkboxContainer: { flexDirection: "row", alignItems: "center", marginTop: 12, marginBottom: 6 },
  checkboxLabel: { marginLeft: 8, fontSize: 14, color: colors.text, fontWeight: "700" },

  timeRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  timeButton: {
    flexBasis: "48%",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: colors.white,
    gap: 4,
  },
  timeButtonSelected: { borderColor: colors.primary, backgroundColor: colors.chipBg },
  timeLabel: { fontSize: 15, fontWeight: "900", color: colors.text },
  timeLabelActive: { color: colors.primary },
  timeSub: { fontSize: 12, color: colors.muted, fontWeight: "700" },

  /* Media */
  imagesRow: { flexDirection: "row", gap: 10 },
  mediaBtn: { flex: 1 },

  attachmentsWrap: { marginTop: 12, gap: 10 },
  attachmentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 10,
    backgroundColor: colors.white,
  },
  attachmentThumb: { width: 64, height: 64, borderRadius: 12 },
  attachmentThumbVideo: {
    width: 64,
    height: 64,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.chipBg,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  attachmentVideoText: { fontWeight: "900", color: colors.primary, fontSize: 10 },
  attachmentMeta: { flex: 1 },
  attachmentTitle: { fontWeight: "900", color: colors.text },
  attachmentSub: { marginTop: 2, color: colors.muted, fontWeight: "700" },
  removeText: { color: "#EF4444", fontWeight: "900" },

  /* Stepper */
  progressWrap: {
    width: "100%",
    marginBottom: 12,
    paddingTop: 8,
  },
  progressTrack: {
    position: "absolute",
    left: 16,
    right: 16,
    top: 22,
    height: 3,
    borderRadius: 999,
    backgroundColor: colors.border,
  },
  progressFill: {
    position: "absolute",
    left: 16,
    top: 22,
    height: 3,
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  progressItem: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
  },
  progressDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  progressDotActive: {
    borderColor: colors.primary,
    backgroundColor: "#fff",
  },
  progressDotDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  progressNumber: {
    color: colors.muted,
    fontWeight: "900",
  },
  progressNumberActive: {
    color: colors.primary,
  },
  progressLabel: {
    marginTop: 6,
    textAlign: "center",
    fontSize: 11,
    lineHeight: 13,
    color: colors.muted,
    fontWeight: "800",
    width: "100%",
    paddingHorizontal: 2,
  },
  progressLabelActive: {
    color: colors.text,
    fontWeight: "900",
  },
  progressLabelDone: {
    color: colors.text,
  },

  /* Summary */
  summaryItem: { flexDirection: "row", alignItems: "flex-start", gap: 10, marginBottom: 8 },
  summaryText: { color: colors.text, flex: 1, fontWeight: "700" },
  summaryLabel: { fontWeight: "900", color: colors.text },

  /* Sticky wizard nav */
  wizardNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 30,
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === "ios" ? 22 : 14,
    backgroundColor: colors.bg,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(0,0,0,0.06)",
  },
  wizardMainRow: {
    flexDirection: "row",
    gap: 10,
  },
  wizardDraftBtn: {
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.chipBorder,
    backgroundColor: colors.chipBg,
  },
  wizardDraftBtnText: { fontWeight: "900", color: colors.primary },
  wizardBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fff",
  },
  wizardBtnDisabled: { opacity: 0.5 },
  wizardBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
  wizardBtnText: { fontWeight: "900", color: colors.text },
  wizardBtnTextPrimary: { color: "#fff" },

  /* tokens */
  _iconText: { color: colors.text },
  _iconMuted: { color: colors.muted },
  _iconPrimary: { color: colors.primary },
  _iconOnPrimary: { color: "#fff" },
  _stepOnDone: { color: "#fff" },
});
