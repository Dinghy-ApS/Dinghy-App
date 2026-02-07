// services/auth/profiles.js
import { supabase } from "../../supabase";
import { throwIfError, cleanStr } from "./helpers";

const PROFILE_SELECT =
  "id,email,full_name,phone,role,created_at,updated_at";

export async function ensureProfileRow(userId, { fullName, role, phone, email } = {}) {
  if (!userId) return null;

  const now = new Date().toISOString();

  // Normalisér input
  const full_name = cleanStr(fullName);
  const roleClean = cleanStr(role);
  const phoneClean = cleanStr(phone);
  const emailClean = cleanStr(email);

  // 1) Find eksisterende profil (vigtigt for at undgå DB-defaults på insert)
  const { data: existing, error: selErr } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT)
    .eq("id", userId)
    .maybeSingle();

  throwIfError(selErr);

  // 2) Hvis ingen profil findes: INSERT med EXPLICIT role: null
  //    (så en evt. DEFAULT 'owner' ikke sætter owner ved første login)
  if (!existing) {
    const insertPayload = {
      id: userId,
      updated_at: now,

      // Eksplicit null/values (ikke "udlad kolonnen")
      full_name: full_name ?? null,
      role: roleClean ?? null,      // 👈 vigtigste linje i hele fixet
      phone: phoneClean ?? null,
      email: emailClean ?? null,
    };

    const { data, error } = await supabase
      .from("profiles")
      .insert(insertPayload)
      .select(PROFILE_SELECT)
      .single();

    throwIfError(error);
    return data ?? null;
  }

  // 3) Profil findes: UPDATE kun med felter der faktisk er sat
  const updatePayload = { updated_at: now };

  if (full_name) updatePayload.full_name = full_name;
  if (roleClean) updatePayload.role = roleClean;
  if (phoneClean) updatePayload.phone = phoneClean;
  if (emailClean) updatePayload.email = emailClean;

  // Ingen ændringer udover updated_at? returnér bare eksisterende
  if (Object.keys(updatePayload).length === 1) {
    return existing;
  }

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

  // Kun accepter forventede roller – alt andet behandles som “mangler”
  const r = data?.role ?? null;
  if (r === "owner" || r === "provider") return r;
  return null;
}
