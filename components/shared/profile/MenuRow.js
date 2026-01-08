// components/shared/profile/MenuRow.js
import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Feather } from "@expo/vector-icons";
import styles, { COLORS } from "../../../styles/mechanics/profile/providerProfileStyles";

export default function MenuRow({
  icon = "chevron-right",
  title,
  subtitle,
  right,
  onPress,
  danger = false,
}) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.menuRow, danger && styles.menuRowDanger]}>
      <View style={[styles.menuIconWrap, danger && styles.menuIconWrapDanger]}>
        <Feather name={icon} size={18} color={danger ? COLORS.danger : COLORS.accent} />
      </View>

      <View style={styles.menuTextWrap}>
        <Text style={[styles.menuTitle, danger && styles.menuTitleDanger]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.menuSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      <View style={styles.menuRightWrap}>
        {right ? <Text style={styles.menuRightText}>{right}</Text> : null}
        <Feather name="chevron-right" size={18} color={COLORS.muted} />
      </View>
    </TouchableOpacity>
  );
}
