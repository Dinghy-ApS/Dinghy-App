// components/shared/profile/CompleteProfileScreen.js
// OPGAVE 7: Smart onboarding der tilpasser sig login-metoden.
// - Google/Apple: navn + email kan allerede være udfyldt → vises som read-only
// - Email OTP:  mangler navn + telefon
// - Telefon OTP: mangler navn + email
// - Alle: vælg rolle (owner / provider)
// - Provider: ekstra CVR + firmanavn
// Sæt onboarding_completed = true i user_metadata ved færdiggørelse.
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { supabase } from "../../../supabase";
import { ensureProfileRow } from "../../../services/auth/profiles";
import { saveProviderProfile } from "../../../services/providers/profile";
import { cleanStr, throwIfError } from "../../../services/auth/helpers";
import { AUTH_METHODS } from "../../../constants/authProviders";
import { PhoneNumberInput } from "react-native-paper-phone-number-input";
import AppAlert from "../AppAlert";
import useAppAlert from "../../../hooks/useAppAlert";

// ─── Konstanter ───────────────────────────────────────────────────────────────
const BRAND      = "#0A84FF";
const BG         = "#F0F6FF";
const CARD_BG    = "#FFFFFF";
const TEXT       = "#0D1B2E";
const TEXT_MUTED = "#5C6E82";
const BORDER     = "#D0E4FF";

// ─── Komponent ────────────────────────────────────────────────────────────────
export default function CompleteProfileScreen({ route }) {
  const {
    fromMethod   = null,   // "email" | "google" | "apple" | null (legacy Apple flow)
    prefillName  = null,
    prefillEmail = null,
  } = route?.params ?? {};

  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const { alertProps, showAlert } = useAppAlert();

  // ── Felter ─────────────────────────────────────────────────────────────────
  const [name,    setName]    = useState(cleanStr(prefillName)  || "");
  const [email,   setEmail]   = useState(cleanStr(prefillEmail) || "");
  const [phone,       setPhone]       = useState("");
  const [countryCode, setCountryCode] = useState("DK");
  const [company, setCompany] = useState("");

  // ── Rolle ──────────────────────────────────────────────────────────────────
  const [role, setRole] = useState(null); // null = ikke valgt endnu

  const [saving, setSaving] = useState(false);

  // ── Hvad skal vises? (OPGAVE 7: smart skip) ───────────────────────────────
  const isSocialLogin =
    fromMethod === AUTH_METHODS.GOOGLE || fromMethod === AUTH_METHODS.APPLE;

  // Navn er pre-udfyldt fra Google/Apple → vis read-only
  const nameReadOnly  = isSocialLogin && !!cleanStr(prefillName);
  // Email er pre-udfyldt fra Google/Apple eller email OTP
  const emailReadOnly = (isSocialLogin || fromMethod === AUTH_METHODS.EMAIL) && !!cleanStr(prefillEmail);

  // Vis felter der MANGLER
  const needName  = !nameReadOnly;
  const needEmail = !emailReadOnly;
  const needCompany = role === "provider";

  // ── Gem ────────────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    const cleanName    = cleanStr(name);
    const cleanEmail   = cleanStr(email);
    const cleanPhone   = cleanStr(phone);
    const cleanRole    = role;
    const cleanCompany = cleanStr(company);

    // Validering
    if (!cleanName) {
      showAlert("Manglende info", "Indtast dit fulde navn.", { type: "warning" }); return;
    }
    if (!cleanRole) {
      showAlert("Manglende info", "Vælg om du er bådejer eller mekaniker.", { type: "warning" }); return;
    }
    if (needEmail && !cleanEmail) {
      showAlert("Manglende info", "Indtast din e-mail.", { type: "warning" }); return;
    }

    setSaving(true);
    try {
      const { data: userData, error: userErr } = await supabase.auth.getUser();
      throwIfError(userErr);

      const u = userData?.user;
      if (!u?.id) throw new Error("Ingen bruger fundet. Prøv at logge ind igen.");

      const now = new Date().toISOString();
      const termsVersion = "1.0";

      const metadata = {
        role:                  cleanRole,
        full_name:             cleanName,
        onboarding_completed:  true,
        terms_accepted_at:     now,
        terms_version:         termsVersion,
        privacy_accepted_at:   now,
        ...(cleanPhone   ? { phone: cleanPhone }           : {}),
        ...(cleanEmail   ? { email: cleanEmail }           : {}),
        ...(cleanCompany ? { company_name: cleanCompany }  : {}),
      };

      // 1. Skriv rolle til profiles-tabellen FØR updateUser fyrer USER_UPDATED-event.
      //    App.js's onAuthStateChange kalder getUserRole() der læser herfra —
      //    hvis rollen ikke er her endnu router den ikke videre.
      await ensureProfileRow(u.id, {
        fullName:           cleanName,
        role:               cleanRole,
        phone:              cleanPhone  || u.phone || null,
        email:              cleanEmail  || u.email || null,
        termsAcceptedAt:    now,
        termsVersion:       termsVersion,
        privacyAcceptedAt:  now,
      });

      // Gem firmanavn direkte i providers-tabellen så det vises i appen
      if (cleanRole === "provider" && cleanCompany) {
        await saveProviderProfile(u.id, { company_name: cleanCompany });
      }

      // 2. Opdatér auth metadata — fyrer USER_UPDATED → App.js router til OwnerRoot/ProviderRoot.
      //    Profiles-rækken er nu klar, så getUserRole() returnerer korrekt rolle.
      const { error: updErr } = await supabase.auth.updateUser({ data: metadata });
      throwIfError(updErr);

      // App.js lytter på USER_UPDATED og router automatisk til OwnerRoot/ProviderRoot
    } catch (e) {
      showAlert("Fejl", e?.message || "Noget gik galt. Prøv igen.", { type: "danger" });
    } finally {
      setSaving(false);
    }
  }, [name, email, phone, role, company, needEmail, needCompany, showAlert]);

  // ── Render helpers ─────────────────────────────────────────────────────────
  const renderField = ({ label, value, onChange, placeholder, readOnly, keyboardType = "default", icon }) => (
    <View style={s.fieldGroup} key={label}>
      <Text style={s.fieldLabel}>{label}</Text>
      <View style={[s.inputRow, readOnly && s.inputRowReadOnly]}>
        {icon && <Ionicons name={icon} size={17} color={readOnly ? TEXT_MUTED : BRAND} style={s.inputIcon} />}
        <TextInput
          style={s.input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={TEXT_MUTED}
          keyboardType={keyboardType}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!readOnly && !saving}
        />
        {readOnly && <Ionicons name="lock-closed-outline" size={14} color={TEXT_MUTED} style={{ marginLeft: 4 }} />}
      </View>
      {readOnly && (
        <Text style={s.readOnlyHint}>Hentet automatisk fra {fromMethod === AUTH_METHODS.GOOGLE ? "Google" : fromMethod === AUTH_METHODS.APPLE ? "Apple" : "login"}</Text>
      )}
    </View>
  );

  return (
    <>
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[s.scrollContent, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 60 }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.inner}>
            <Text style={s.title}>Næsten klar!</Text>
            <Text style={s.subtitle}>
              {isSocialLogin
                ? "Bekræft dine oplysninger og vælg din rolle"
                : "Udfyld dine oplysninger for at komme i gang"}
            </Text>

            {/* ── Navn ── */}
            {renderField({
              label: "Fuldt navn",
              value: name,
              onChange: setName,
              placeholder: "Fornavn Efternavn",
              readOnly: nameReadOnly,
              icon: "person-outline",
            })}

            {/* ── Email (kun hvis ikke read-only og ikke allerede fyldt) ── */}
            {(needEmail || emailReadOnly) && renderField({
              label: "E-mail",
              value: email,
              onChange: setEmail,
              placeholder: "din@email.dk",
              readOnly: emailReadOnly,
              keyboardType: "email-address",
              icon: "mail-outline",
            })}

            {/* ── Telefon (valgfrit kontaktfelt) ── */}
            <View style={s.fieldGroup}>
              <Text style={s.fieldLabel}>Telefonnummer (valgfrit)</Text>
              <PhoneNumberInput
                code={countryCode}
                setCode={setCountryCode}
                phoneNumber={phone}
                setPhoneNumber={setPhone}
                limitMaxLength
                mode="outlined"
                placeholder="12 34 56 78"
                keyboardType="phone-pad"
                textContentType="telephoneNumber"
                editable={!saving}
                outlineColor={BORDER}
                activeOutlineColor={BRAND}
                style={s.phoneInput}
              />
            </View>

            {/* ── Rolle ── */}
            <Text style={[s.fieldLabel, { marginTop: 8 }]}>Jeg er</Text>
            <View style={s.roleRow}>
              <TouchableOpacity
                style={[s.roleBtn, role === "owner" && s.roleBtnActive]}
                onPress={() => setRole("owner")}
                disabled={saving}
                activeOpacity={0.85}
              >
                <Ionicons name="boat-outline" size={20} color={role === "owner" ? BRAND : TEXT_MUTED} />
                <Text style={[s.roleBtnText, role === "owner" && s.roleBtnTextActive]}>Bådejer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[s.roleBtn, role === "provider" && s.roleBtnActive]}
                onPress={() => setRole("provider")}
                disabled={saving}
                activeOpacity={0.85}
              >
                <Ionicons name="construct-outline" size={20} color={role === "provider" ? BRAND : TEXT_MUTED} />
                <Text style={[s.roleBtnText, role === "provider" && s.roleBtnTextActive]}>Mekaniker</Text>
              </TouchableOpacity>
            </View>

            {/* ── Mekaniker-ekstra: firmanavn ── */}
            {needCompany && renderField({
              label: "Firmanavn (valgfrit)",
              value: company,
              onChange: setCompany,
              placeholder: "Jensens Marine ApS",
              readOnly: false,
              icon: "storefront-outline",
            })}

            {/* ── Vilkår og betingelser ── */}
            <Text style={s.termsText}>
              {"Ved at trykke Kom i gang accepterer du vores "}
              <Text
                style={s.termsLink}
                onPress={() => Linking.openURL("https://dinghy.dk/terms.html")}
              >
                Vilkår og betingelser
              </Text>
              {" og "}
              <Text
                style={s.termsLink}
                onPress={() => Linking.openURL("https://dinghy.dk/privacy.html")}
              >
                Privatlivspolitik
              </Text>
              {"."}
            </Text>

            {/* ── Gem-knap ── */}
            <TouchableOpacity
              style={[s.saveBtn, saving && s.saveBtnDisabled]}
              onPress={handleSave}
              disabled={saving}
              activeOpacity={0.85}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={s.saveBtnText}>Kom i gang</Text>
              )}
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AppAlert {...alertProps} />
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  screen:        { flex: 1, backgroundColor: BG },
  scrollContent: { flexGrow: 1 },

  inner: {
    maxWidth: 420,
    width: "100%",
    alignSelf: "center",
    paddingHorizontal: 24,
  },

  title: {
    fontSize: 28,
    fontWeight: "900",
    color: TEXT,
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    fontWeight: "500",
    lineHeight: 22,
    marginBottom: 32,
  },

  // ── Felt ──
  fieldGroup:  { marginBottom: 16 },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: TEXT_MUTED,
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 14,
    backgroundColor: CARD_BG,
    paddingHorizontal: 14,
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  inputRowReadOnly: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
  },
  inputIcon: { marginRight: 8 },
  input: {
    flex: 1,
    paddingVertical: Platform.OS === "ios" ? 14 : 12,
    fontSize: 15,
    fontWeight: "500",
    color: TEXT,
  },
  phoneInput: {
    backgroundColor: CARD_BG,
  },

  readOnlyHint: {
    fontSize: 11,
    color: TEXT_MUTED,
    marginTop: 4,
    marginLeft: 2,
  },

  // ── Rolle ──
  roleRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  roleBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: BORDER,
    backgroundColor: CARD_BG,
    alignItems: "center",
    gap: 6,
    ...Platform.select({
      ios: {
        shadowColor: "#1A3A5C",
        shadowOpacity: 0.04,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
      },
    }),
  },
  roleBtnActive: {
    borderColor: BRAND,
    backgroundColor: "#EFF6FF",
  },
  roleBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: TEXT_MUTED,
  },
  roleBtnTextActive: {
    color: BRAND,
  },

  // ── Mekaniker-ekstra ──
  extraSection: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  extraTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: TEXT,
    marginBottom: 12,
  },

  // ── Vilkår ──
  termsText: {
    fontSize: 12,
    color: TEXT_MUTED,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 12,
  },
  termsLink: {
    color: BRAND,
    textDecorationLine: "underline",
  },

  // ── Gem ──
  saveBtn: {
    height: 54,
    borderRadius: 16,
    backgroundColor: BRAND,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
    ...Platform.select({
      ios: {
        shadowColor: "#0066CC",
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 4 },
    }),
  },
  saveBtnDisabled: { opacity: 0.65 },
  saveBtnText: {
    color: "#fff",
    fontWeight: "900",
    fontSize: 16,
    letterSpacing: 0.2,
  },
});
