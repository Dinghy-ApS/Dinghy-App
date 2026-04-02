import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import styles from "../../../styles/mechanics/profile/providerPersonalDetailsStyles";
import { getProviderProfile } from "../../../services/providersService";
import { useSessionUserId } from "../../../stores/useSessionStore";
import ScreenLoader from "../../shared/ScreenLoader";
import DinghyAlert from "../../../services/DinghyAlert";
import { saveProviderPersonalDetails } from "../../../services/profile/personalDetailsService";
import { ProviderProfileSchema, extractZodErrors } from "../../../lib/schemas/userProfileSchema";

function buildFormState(profile) {
  return {
    fullName: String(profile?.full_name || "").trim(),
    phone: String(profile?.phone || "").trim(),
    companyName: String(profile?.company_name ?? profile?.companyName ?? "").trim(),
    vatNumber: String(profile?.vat_number ?? profile?.vatNumber ?? "").trim(),
  };
}

export default function ProviderPersonalDetailsScreen({ navigation }) {
  const uid = useSessionUserId();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(buildFormState(null));
  const [errors, setErrors] = useState({});

  const { data: profile, isPending, refetch } = useQuery({
    queryKey: ["providerProfile", uid],
    queryFn: () => getProviderProfile(uid),
    enabled: !!uid,
    staleTime: 5 * 60 * 1000,
  });

  useFocusEffect(
    useCallback(() => {
      if (uid) refetch();
    }, [uid, refetch])
  );

  useEffect(() => {
    if (!profile || isEditing) return;
    setForm(buildFormState(profile));
  }, [profile, isEditing]);

  const rows = useMemo(() => {
    if (!profile) return [];

    return [
      { label: "Navn", value: profile.full_name, icon: "person-outline" },
      { label: "Email", value: profile.email, icon: "mail-outline" },
      { label: "Telefon", value: profile.phone, icon: "call-outline" },
      { label: "Firma", value: profile.company_name ?? profile.companyName, icon: "business-outline" },
      { label: "CVR", value: profile.vat_number ?? profile.vatNumber, icon: "document-text-outline" },
      { label: "Adresse", value: profile.base_address ?? profile.baseAddress, icon: "location-outline" },
    ].filter((r) => r.value);
  }, [profile]);

  const onChangeField = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  const onCancelEdit = useCallback(() => {
    setForm(buildFormState(profile));
    setIsEditing(false);
  }, [profile]);

  const onSave = useCallback(async () => {
    if (!uid) return;

    const validation = ProviderProfileSchema.safeParse({
      fullName: form.fullName,
      phone: form.phone,
      companyName: form.companyName,
      vatNumber: form.vatNumber,
    });
    if (!validation.success) {
      setErrors(extractZodErrors(validation.error));
      return;
    }
    setErrors({});

    setSaving(true);
    try {
      const updated = await saveProviderPersonalDetails(uid, {
        fullName: form.fullName,
        phone: form.phone,
        companyName: form.companyName,
        vatNumber: form.vatNumber,
      });

      queryClient.setQueryData(["providerProfile", uid], updated);
      setForm(buildFormState(updated));
      setIsEditing(false);
      DinghyAlert.show("Gemt", "Dine profiloplysninger er opdateret.", { type: "success" });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Kunne ikke gemme profiloplysninger.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [uid, form, queryClient]);

  if (isPending) {
    return <ScreenLoader message="Henter dine oplysninger…" />;
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Ingen brugerdata fundet.</Text>
      </View>
    );
  }

  const addressValue = profile.base_address ?? profile.baseAddress ?? null;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.pageHeader}>
        <Text style={styles.pageTitle} numberOfLines={1}>
          Profiloplysninger
        </Text>
        <Text style={styles.pageSubtitle}>Dine kontaktoplysninger på Dinghy</Text>
      </View>

      {isEditing ? (
        <>
          <View style={local.formCard}>
            <Text style={local.formTitle}>Redigér basisoplysninger</Text>

            <View style={local.fieldBlock}>
              <Text style={local.fieldLabel}>Navn</Text>
              <TextInput
                value={form.fullName}
                onChangeText={(value) => { onChangeField("fullName", value); setErrors((e) => ({ ...e, fullName: undefined })); }}
                style={[local.input, !!errors.fullName && local.inputError]}
                placeholder="Dit navn"
                placeholderTextColor="#94A3B8"
                editable={!saving}
              />
              {!!errors.fullName && <Text style={local.fieldError}>{errors.fullName}</Text>}
            </View>

            <View style={local.fieldBlock}>
              <Text style={local.fieldLabel}>Email</Text>
              <View style={local.readonlyField}>
                <Text style={local.readonlyText}>{profile.email || "Ingen email"}</Text>
              </View>
              <Text style={local.fieldHint}>Email ændres ikke her.</Text>
            </View>

            <View style={local.fieldBlock}>
              <Text style={local.fieldLabel}>Telefon</Text>
              <TextInput
                value={form.phone}
                onChangeText={(value) => { onChangeField("phone", value); setErrors((e) => ({ ...e, phone: undefined })); }}
                style={[local.input, !!errors.phone && local.inputError]}
                placeholder="Telefonnummer"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
                editable={!saving}
              />
              {!!errors.phone && <Text style={local.fieldError}>{errors.phone}</Text>}
            </View>

            <View style={local.fieldBlock}>
              <Text style={local.fieldLabel}>Firma</Text>
              <TextInput
                value={form.companyName}
                onChangeText={(value) => { onChangeField("companyName", value); setErrors((e) => ({ ...e, companyName: undefined })); }}
                style={[local.input, !!errors.companyName && local.inputError]}
                placeholder="Firmanavn"
                placeholderTextColor="#94A3B8"
                editable={!saving}
              />
              {!!errors.companyName && <Text style={local.fieldError}>{errors.companyName}</Text>}
            </View>

            <View style={local.fieldBlock}>
              <Text style={local.fieldLabel}>CVR</Text>
              <TextInput
                value={form.vatNumber}
                onChangeText={(value) => { onChangeField("vatNumber", value); setErrors((e) => ({ ...e, vatNumber: undefined })); }}
                style={[local.input, !!errors.vatNumber && local.inputError]}
                placeholder="CVR-nummer"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                editable={!saving}
              />
              {!!errors.vatNumber && <Text style={local.fieldError}>{errors.vatNumber}</Text>}
            </View>
          </View>

          <View style={local.formCard}>
            <Text style={local.formTitle}>Standardadresse</Text>
            <Text style={local.addressText}>{addressValue || "Ingen standardadresse valgt endnu."}</Text>
            <Text style={local.fieldHint}>
            </Text>

            <TouchableOpacity
              style={[local.secondaryButton, saving && local.buttonDisabled]}
              onPress={() => navigation.navigate("ProviderLocationRadiusEdit", { fromProfile: true })}
              disabled={saving}
              activeOpacity={0.85}
            >
              <Ionicons name="location-outline" size={16} color="#0A84FF" />
              <Text style={local.secondaryButtonText}>
                {addressValue ? "Redigér standardadresse" : "Tilføj standardadresse"}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={local.actionRow}>
            <TouchableOpacity
              style={[local.primaryButton, saving && local.buttonDisabled]}
              onPress={onSave}
              disabled={saving}
              activeOpacity={0.9}
            >
              {saving ? <ActivityIndicator color="#fff" /> : <Text style={local.primaryButtonText}>Gem</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={[local.secondaryButton, saving && local.buttonDisabled]}
              onPress={onCancelEdit}
              disabled={saving}
              activeOpacity={0.9}
            >
              <Text style={local.secondaryButtonText}>Annuller</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <View style={styles.card}>
            {rows.map((r, idx) => (
              <View key={r.label} style={[styles.row, idx === rows.length - 1 && styles.rowLast]}>
                <View style={styles.rowTop}>
                  <View style={styles.iconWrap}>
                    <Ionicons name={r.icon} size={16} color={styles._primary.color} />
                  </View>
                  <Text style={styles.label}>{r.label}</Text>
                </View>
                <Text style={styles.value} numberOfLines={2}>
                  {r.value}
                </Text>
              </View>
            ))}
          </View>

          <View style={local.actionRow}>
            <TouchableOpacity
              style={local.primaryButton}
              onPress={() => setIsEditing(true)}
              activeOpacity={0.9}
            >
              <Text style={local.primaryButtonText}>Redigér oplysninger</Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const local = StyleSheet.create({
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E6EEF5",
    marginBottom: 12,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    marginBottom: 14,
  },
  fieldBlock: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "800",
    color: "#0A84FF",
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: "#D7E3F0",
    backgroundColor: "#F8FBFF",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: "#0F172A",
  },
  readonlyField: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  readonlyText: {
    fontSize: 16,
    color: "#334155",
  },
  fieldHint: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 18,
    color: "#64748B",
  },
  addressText: {
    fontSize: 16,
    lineHeight: 23,
    color: "#1E293B",
    fontWeight: "600",
  },
  actionRow: {
    gap: 10,
    marginTop: 4,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#0A84FF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
  },
  secondaryButton: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D7E3F0",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    flexDirection: "row",
    gap: 8,
  },
  secondaryButtonText: {
    color: "#0A84FF",
    fontSize: 15,
    fontWeight: "800",
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  fieldError: {
    fontSize: 12,
    fontWeight: "700",
    color: "#DC2626",
    marginTop: 4,
  },
  inputError: {
    borderColor: "#DC2626",
  },
});
