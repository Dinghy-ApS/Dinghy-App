// styles/boatowners/profile/ownerProfileHomeStyles.js
import { StyleSheet } from "react-native";

export const colors = {
  primary: "#0a84ff",
  bg: "#F6F8FB",
  text: "#0f172a",
  textMuted: "#64748b",
  hint: "#94a3b8",
  iconMuted: "#9AA6B2",
  cardBg: "#ffffff",
  chipBg: "#EAF3FF",
  badgeBg: "#F2F7FF",
  badgeBorder: "#D6E6FF",
  borderLight: "#E6EEF5",
  danger: "#ef4444",
};

export default StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 16, paddingTop: 12 },

  pageTitle: { fontSize: 24, fontWeight: "900", color: colors.text, marginBottom: 12 },

  /* Profile card */
  profileCard: {
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileCardPressed: { opacity: 0.95, transform: [{ scale: 0.997 }] },

  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.chipBg,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  avatarPressed: { opacity: 0.9 },
  avatarImg: { width: "100%", height: "100%" },
  avatarInitials: { fontWeight: "900", fontSize: 18, color: colors.primary },

  avatarEditBadge: { position: "absolute", right: -2, bottom: -2, padding: 2 },
  avatarEditCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.badgeBg,
    borderWidth: 1,
    borderColor: colors.badgeBorder,
    alignItems: "center",
    justifyContent: "center",
  },

  profileText: { flex: 1, minWidth: 0 },
  profileName: { fontSize: 16, fontWeight: "900", color: colors.text },
  profileEmail: { marginTop: 2, fontSize: 12, color: colors.textMuted },
  profileHint: { marginTop: 4, fontSize: 11, color: colors.hint },

  /* Stats */
  statsCard: {
    marginTop: 14,
    backgroundColor: colors.cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 12,
  },
  statsRow: { flexDirection: "row", gap: 10 },
  statBox: {
    flex: 1,
    backgroundColor: "#F8FBFF",
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 16,
    padding: 12,
  },
  statBoxWide: {
    flex: 1,
    backgroundColor: "#F8FBFF",
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 16,
    padding: 12,
  },
  statLabel: { color: colors.textMuted, fontWeight: "700", fontSize: 12 },
  statValue: { marginTop: 6, fontSize: 18, fontWeight: "900", color: colors.text },

  /* Menu cards */
  card: {
    marginTop: 14,
    backgroundColor: colors.cardBg,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.borderLight,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  cardSpacer: { marginTop: 16 },

  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: colors.cardBg,
  },
  itemRowPressed: { backgroundColor: "#F3F6FA" },
  itemIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.chipBg,
    marginRight: 12,
    borderWidth: 1,
    borderColor: colors.badgeBorder,
  },
  itemLabel: { fontSize: 16, fontWeight: "600", color: colors.text },
  itemChevron: { marginLeft: "auto" },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderLight, marginLeft: 16 + 32 + 12 },

  /* Hjælp & juridisk */
  helpTitle: { fontWeight: "900", marginBottom: 10, color: colors.text, padding: 16, paddingBottom: 0 },
  supportRow: { flexDirection: "row", gap: 10, padding: 16, paddingTop: 12 },
  supportBtn: {
    flex: 1,
    backgroundColor: "#E9F2FF",
    borderColor: colors.badgeBorder,
    borderWidth: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },
  supportBtnText: { color: colors.primary, fontWeight: "900" },
  supportEmailLink: { marginTop: -4, paddingHorizontal: 16, paddingBottom: 16, alignItems: "center" },
  supportEmailText: { color: colors.primary, fontWeight: "700" },

  /* Logout */
  logoutCard: {
    marginTop: 16,
    backgroundColor: colors.cardBg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: 10,
  },
  logoutGhost: {
    width: "100%",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  logoutGhostPressed: { opacity: 0.75, transform: [{ scale: 0.997 }] },
  logoutGhostText: { color: colors.danger, fontWeight: "800", fontSize: 14 },

  deleteSection: { marginTop: 16 },
});
