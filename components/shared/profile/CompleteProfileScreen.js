// components/shared/profile/CompleteProfileScreen.js
import React, { useMemo, useState } from "react";
import { View, Text, TouchableOpacity, TextInput, ActivityIndicator, KeyboardAvoidingView, ScrollView, Platform } from "react-native";
import { supabase } from "../../../supabase";
import { ensureProfileRow } from "../../../services/auth/profiles";
import { cleanStr, throwIfError } from "../../../services/auth/helpers";
import DinghyAlert from "../../../services/DinghyAlert";

export default function CompleteProfileScreen() {
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("owner"); // default hvis du vil
  const [saving, setSaving] = useState(false);

  const roleLabel = useMemo(() => {
    if (role === "owner") return "Bådejer";
    if (role === "provider") return "Mekaniker";
    return role;
  }, [role]);

  const save = async () => {
    const cleanPhone = cleanStr(phone);
    const cleanRole = cleanStr(role);

    if (!cleanPhone) {
      DinghyAlert.show("Manglende info", "Indtast telefonnummer.", { type: "danger" });
      return;
    }
    if (!cleanRole) {
      DinghyAlert.show("Manglende info", "Vælg din rolle.", { type: "danger" });
      return;
    }

    try {
      setSaving(true);

      const { data: userData, error: userErr } = await supabase.auth.getUser();
      throwIfError(userErr);

      const u = userData?.user;
      if (!u?.id) {
        DinghyAlert.show("Fejl", "Kunne ikke finde bruger. Prøv igen.", { type: "danger" });
        return;
      }

      // 1) gem i auth metadata (som I allerede gør)
      const { error: updErr } = await supabase.auth.updateUser({
        data: { role: cleanRole, phone: cleanPhone },
      });
      throwIfError(updErr);

      // 2) sørg for profiles row også er opdateret
      await ensureProfileRow(u.id, {
        role: cleanRole,
        phone: cleanPhone,
        email: u.email ?? null,
        fullName: u.user_metadata?.full_name ?? null,
      });

      // App.js lytter på auth events; USER_UPDATED plejer at trigge rerender/role-fetch
      DinghyAlert.show("Succes", "Profil fuldført!", { type: "success" });
    } catch (e) {
      DinghyAlert.show("Fejl", e?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "#fff" }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
    <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <Text style={{ fontSize: 18, fontWeight: "700", marginBottom: 10 }}>
        Fuldfør din profil
      </Text>

      <Text style={{ fontWeight: "600", marginTop: 12, marginBottom: 6 }}>
        Telefonnummer
      </Text>
      <TextInput
        value={phone}
        onChangeText={setPhone}
        placeholder="+45 12 34 56 78"
        keyboardType="phone-pad"
        editable={!saving}
        style={{
          borderWidth: 1,
          borderColor: "#E5E7EB",
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
      />

      <Text style={{ fontWeight: "700", marginTop: 16, marginBottom: 8 }}>
        Vælg din rolle:
      </Text>

      <View style={{ flexDirection: "row", gap: 12 }}>
        <TouchableOpacity
          disabled={saving}
          onPress={() => setRole("owner")}
          style={{
            flex: 1,
            paddingVertical: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: role === "owner" ? "#0B6EEF" : "#E5E7EB",
            backgroundColor: role === "owner" ? "rgba(11,110,239,0.10)" : "#fff",
            alignItems: "center",
          }}
        >
          <Text style={{ fontWeight: "800", color: role === "owner" ? "#0B6EEF" : "#6B7280" }}>
            Bådejer
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={saving}
          onPress={() => setRole("provider")}
          style={{
            flex: 1,
            paddingVertical: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: role === "provider" ? "#0B6EEF" : "#E5E7EB",
            backgroundColor: role === "provider" ? "rgba(11,110,239,0.10)" : "#fff",
            alignItems: "center",
          }}
        >
          <Text style={{ fontWeight: "800", color: role === "provider" ? "#0B6EEF" : "#6B7280" }}>
            Mekaniker
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        disabled={saving}
        onPress={save}
        style={{
          marginTop: 18,
          height: 52,
          borderRadius: 14,
          backgroundColor: "#0B6EEF",
          alignItems: "center",
          justifyContent: "center",
          opacity: saving ? 0.7 : 1,
        }}
      >
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "900" }}>Gem</Text>}
      </TouchableOpacity>

      <Text style={{ marginTop: 10, color: "#6B7280", fontSize: 12 }}>
        Valgt rolle: {roleLabel}
      </Text>
    </ScrollView>
    </KeyboardAvoidingView>
  );
}
