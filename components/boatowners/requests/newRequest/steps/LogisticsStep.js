import React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";

import styles, { colors } from "../../../../../styles/boatowners/requests/newRequestStyles";

export default function LogisticsStep({
  SectionHeader,
  address,
  onChangeAddress,
  addressInputRef,
  addressInputFocused,
  setAddressInputFocused,
  picked,
  addressSuggestLoading,
  addressSuggestError,
  addressSuggestions,
  applyAddressSuggestion,
  openMap,
  transportMode,
  setTransportMode,
  transportMechanicComes,
  transportOwnerDelivers,
  deliveryDistanceKm,
  setDeliveryDistanceKm,
  deliveryDistanceValue,
  distancePresets,
  selectedOption,
  setSelectedOption,
  date,
  setDate,
  showDatePicker,
  setShowDatePicker,
  minDate,
  formattedDateLong,
  onChangeDate,
  isPastDay,
}) {
  return (
    <>
      <View style={styles.card}>
        <SectionHeader icon="location-outline" title="Placering" />

        <View style={styles.inputWrapper}>
          <View style={styles.inputRow}>
            <Ionicons name="search-outline" size={18} color={styles._iconMuted.color} />
            <TextInput
              ref={addressInputRef}
              value={address}
              onChangeText={onChangeAddress}
              style={styles.input}
              returnKeyType="done"
              autoCorrect={false}
              autoCapitalize="none"
              selection={!addressInputFocused && picked ? { start: 0, end: 0 } : undefined}
              onFocus={() => setAddressInputFocused(true)}
              onBlur={() => setAddressInputFocused(false)}
            />
          </View>
        </View>
        <Text style={styles.addressHintText}>
          Skriv adresse, og eller vælg placering direkte på kortet.
        </Text>

        {addressSuggestLoading ? (
          <View style={styles.addressSuggestStateRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.addressSuggestStateText}>Søger adresser…</Text>
          </View>
        ) : null}

        {!!addressSuggestError ? (
          <Text style={styles.addressSuggestErrorText}>{addressSuggestError}</Text>
        ) : null}

        {addressSuggestions.length > 0 ? (
          <View style={styles.addressSuggestionsList}>
            {addressSuggestions.map((item, idx) => (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.addressSuggestionRow,
                  idx === addressSuggestions.length - 1 && styles.addressSuggestionRowLast,
                ]}
                activeOpacity={0.9}
                onPress={() => applyAddressSuggestion(item)}
              >
                <View style={styles.addressSuggestionIconWrap}>
                  <Ionicons name="location-outline" size={15} color={styles._iconPrimary.color} />
                </View>
                <View style={styles.addressSuggestionTextWrap}>
                  <Text style={styles.addressSuggestionTitle} numberOfLines={1}>
                    {item.shortLabel || item.label}
                  </Text>
                  {item.secondaryLabel ? (
                    <Text style={styles.addressSuggestionSubtitle} numberOfLines={1}>
                      {item.secondaryLabel}
                    </Text>
                  ) : null}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        <TouchableOpacity
          onPress={openMap}
          style={[styles.primaryBtn, styles.btnBig]}
          activeOpacity={0.9}
        >
          <View style={styles.btnRow}>
            <Ionicons name="map-outline" size={18} color={styles._iconOnPrimary.color} />
            <Text style={styles.primaryBtnText}>{picked ? "Redigér på kort" : "Vælg på kort"}</Text>
          </View>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <SectionHeader icon="swap-horizontal-outline" title="Transport" />

        <View style={styles.transportCompactRow}>
          <TouchableOpacity
            style={[
              styles.transportCompactBtn,
              transportMode === transportMechanicComes && styles.transportCompactBtnOn,
            ]}
            onPress={() => setTransportMode(transportMechanicComes)}
            activeOpacity={0.9}
          >
            <Ionicons
              name="home-outline"
              size={15}
              color={
                transportMode === transportMechanicComes
                  ? styles._iconPrimary.color
                  : styles._iconMuted.color
              }
            />
            <Text
              style={[
                styles.transportCompactText,
                transportMode === transportMechanicComes && styles.transportCompactTextOn,
              ]}
            >
              Mekaniker kommer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.transportCompactBtn,
              transportMode === transportOwnerDelivers && styles.transportCompactBtnOn,
            ]}
            onPress={() => setTransportMode(transportOwnerDelivers)}
            activeOpacity={0.9}
          >
            <Ionicons
              name="car-outline"
              size={15}
              color={
                transportMode === transportOwnerDelivers
                  ? styles._iconPrimary.color
                  : styles._iconMuted.color
              }
            />
            <Text
              style={[
                styles.transportCompactText,
                transportMode === transportOwnerDelivers && styles.transportCompactTextOn,
              ]}
            >
              Jeg afleverer
            </Text>
          </TouchableOpacity>
        </View>

        {transportMode === transportOwnerDelivers && (
          <View style={styles.transportDistanceCard}>
            <View style={styles.transportDistanceHeader}>
              <View style={styles.transportDistanceHeaderTextWrap}>
                <Text style={styles.transportDistanceLabel}>Max afstand du vil aflevere</Text>
              </View>
              <View style={styles.transportDistancePill}>
                <Text style={styles.transportDistancePillValue}>{Math.round(deliveryDistanceKm)}</Text>
                <Text style={styles.transportDistancePillUnit}>km</Text>
              </View>
            </View>

            <View style={styles.transportSliderWrap}>
              <Slider
                style={styles.transportSlider}
                value={deliveryDistanceKm}
                onValueChange={(value) => setDeliveryDistanceKm(Math.round(value))}
                minimumValue={1}
                maximumValue={200}
                step={1}
                minimumTrackTintColor={colors.primary}
                maximumTrackTintColor="#D5DFEA"
                thumbTintColor={colors.primary}
                accessibilityLabel="Maks afstand i kilometer"
              />
              <View style={styles.transportRangeMeta}>
                <Text style={styles.transportRangeMetaText}>1 km</Text>
                <Text style={styles.transportRangeMetaText}>200 km</Text>
              </View>
            </View>

            <View style={styles.transportPresetRow}>
              {distancePresets.map((km) => {
                const active = deliveryDistanceValue === km;

                return (
                  <TouchableOpacity
                    key={km}
                    onPress={() => setDeliveryDistanceKm(km)}
                    style={[styles.transportPreset, active && styles.transportPresetOn]}
                    activeOpacity={0.9}
                  >
                    <Text style={[styles.transportPresetText, active && styles.transportPresetTextOn]}>
                      {km} km
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <SectionHeader icon="calendar-outline" title="Deadline" />

        <Text style={styles.label}>Hvornår skal det ordnes?</Text>
        <View style={styles.optionRow}>
          {["På Dato", "Før Dato", "Fleksibel"].map((option) => {
            const active = selectedOption === option;

            return (
              <TouchableOpacity
                key={option}
                style={[styles.optionButton, active && styles.optionButtonSelected]}
                onPress={() => {
                  setSelectedOption(option);
                  if (option !== "Fleksibel" && isPastDay(date)) {
                    setDate(minDate);
                  }
                  setShowDatePicker(false);
                }}
                activeOpacity={0.9}
              >
                <View style={styles.optionBtnRow}>
                  <Ionicons
                    name={
                      option === "Fleksibel"
                        ? "swap-horizontal-outline"
                        : option === "Før Dato"
                        ? "hourglass-outline"
                        : "calendar-outline"
                    }
                    size={16}
                    color={active ? styles._iconOnPrimary.color : styles._iconMuted.color}
                  />
                  <Text style={[styles.optionText, active && styles.optionTextSelected]}>
                    {option}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        {selectedOption !== "Fleksibel" && (
          <View style={styles.dateCard}>
            <View style={styles.dateCardTop}>
              <View style={styles.dateCardLabelRow}>
                <Ionicons name="calendar-outline" size={16} color={styles._iconPrimary.color} />
                <Text style={styles.dateCardLabel}>
                  {selectedOption === "Før Dato" ? "Seneste dato" : "Valgt dato"}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.dateCardButton}
                onPress={() => {
                  if (isPastDay(date)) setDate(minDate);
                  setShowDatePicker((prev) => !prev);
                }}
                activeOpacity={0.9}
              >
                <Ionicons name="create-outline" size={14} color={styles._iconOnPrimary.color} />
                <Text style={styles.dateCardButtonText}>
                  {showDatePicker ? "Luk kalender" : "Skift dato"}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.dateCardValue}>{formattedDateLong}</Text>
            <Text style={styles.dateCardHint}>
              {selectedOption === "Før Dato"
                ? "Mekanikeren skal kunne nå opgaven inden denne dato."
                : "Datoen angiver, hvornår opgaven helst skal udføres."}
            </Text>
          </View>
        )}

        {showDatePicker && (
          <View style={styles.datePickerWrap}>
            <DateTimePicker
              value={isPastDay(date) ? minDate : date}
              mode="date"
              display={Platform.OS === "ios" ? "inline" : "default"}
              onChange={onChangeDate}
              minimumDate={minDate}
            />
          </View>
        )}
      </View>
    </>
  );
}
