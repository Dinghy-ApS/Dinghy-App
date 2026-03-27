import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import styles from "../../../../../styles/boatowners/requests/newRequestStyles";

export default function BoatStep({
  SectionHeader,
  boats,
  boatId,
  boatSelectorOpen,
  setBoatId,
  setBoatSelectorOpen,
  goToMyBoats,
}) {
  const selectedBoatName = boats.find((boat) => boat.id === boatId)?.name || "Vælg båd";

  return (
    <View style={styles.card}>
      <SectionHeader icon="boat-outline" title="Båd" />

      {boats.length === 0 ? (
        <View style={styles.emptyBoatWrap}>
          <Text style={styles.emptyBoatTitle}>Ingen både endnu</Text>
          <Text style={styles.emptyBoatText}>
            For at oprette en serviceopgave skal du først tilføje en båd under "Mine både".
          </Text>

          <TouchableOpacity
            onPress={goToMyBoats}
            style={[styles.primaryBtn, { marginTop: 12 }]}
            activeOpacity={0.9}
          >
            <View style={styles.btnRow}>
              <Ionicons name="boat-outline" size={18} color={styles._iconOnPrimary.color} />
              <Text style={styles.primaryBtnText}>Gå til Mine både</Text>
            </View>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <TouchableOpacity
            style={styles.boatSelectedRow}
            onPress={() => setBoatSelectorOpen((open) => !open)}
            activeOpacity={0.85}
          >
            <Ionicons name="boat" size={18} color={styles._iconPrimary.color} />
            <Text style={styles.boatSelectedName} numberOfLines={1}>
              {selectedBoatName}
            </Text>
            <Ionicons
              name={boatSelectorOpen ? "chevron-up" : "chevron-down"}
              size={16}
              color={styles._iconMuted.color}
            />
          </TouchableOpacity>

          {boatSelectorOpen && (
            <View style={styles.boatDropdown}>
              {boats.map((boat, idx) => {
                const isActive = boatId === boat.id;

                return (
                  <TouchableOpacity
                    key={boat.id}
                    style={[
                      styles.boatDropdownRow,
                      idx < boats.length - 1 && styles.boatDropdownRowBorder,
                    ]}
                    onPress={() => {
                      setBoatId(boat.id);
                      setBoatSelectorOpen(false);
                    }}
                    activeOpacity={0.85}
                  >
                    <Ionicons
                      name={isActive ? "boat" : "boat-outline"}
                      size={16}
                      color={isActive ? styles._iconPrimary.color : styles._iconMuted.color}
                    />
                    <Text style={[styles.boatDropdownText, isActive && styles.boatDropdownTextActive]}>
                      {boat.name}
                    </Text>
                    {isActive && (
                      <Ionicons name="checkmark" size={16} color={styles._iconPrimary.color} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}
