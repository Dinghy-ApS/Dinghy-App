// services/auth/profiles.js
import { supabase } from "../../supabase";
import { throwIfError, cleanStr } from "./helpers";

const PROFILE_SELECT = "id,email,full_name,phone,role,created_at,updated_at";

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
  { fullName, role, phone, email } = {}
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
      full_name,            // null hvis tom
      role: roleClean,      // null hvis tom (vigtigt ift defaults)
      phone: phoneClean,    // null hvis tom
      email: emailClean,    // null hvis tom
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