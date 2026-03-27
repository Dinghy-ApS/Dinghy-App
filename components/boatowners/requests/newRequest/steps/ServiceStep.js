import React, { useMemo } from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import styles, { colors } from "../../../../../styles/boatowners/requests/newRequestStyles";

export default function ServiceStep({
  SectionHeader,
  serviceQuery,
  setServiceQuery,
  serviceSearchFocused,
  setServiceSearchFocused,
  selectedServices,
  leaves,
  filteredLeaves,
  selectedServiceIds,
  suggestions,
  suggestionsLoading,
  onPickService,
  onPickSuggestion,
  findLeafForSuggestion,
  requestTitle,
  setRequestTitle,
}) {
  const visibleLeaves = useMemo(
    () => (serviceQuery.trim() ? filteredLeaves : leaves.slice(0, 8)),
    [filteredLeaves, leaves, serviceQuery]
  );

  return (
    <View style={styles.card}>
      <SectionHeader icon="construct-outline" title="Service & titel" />

      <View style={styles.inputWrapper}>
        <View style={styles.inputRow}>
          <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
          <TextInput
            placeholder="Søg fx 'motor', 'polering'…"
            value={serviceQuery}
            onChangeText={setServiceQuery}
            style={styles.input}
            returnKeyType="search"
            onFocus={() => setServiceSearchFocused(true)}
            onBlur={() => setTimeout(() => setServiceSearchFocused(false), 150)}
          />
          {serviceQuery.length > 0 && (
            <TouchableOpacity onPress={() => setServiceQuery("")} activeOpacity={0.7}>
              <Ionicons name="close-circle" size={18} color={styles._iconMuted.color} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {serviceSearchFocused && visibleLeaves.length > 0 && (
        <View style={styles.serviceList}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {visibleLeaves.map((leaf, idx) => {
              const active = selectedServiceIds.has(String(leaf.id));
              const isLast = idx === visibleLeaves.length - 1;

              return (
                <TouchableOpacity
                  key={leaf.id}
                  style={[
                    styles.serviceListRow,
                    active && styles.serviceListRowSelected,
                    isLast && styles.serviceListRowLast,
                  ]}
                  onPress={() => onPickService(leaf)}
                  activeOpacity={0.85}
                >
                  <Ionicons
                    name={active ? "checkmark-circle" : "ellipse-outline"}
                    size={18}
                    color={active ? styles._iconPrimary.color : styles._iconMuted.color}
                  />
                  <Text style={[styles.serviceListName, active && styles.serviceListNameSelected]} numberOfLines={1}>
                    {leaf.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {selectedServices.length > 0 && (
        <View style={styles.serviceChipsRow}>
          {selectedServices.map((service) => (
            <TouchableOpacity
              key={service.id}
              style={styles.serviceChip}
              onPress={() => onPickService(service)}
              activeOpacity={0.8}
            >
              <Text style={styles.serviceChipText}>{service.name}</Text>
              <Ionicons
                name="close-circle"
                size={14}
                color={styles._iconPrimary.color}
                style={styles.serviceChipRemove}
              />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {(suggestionsLoading || suggestions.length > 0) && (
        <View style={{ marginTop: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 6 }}>
            <Ionicons name="sparkles-outline" size={15} color={colors.primary} />
            <Text style={[styles.sectionTitle, { fontSize: 13, color: styles._iconMuted.color }]}>
              {suggestionsLoading ? "Henter forslag…" : "Foreslåede services til din båd"}
            </Text>
            {suggestionsLoading && <ActivityIndicator size="small" color={colors.primary} />}
          </View>

          {suggestions.length > 0 && (
            <View style={styles.serviceChipsRow}>
              {suggestions.map((suggestion, idx) => {
                const matchedLeaf = findLeafForSuggestion(suggestion.title);
                const alreadySelected = matchedLeaf
                  ? selectedServiceIds.has(String(matchedLeaf.id))
                  : false;

                return (
                  <TouchableOpacity
                    key={`${suggestion.title}-${idx}`}
                    style={[
                      styles.serviceChip,
                      alreadySelected && { opacity: 0.5 },
                      { backgroundColor: suggestion.priority === "high" ? "#FEF2F2" : "#F0F7FF" },
                    ]}
                    onPress={() => !alreadySelected && onPickSuggestion(suggestion)}
                    activeOpacity={0.8}
                    disabled={alreadySelected}
                  >
                    <Text
                      style={[
                        styles.serviceChipText,
                        { color: suggestion.priority === "high" ? "#DC2626" : colors.primary },
                      ]}
                    >
                      {suggestion.title}
                    </Text>
                    {!alreadySelected && (
                      <Ionicons
                        name="add-circle-outline"
                        size={14}
                        color={suggestion.priority === "high" ? "#DC2626" : colors.primary}
                        style={styles.serviceChipRemove}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      )}

      <View style={[styles.inputWrapper, { marginTop: 14 }]}>
        <View style={styles.inputRow}>
          <Ionicons name="create-outline" size={18} color={styles._iconMuted.color} />
          <TextInput
            style={styles.input}
            placeholder="Titel – fx Klargøring til sæsonstart"
            value={requestTitle}
            onChangeText={setRequestTitle}
            returnKeyType="done"
          />
        </View>
      </View>
    </View>
  );
}
