import React, { useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Pressable,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import styles, { colors } from "../../../../../styles/boatowners/requests/newRequestStyles";
import { CUSTOM_CATEGORY_KEY } from "../../../../../services/categories";

export default function ServiceStep({
  SectionHeader,
  rootOptions,
  selectedRootId,
  onPickRoot,
  customCategoryText,
  setCustomCategoryText,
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
  hasBoatSelected,
  canRequestSuggestions,
  suggestionsButtonHidden,
  onRequestSuggestions,
  onPickService,
  onPickSuggestion,
  findLeafForSuggestion,
  requestTitle,
  setRequestTitle,
}) {
  const selectedService = selectedServices[0] || null;
  const visibleLeaves = useMemo(
    () => (serviceQuery.trim() ? filteredLeaves : leaves.slice(0, 8)),
    [filteredLeaves, leaves, serviceQuery]
  );

  const hasNoResults = serviceQuery.trim().length > 0 && visibleLeaves.length === 0;
  const dropdownHasContent = visibleLeaves.length > 0 || hasNoResults;
  const showDropdown =
    (serviceSearchFocused || selectedServices.length === 0) && dropdownHasContent;

  const closeDropdown = () => setServiceSearchFocused(false);

  return (
    <View style={styles.card}>
      <SectionHeader icon="construct-outline" title="Service & titel" />

      <Text style={styles.titleSectionLabel}>Vælg kategori</Text>
      <View style={[styles.serviceChipsRow, { marginBottom: 14 }]}>
        {rootOptions.map((root) => {
          const active = String(root.id) === String(selectedRootId || "");
          return (
            <TouchableOpacity
              key={root.id}
              style={[
                styles.serviceChip,
                active && { backgroundColor: colors.primary, borderColor: colors.primary },
              ]}
              onPress={() => onPickRoot(root.id)}
              activeOpacity={0.85}
            >
              <Ionicons
                name={root.icon || "construct-outline"}
                size={14}
                color={active ? "#FFFFFF" : colors.primary}
                style={styles.serviceChipRemove}
              />
              <Text style={[styles.serviceChipText, active && { color: "#FFFFFF" }]}>{root.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Problem 1: Transparent backdrop — closes dropdown on tap outside */}
      {showDropdown && (
        <Pressable
          style={[StyleSheet.absoluteFillObject, localStyles.backdrop]}
          onPress={closeDropdown}
        />
      )}

      {/* Problem 2: Search field — always at top, above backdrop */}
      <View style={localStyles.searchLayer}>
        <Text style={styles.titleSectionLabel}>Vælg underkategori</Text>
        <View style={styles.inputWrapper}>
          <View style={styles.inputRow}>
            <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
            <TextInput
              placeholder="Søg fx 'impeller', 'bundmaling'…"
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
      </View>

      {/* Problem 2+3+4: Dropdown directly under search field */}
      {showDropdown && (
        <View style={[styles.serviceList, localStyles.dropdownLayer]}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled">
            {/* Problem 4: Empty state */}
            {hasNoResults ? (
              <View style={styles.serviceListEmpty}>
                <Text style={styles.serviceListEmptyText}>
                  Ingen resultater for '{serviceQuery.trim()}' — prøv et andet ord
                </Text>
              </View>
            ) : (
              visibleLeaves.map((leaf, idx) => {
                const active = selectedServiceIds.has(String(leaf.id));
                const isLast = idx === visibleLeaves.length - 1;
                const isEven = idx % 2 === 0;

                return (
                  <TouchableOpacity
                    key={leaf.id}
                    style={[
                      styles.serviceListRow,
                      /* Problem 3: Alternating row background */
                      isEven ? styles.serviceListRowEven : styles.serviceListRowOdd,
                      active && styles.serviceListRowSelected,
                      isLast && styles.serviceListRowLast,
                    ]}
                    onPress={() => onPickService(leaf)}
                    activeOpacity={0.85}
                  >
                    {/* Problem 3: Blue checkmark / gray circle */}
                    <Ionicons
                      name={active ? "checkmark-circle" : "ellipse-outline"}
                      size={20}
                      color={active ? colors.primary : "#C2CDD6"}
                    />
                    <Text
                      style={[styles.serviceListName, active && styles.serviceListNameSelected]}
                      numberOfLines={1}
                    >
                      {leaf.name}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>
        </View>
      )}

      {/* Problem 2: Selected services chips with label */}
      {selectedServices.length > 0 && (
        <View style={styles.selectedServicesSection}>
          <Text style={styles.selectedServicesLabel}>Valgt kategori:</Text>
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
        </View>
      )}

      {selectedService?.id === CUSTOM_CATEGORY_KEY && (
        <>
          <Text style={styles.titleSectionLabel}>Beskriv kategori</Text>
          <View style={styles.inputWrapper}>
            <View style={styles.inputRow}>
              <Ionicons name="create-outline" size={18} color={styles._iconMuted.color} />
              <TextInput
                style={styles.input}
                placeholder="Fx Andet elektrisk arbejde"
                value={customCategoryText}
                onChangeText={setCustomCategoryText}
                returnKeyType="done"
              />
            </View>
          </View>
        </>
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

      {/* Problem 2: Title field with separator and label */}
      <View style={styles.titleSectionSeparator} />
      <Text style={styles.titleSectionLabel}>Titel på opgave</Text>
      <View style={styles.inputWrapper}>
        <View style={styles.inputRow}>
          <Ionicons name="create-outline" size={18} color={styles._iconMuted.color} />
          <TextInput
            style={styles.input}
            placeholder="Fx Klargøring til sæsonstart"
            value={requestTitle}
            onChangeText={setRequestTitle}
            returnKeyType="done"
          />
        </View>
      </View>
    </View>
  );
}

const localStyles = StyleSheet.create({
  backdrop: {
    zIndex: 5,
  },
  searchLayer: {
    zIndex: 20,
  },
  dropdownLayer: {
    zIndex: 10,
  },
  suggestionButton: {
    marginTop: 14,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  suggestionButtonDisabled: {
    opacity: 0.7,
  },
  suggestionButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  suggestionHint: {
    marginTop: 14,
    color: styles._iconMuted.color,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
  },
});
