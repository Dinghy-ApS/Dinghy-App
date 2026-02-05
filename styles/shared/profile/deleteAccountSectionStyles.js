// styles/shared/profile/deleteAccountSectionStyles.js
import { StyleSheet } from "react-native";

export default StyleSheet.create({
  // Lille “farezone” wrapper uden tekst – bare så knappen ikke står helt nøgen
  container: {
    marginTop: 24,
  },

  deleteBtn: {
    backgroundColor: "#DC2626",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderWidth: 1,
    borderColor: "rgba(220,38,38,0.35)",
  },

  deleteBtnPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },

  deleteBtnLoading: {
    backgroundColor: "#F87171",
    opacity: 0.95,
  },

  deleteBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 15,
  },
});
