// styles/shared/profile/signUpStyles.js
import { StyleSheet, Platform } from "react-native";

export default StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },

  // ScrollView content
  container: {
    flexGrow: 1,
    padding: 20,
    paddingTop: 28,
    backgroundColor: "#fff",
  },

  title: {
    fontSize: 28,
    fontWeight: "900",
    marginBottom: 18,
    textAlign: "center",
  },

  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === "ios" ? 14 : 12,
    marginBottom: 12,
    borderRadius: 12,
    fontSize: 16,
    fontWeight: "600",
    backgroundColor: "#fff",
  },

  label: { fontSize: 16, fontWeight: "800", marginBottom: 10, marginTop: 6 },

  roleContainer: { flexDirection: "row", justifyContent: "space-between", marginBottom: 18 },

  roleButton: {
    flex: 1,
    padding: 15,
    height: 52,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    marginHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
  },

  roleButtonActive: {
    borderColor: "#007bff",
    backgroundColor: "#e6f0ff",
  },

  roleText: { fontSize: 14, fontWeight: "700", color: "#555" },
  roleTextActive: { color: "#007bff", fontWeight: "900" },

  button: {
    backgroundColor: "#007bff",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
  },

  buttonText: { color: "#fff", fontWeight: "900", fontSize: 16 },

  link: { color: "#007bff", textAlign: "center", marginTop: 14, fontWeight: "800" },

  // iOS InputAccessoryView
  accessory: {
    backgroundColor: "#F3F4F6",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "flex-end",
  },
  accessoryBtn: {
    backgroundColor: "#007bff",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  accessoryBtnText: { color: "#fff", fontWeight: "900" },
});
