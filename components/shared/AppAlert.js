// components/shared/AppAlert.js
import React from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

const PRIMARY = "#0A84FF";
const TEXT = "#0F172A";
const MUTED = "#64748B";

const ICON_MAP = {
  info:    { name: "information-circle",  bg: "#EFF6FF", color: "#2563EB" },
  success: { name: "checkmark-circle",    bg: "#ECFDF5", color: "#16A34A" },
  warning: { name: "warning",             bg: "#FFFBEB", color: "#D97706" },
  danger:  { name: "trash",               bg: "#FEF2F2", color: "#DC2626" },
  confirm: { name: "help-circle",         bg: "#EFF6FF", color: PRIMARY   },
};

/**
 * AppAlert — replaces native Alert.alert() with a branded modal.
 *
 * Props:
 *   visible    boolean
 *   type       "info" | "success" | "warning" | "danger" | "confirm"
 *   icon       optional Ionicons name override
 *   title      string
 *   message    string
 *   actions    Array<{ label, onPress, style?: "primary"|"cancel"|"destructive" }>
 *   onDismiss  called when overlay is tapped (if dismissable)
 *   dismissable boolean (default true)
 */
export default function AppAlert({
  visible = false,
  type = "info",
  icon: iconOverride,
  title,
  message,
  actions = [],
  onDismiss,
  dismissable = true,
}) {
  const iconDef = ICON_MAP[type] || ICON_MAP.info;
  const iconName = iconOverride || iconDef.name;

  const handleOverlay = () => {
    if (dismissable && onDismiss) onDismiss();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismissable ? onDismiss : undefined}
    >
      <TouchableOpacity
        style={s.overlay}
        activeOpacity={1}
        onPress={handleOverlay}
      >
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <View style={s.card}>
            {/* Icon */}
            <View style={[s.iconWrap, { backgroundColor: iconDef.bg }]}>
              <Ionicons name={iconName} size={28} color={iconDef.color} />
            </View>

            {/* Text */}
            {!!title && <Text style={s.title}>{title}</Text>}
            {!!message && <Text style={s.message}>{message}</Text>}

            {/* Buttons */}
            {actions.length > 0 && (
              <View style={[s.btnRow, actions.length > 2 && s.btnCol]}>
                {actions.map((action, i) => {
                  const btnStyle = action.style || "primary";
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[
                        s.btn,
                        actions.length <= 2 && s.btnFlex,
                        btnStyle === "cancel" && s.btnCancel,
                        btnStyle === "primary" && s.btnPrimary,
                        btnStyle === "destructive" && s.btnDestructive,
                      ]}
                      activeOpacity={0.85}
                      onPress={() => {
                        action.onPress?.();
                      }}
                    >
                      <Text
                        style={[
                          s.btnText,
                          btnStyle === "cancel" && s.btnTextCancel,
                          btnStyle === "primary" && s.btnTextPrimary,
                          btnStyle === "destructive" && s.btnTextDestructive,
                        ]}
                      >
                        {action.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    width: "100%",
    maxWidth: 340,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.18,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      android: { elevation: 12 },
    }),
  },
  iconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    color: TEXT,
    textAlign: "center",
    marginBottom: 8,
    lineHeight: 24,
  },
  message: {
    fontSize: 14,
    fontWeight: "400",
    color: MUTED,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 4,
  },
  btnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
    width: "100%",
  },
  btnCol: {
    flexDirection: "column",
  },
  btn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  btnFlex: { flex: 1 },
  btnCancel: { backgroundColor: "#F1F5F9" },
  btnPrimary: { backgroundColor: PRIMARY },
  btnDestructive: { backgroundColor: "#DC2626" },
  btnText: { fontSize: 15, fontWeight: "700" },
  btnTextCancel: { color: TEXT },
  btnTextPrimary: { color: "#fff" },
  btnTextDestructive: { color: "#fff" },
});
