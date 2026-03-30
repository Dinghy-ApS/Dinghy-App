// services/auth/profiles.js
import { supabase } from "../../supabase";
import { throwIfError, cleanStr } from "./helpers";

const PROFILE_SELECT = "id,email,full_name,phone,role,terms_accepted_at,terms_version,privacy_accepted_at,created_at,updated_at";

// Small helpers (lokalt i filen)
function cleanEmail(v) {
  const s = cleanStr(v);
  return s ? s.toLowerCase() : null;
}

function cleanPhone(v) {
  // Behold + og tal, fjern spaces (og almindelige separators)
  const s = cleanStr(v);
  if (!s) return null;
  return s.replace(/[\s\-().]/g, "");
}

export async function ensureProfileRow(
  userId,
  { fullName, role, phone, email, termsAcceptedAt, termsVersion, privacyAcceptedAt } = {}
) {
  if (!userId) return null;

  const now = new Date().toISOString();

  // ✅ Normalisér input (bevarer æ/ø/å via cleanStr)
  const full_name = cleanStr(fullName) || null;
  const roleClean = cleanStr(role) || null;
  const phoneClean = cleanPhone(phone);
  const emailClean = cleanEmail(email);

  // 1) Find eksisterende profil (undgå DB-defaults på insert)
  const { data: existing, error: selErr } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT)
    .eq("id", userId)
    .maybeSingle();

  throwIfError(selErr);

  // 2) Hvis ingen profil findes: INSERT med eksplicitte værdier
  if (!existing) {
    const insertPayload = {
      id: userId,
      updated_at: now,
      full_name,                                      // null hvis tom
      role: roleClean,                                // null hvis tom (vigtigt ift defaults)
      phone: phoneClean,                              // null hvis tom
      email: emailClean,                              // null hvis tom
      terms_accepted_at:   termsAcceptedAt   || null,
      terms_version:       termsVersion      || null,
      privacy_accepted_at: privacyAcceptedAt || null,
    };

    const { data, error } = await supabase
      .from("profiles")
      .insert(insertPayload)
      .select(PROFILE_SELECT)
      .single();

    throwIfError(error);
    return data ?? null;
  }

  // 3) Profil findes: UPDATE kun de felter der faktisk har værdi
  const updatePayload = { updated_at: now };

  if (full_name) updatePayload.full_name = full_name;
  if (roleClean) updatePayload.role = roleClean;
  if (phoneClean) updatePayload.phone = phoneClean;
  if (emailClean) updatePayload.email = emailClean;
  if (termsAcceptedAt)   updatePayload.terms_accepted_at   = termsAcceptedAt;
  if (termsVersion)      updatePayload.terms_version       = termsVersion;
  if (privacyAcceptedAt) updatePayload.privacy_accepted_at = privacyAcceptedAt;

  // Ingen ændringer udover updated_at? returnér bare eksisterende
  if (Object.keys(updatePayload).length === 1) return existing;

  const { data, error } = await supabase
    .from("profiles")
    .update(updatePayload)
    .eq("id", userId)
    .select(PROFILE_SELECT)
    .single();

  throwIfError(error);
  return data ?? existing;
}

export async function getUserTermsStatus(userId) {
  if (!userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("terms_accepted_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) return null;
  return data ?? null;
}

export async function saveTermsAcceptance(userId) {
  if (!userId) return;

  const now = new Date().toISOString();
  const termsVersion = "1.0";

  try {
    await supabase
      .from("profiles")
      .update({
        terms_accepted_at:   now,
        terms_version:       termsVersion,
        privacy_accepted_at: now,
        updated_at:          now,
      })
      .eq("id", userId);

    await supabase.auth.updateUser({
      data: {
        terms_accepted_at:   now,
        terms_version:       termsVersion,
        privacy_accepted_at: now,
      },
    });
  } catch (e) {
    console.warn("[Terms] Fejl ved gem af terms-accept:", e?.message || e);
  }
}

export async function getUserRole(userId) {
  if (!userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (error) return null;

  const r = data?.role ?? null;
  if (r === "owner" || r === "provider") return r;
  return null;
}