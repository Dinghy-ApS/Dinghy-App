// components/mechanics/requests/finishJob/FinishJobMaterialsScreen.js
import React from "react";
import { View, Text, ScrollView, TextInput, TouchableOpacity, Platform, KeyboardAvoidingView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";

import styles, { finishJobColors } from "../../../../styles/mechanics/requests/finishJobStyles";
import { useFinishJob } from "./FinishJobContext";

export default function FinishJobMaterialsScreen() {
  const navigation = useNavigation();
  const { materials, addMaterial, updateMaterial, removeMaterial, materialsDone, saving } = useFinishJob();

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <View style={styles.subScreen}>
        {/* Header */}
        <View style={styles.subHeader}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.subIconBtn} activeOpacity={0.9}>
            <Ionicons name="chevron-back" size={22} color={finishJobColors.text} />
          </TouchableOpacity>

          <View style={styles.fill}>
            <Text style={styles.subHeaderTitle}>Materialer</Text>
            <Text style={styles.subHeaderSub}>{materialsDone ? "Udfyldt" : "Mangler"}</Text>
          </View>

          <TouchableOpacity onPress={addMaterial} style={styles.subAddBtn} activeOpacity={0.9} disabled={saving}>
            <Ionicons name="add" size={18} color={finishJobColors.text} />
            <Text style={styles.subAddText}>Tilføj</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {materials.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Ingen materialer endnu</Text>
              <Text style={styles.emptySub}>Tryk “Tilføj” for at registrere materialer du har brugt.</Text>
            </View>
          ) : (
            materials.map((m, idx) => (
              <View key={m.id} style={styles.materialCard}>
                <View style={styles.materialHeader}>
                  <Text style={styles.materialTitle}>Materiale {idx + 1}</Text>
                  <TouchableOpacity onPress={() => removeMaterial(m.id)} disabled={saving} activeOpacity={0.8}>
                    <Ionicons name="trash-outline" size={18} color={finishJobColors.danger} />
                  </TouchableOpacity>
                </View>

                <View style={styles.grid2}>
                  <TextInput
                    style={styles.input}
                    placeholder="Brand (fx Hempel)"
                    value={m.brand}
                    onChangeText={(v) => updateMaterial(m.id, "brand", v)}
                    editable={!saving}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Produktnavn *"
                    value={m.product_name}
                    onChangeText={(v) => updateMaterial(m.id, "product_name", v)}
                    editable={!saving}
                  />
                </View>

                <TextInput
                  style={styles.input}
                  placeholder="Spec (fx 10W-40, primer, NMEA2000...)"
                  value={m.spec}
                  onChangeText={(v) => updateMaterial(m.id, "spec", v)}
                  editable={!saving}
                />

                <View style={styles.grid3}>
                  <TextInput
                    style={[styles.input, styles.inputFlex]}
                    placeholder="Farve HEX (valgfrit)"
                    value={m.color_hex}
                    onChangeText={(v) => updateMaterial(m.id, "color_hex", v)}
                    editable={!saving}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Antal"
                    keyboardType={Platform.OS === "ios" ? "decimal-pad" : "numeric"}
                    value={m.qty}
                    onChangeText={(v) => updateMaterial(m.id, "qty", v)}
                    editable={!saving}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="Enhed (stk/L/m)"
                    value={m.unit}
                    onChangeText={(v) => updateMaterial(m.id, "unit", v)}
                    editable={!saving}
                  />
                </View>

                <TextInput
                  style={styles.input}
                  placeholder="Part no. (valgfrit)"
                  value={m.part_number}
                  onChangeText={(v) => updateMaterial(m.id, "part_number", v)}
                  editable={!saving}
                />
              </View>
            ))
          )}

          <View style={styles.bottomGap26} />
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
