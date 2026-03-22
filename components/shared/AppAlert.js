// components/shared/AppAlert.js
// Dinghy-branded modal-alert der erstatter native Alert.alert().
//
// Props:
//   visible     boolean
//   type        "info" | "success" | "warning" | "danger" | "confirm"
//   icon        valgfrit Ionicons navn-override
//   title       string
//   message     string
//   actions     Array<{ label, onPress, style?: "primary"|"cancel"|"destructive" }>
//   onDismiss   kaldes når overlay trykkes (hvis dismissable)
//   dismissable boolean (default true)
import React, { useEffect, useRef } from "react";
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Animated,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

const PRIMARY   = "#0A84FF";
const PRIMARY_D = "#0066CC";
const TEXT      = "#0F172A";
const MUTED     = "#4B6280";
const NAVY      = "#0D2545";

// Nautiske ikoner pr. type
const ICON_MAP = {
  info:    { name: "compass-outline",    bg: "#EFF6FF", color: "#2563EB" },
  success: { name: "checkmark-circle",   bg: "#ECFDF5", color: "#16A34A" },
  warning: { name: "flag-outline",       bg: "#FFFBEB", color: "#D97706" },
  danger:  { name: "alert-circle",       bg: "#FEF2F2", color: "#DC2626" },
  confirm: { name: "anchor",             bg: "#EFF6FF", color: PRIMARY   },
};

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
  const scale   = useRef(new Animated.Value(0.88)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          tension: 170,
          friction: 10,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      scale.setValue(0.88);
      opacity.setValue(0);
    }
  }, [visible, scale, opacity]);

  const iconDef  = ICON_MAP[type] || ICON_MAP.info;
  const iconName = iconOverride || iconDef.name;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={dismissable ? onDismiss : undefined}
    >
      <TouchableOpacity
        style={s.overlay}
        activeOpacity={1}
        onPress={dismissable ? onDismiss : undefined}
      >
        {/* Stopper touch fra at boble igennem kortet */}
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <Animated.View
            style={[
              s.card,
              { transform: [{ scale }], opacity },
            ]}
          >
            {/* Nautisk dekorativ top-streg */}
            <View style={[s.topAccent, { backgroundColor: iconDef.color }]} />

            {/* Lille Dinghy-logo */}
            <View style={s.logoBar}>
              <Image
                source={require("../../assets/Dinghy-logo1.png")}
                style={s.logoMark}
                resizeMode="contain"
              />
            </View>

            {/* Type-ikon */}
            <View style={[s.iconWrap, { backgroundColor: iconDef.bg }]}>
              <Ionicons name={iconName} size={32} color={iconDef.color} />
            </View>

            {/* Tekst */}
            {!!title   && <Text style={s.title}>{title}</Text>}
            {!!message && <Text style={s.message}>{message}</Text>}

            {/* Knapper */}
            {actions.length > 0 && (
              <View style={[s.btnRow, actions.length > 2 && s.btnCol]}>
                {actions.map((action, i) => {
                  const st = action.style || "primary";
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[
                        s.btn,
                        actions.length <= 2 && s.btnFlex,
                        st === "cancel"      && s.btnCancel,
                        st === "primary"     && s.btnPrimary,
                        st === "destructive" && s.btnDestructive,
                      ]}
                      activeOpacity={0.80}
                      onPress={() => action.onPress?.()}
                    >
                      <Text
                        style={[
                          s.btnText,
                          st === "cancel"      && s.btnTextCancel,
                          st === "primary"     && s.btnTextPrimary,
                          st === "destructive" && s.btnTextDestructive,
                        ]}
                      >
                        {action.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Dinghy bølge-accent linje i bunden */}
            <View style={s.accentBar}>
              <View style={[s.accentSegment, { backgroundColor: PRIMARY_D, opacity: 0.6 }]} />
              <View style={[s.accentSegment, { backgroundColor: PRIMARY }]} />
              <View style={[s.accentSegment, { backgroundColor: PRIMARY_D, opacity: 0.6 }]} />
            </View>
          </Animated.View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(8,22,50,0.60)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 0,
    paddingBottom: 0,
    alignItems: "center",
    width: "100%",
    maxWidth: 340,
    overflow: "hidden",
    ...Platform.select({
      ios: {
        shadowColor: NAVY,
        shadowOpacity: 0.26,
        shadowRadius: 32,
        shadowOffset: { width: 0, height: 16 },
      },
      android: { elevation: 18 },
    }),
  },

  // Farvet top-streg der matcher alert-typen
  topAccent: {
    height: 4,
    width: "100%",
    marginBottom: 16,
  },

  // Lille Dinghy-logo
  logoBar: {
    marginBottom: 14,
    opacity: 0.55,
  },
  logoMark: {
    width: 64,
    height: 22,
  },

  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  title: {
    fontSize: 19,
    fontWeight: "800",
    color: NAVY,
    textAlign: "center",
    marginBottom: 8,
    lineHeight: 25,
    letterSpacing: -0.3,
  },

  message: {
    fontSize: 14,
    fontWeight: "400",
    color: MUTED,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 4,
    paddingHorizontal: 4,
  },

  btnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 22,
    width: "100%",
    paddingBottom: 22,
  },
  btnCol: {
    flexDirection: "column",
    paddingBottom: 22,
  },
  btn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  btnFlex: { flex: 1 },

  btnCancel: { backgroundColor: "#EEF4FF" },
  btnPrimary: {
    backgroundColor: PRIMARY,
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY,
        shadowOpacity: 0.38,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
      },
      android: { elevation: 5 },
    }),
  },
  btnDestructive: {
    backgroundColor: "#DC2626",
    ...Platform.select({
      ios: {
        shadowColor: "#DC2626",
        shadowOpacity: 0.32,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 5 },
      },
      android: { elevation: 5 },
    }),
  },

  btnText:            { fontSize: 15, fontWeight: "700", letterSpacing: 0.1 },
  btnTextCancel:      { color: NAVY },
  btnTextPrimary:     { color: "#fff" },
  btnTextDestructive: { color: "#fff" },

  // Tredelt bølge-bjælke i bunden
  accentBar: {
    flexDirection: "row",
    height: 4,
    width: "100%",
  },
  accentSegment: {
    flex: 1,
    height: 4,
  },
});
