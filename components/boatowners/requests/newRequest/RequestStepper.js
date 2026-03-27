// components/boatowners/requests/newRequest/RequestStepper.js
import React, { useMemo, useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import styles from "../../../../styles/boatowners/requests/newRequestStyles";

const DOT_SIZE = 32;

/**
 * Props:
 *   steps    – string[]         list of step labels
 *   step     – number           current step index (0-based)
 *   onJumpTo – (idx: number) => void   called when user taps a completed step
 */
export default function RequestStepper({ steps, step, onJumpTo }) {
  const [stepperWidth, setStepperWidth] = useState(0);

  const usableTrackWidth = useMemo(() => Math.max(0, stepperWidth - DOT_SIZE), [stepperWidth]);

  const fillWidth = useMemo(() => {
    if (steps.length <= 1) return 0;
    const t = Math.min(1, step / (steps.length - 1));
    return Math.min(usableTrackWidth, Math.max(0, usableTrackWidth * t));
  }, [step, steps.length, usableTrackWidth]);

  return (
    <View
      style={styles.progressWrap}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w && w !== stepperWidth) setStepperWidth(w);
      }}
    >
      <View pointerEvents="none" style={styles.progressTrack} />
      <View pointerEvents="none" style={[styles.progressFill, { width: fillWidth }]} />

      <View style={styles.progressRow}>
        {steps.map((title, idx) => {
          const isSummary = step >= steps.length;
          const done = isSummary ? true : idx < step;
          const active = isSummary ? false : idx === step;
          const canJump = idx < step;

          return (
            <TouchableOpacity
              key={title}
              style={styles.progressItem}
              activeOpacity={canJump ? 0.7 : 1}
              onPress={() => canJump && onJumpTo(idx)}
              disabled={!canJump}
            >
              <View
                style={[
                  styles.progressDot,
                  done && styles.progressDotDone,
                  active && styles.progressDotActive,
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={16} color={styles._stepOnDone.color} />
                ) : (
                  <Text style={[styles.progressNumber, active && styles.progressNumberActive]}>
                    {idx + 1}
                  </Text>
                )}
              </View>

              <Text
                style={[
                  styles.progressLabel,
                  active && styles.progressLabelActive,
                  done && styles.progressLabelDone,
                ]}
                numberOfLines={2}
              >
                {title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
