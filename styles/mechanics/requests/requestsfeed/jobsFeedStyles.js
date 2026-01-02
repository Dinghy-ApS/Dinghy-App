// /styles/mechanics/jobsFeedStyles.js
import { StyleSheet } from "react-native";

const COLORS = {
  bg: "#F3F4F6",
  card: "#FFFFFF",
  text: "#111827",
  sub: "#6B7280",
  border: "#E5E7EB",
  accent: "#184E6E",
  accent2: "#0B5FA5",
  noticeBg: "#E6F2FF",
  noticeText: "#0B5FA5",
  radiusBg: "#FDF3E7",
  radiusText: "#B45309",
};

const styles = StyleSheet.create({
  __colors: {
    filterIcon: COLORS.accent2,
  },

  screen: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },

  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
    backgroundColor: COLORS.bg,
  },

  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },

  topRowSpacer: {
    width: 86, // matcher filter-pillens bredde ca. så titlen centreres
  },

  headerTitle: {
    fontSize: 22,
    fontWeight: "900",
    color: COLORS.text,
  },

  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  filterBtnText: {
    color: COLORS.accent2,
    fontWeight: "900",
  },

  segment: {
    flexDirection: "row",
    alignSelf: "flex-start",
    backgroundColor: "#E5E7EB",
    borderRadius: 14,
    padding: 4,
  },

  segmentBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
  },

  segmentBtnActive: {
    backgroundColor: "#FFFFFF",
  },

  segmentText: {
    color: "#374151",
    fontWeight: "800",
  },

  segmentTextActive: {
    color: COLORS.text,
  },

  notice: {
    marginHorizontal: 16,
    marginTop: 6,
    backgroundColor: COLORS.noticeBg,
    borderRadius: 12,
    padding: 12,
  },

  noticeText: {
    color: COLORS.noticeText,
    fontWeight: "700",
    lineHeight: 18,
  },

  radiusNotice: {
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: COLORS.radiusBg,
    borderRadius: 12,
    padding: 12,
  },

  radiusNoticeText: {
    color: COLORS.radiusText,
    fontWeight: "700",
  },

  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 140,
    paddingTop: 10,
  },

  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 12,
  },

  cardImage: {
    width: "100%",
    height: 160,
    borderRadius: 14,
    marginBottom: 10,
  },

  cardTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: COLORS.text,
    marginBottom: 6,
  },

  cardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },

  cardPrice: {
    fontSize: 18,
    fontWeight: "900",
    color: COLORS.text,
  },

  cardRating: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
  },

  cardDesc: {
    color: COLORS.sub,
    marginTop: 2,
    marginBottom: 8,
    lineHeight: 18,
  },

  cardMeta: {
    color: COLORS.sub,
    marginTop: 2,
  },

  btnPrimary: {
    marginTop: 12,
    backgroundColor: COLORS.accent,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
  },

  btnPrimaryText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },

  mapWrap: {
    flex: 1,
  },

  map: {
    flex: 1,
  },

  loader: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },

  loaderText: {
    color: COLORS.sub,
    fontWeight: "700",
  },

  emptyWrap: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  emptyTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: COLORS.text,
    marginBottom: 6,
    textAlign: "center",
  },

  emptySubtitle: {
    color: COLORS.sub,
    textAlign: "center",
    lineHeight: 18,
  },
});

export default styles;
