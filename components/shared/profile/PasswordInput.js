// components/shared/profile/PasswordInput.js
import React, { useState, forwardRef } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";

// ─── Styrke-beregning ────────────────────────────────────────────────────────
export function calcPasswordStrength(pw = "") {
  const s = String(pw);
  let score = 0;
  if (s.length >= 8)  score++;
  if (s.length >= 12) score++;
  if (/[A-Z]/.test(s)) score++;
  if (/[0-9]/.test(s)) score++;
  if (/[^A-Za-z0-9]/.test(s)) score++;

  if (score <= 1) return { level: 0, label: "Svag",   color: "#EF4444" };
  if (score <= 2) return { level: 1, label: "Middel", color: "#F59E0B" };
  return            { level: 2, label: "Stærk",  color: "#22C55E" };
}

export function isPasswordStrong(pw = "") {
  const s = String(pw);
  return s.length >= 8 && /[A-Z]/.test(s) && /[0-9]/.test(s);
}

// ─── Krav-række ─────────────────────────────────────────────────────────────
function Req({ met, text }) {
  return (
    <View style={s.reqRow}>
      <Feather
        name={met ? "check-circle" : "circle"}
        size={13}
        color={met ? "#22C55E" : "#9CA3AF"}
      />
      <Text style={[s.reqText, met && s.reqTextMet]}>{text}</Text>
    </View>
  );
}

// ─── Styrke-bar ──────────────────────────────────────────────────────────────
function StrengthBar({ active, color }) {
  return (
    <View
      style={[
        s.bar,
        { backgroundColor: active ? color : "#E5E7EB" },
      ]}
    />
  );
}

// ─── Komponent ───────────────────────────────────────────────────────────────
const PasswordInput = forwardRef(function PasswordInput(
  {
    value = "",
    onChangeText,
    placeholder = "Adgangskode",
    editable = true,
    showStrength = false,   // vis styrke-indikator under feltet
    inputStyle,             // override til selve TextInput
    containerStyle,
    textContentType = "password",
    returnKeyType = "done",
    onSubmitEditing,
    blurOnSubmit,
    autoComplete,
  },
  ref
) {
  const [visible, setVisible] = useState(false);
  const strength = showStrength ? calcPasswordStrength(value) : null;
  const hasInput = value.length > 0;

  return (
    <View style={[s.wrapper, containerStyle]}>
      {/* Input + øje */}
      <View style={s.inputRow}>
        <TextInput
          ref={ref}
          style={[s.input, inputStyle]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          secureTextEntry={!visible}
          editable={editable}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          blurOnSubmit={blurOnSubmit}
          textContentType={textContentType}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity
          onPress={() => setVisible((v) => !v)}
          style={s.eyeBtn}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          activeOpacity={0.7}
        >
          <Feather
            name={visible ? "eye-off" : "eye"}
            size={18}
            color="#9CA3AF"
          />
        </TouchableOpacity>
      </View>

      {/* Styrke-indikator */}
      {showStrength && hasInput && (
        <View style={s.strengthWrap}>
          {/* Tre barer */}
          <View style={s.bars}>
            <StrengthBar active={strength.level >= 0} color={strength.color} />
            <StrengthBar active={strength.level >= 1} color={strength.color} />
            <StrengthBar active={strength.level >= 2} color={strength.color} />
          </View>
          <Text style={[s.strengthLabel, { color: strength.color }]}>
            {strength.label}
          </Text>

          {/* Krav */}
          <View style={s.reqs}>
            <Req met={value.length >= 8}     text="Mindst 8 tegn" />
            <Req met={/[A-Z]/.test(value)}   text="Mindst ét stort bogstav" />
            <Req met={/[0-9]/.test(value)}   text="Mindst ét tal" />
            <Req met={/[^A-Za-z0-9]/.test(value)} text="Specialtegn (anbefalet)" />
          </View>
        </View>
      )}
    </View>
  );
});

export default PasswordInput;

// ─── Styles ──────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  wrapper: {
    width: "100%",
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#D0E4FF",
    borderRadius: 16,
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  input: {
    flex: 1,
    paddingVertical: Platform.OS === "ios" ? 15 : 13,
    fontSize: 15,
    fontWeight: "500",
    color: "#0D1B2E",
  },
  eyeBtn: {
    paddingLeft: 10,
    paddingVertical: 4,
  },

  // Styrke
  strengthWrap: {
    marginTop: 8,
    paddingHorizontal: 2,
  },
  bars: {
    flexDirection: "row",
    gap: 5,
    marginBottom: 5,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  strengthLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 8,
  },

  // Krav
  reqs: {
    gap: 5,
  },
  reqRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reqText: {
    fontSize: 12,
    color: "#9CA3AF",
  },
  reqTextMet: {
    color: "#374151",
  },
});
