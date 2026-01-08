// services/auth/profiles.js
import { supabase } from "../../supabase";
import { throwIfError, cleanStr } from "./helpers";

export async function ensureProfileRow(userId, { fullName, role, phone, email } = {}) {
  if (!userId) return null;

  const payload = {
    id: userId,
    updated_at: new Date().toISOString(),
  };

  const full_name = cleanStr(fullName);
  const roleClean = cleanStr(role);
  const phoneClean = cleanStr(phone);
  const emailClean = cleanStr(email);

  if (full_name) payload.full_name = full_name;
  if (roleClean) payload.role = roleClean;
  if (phoneClean) payload.phone = phoneClean;
  if (emailClean) payload.email = emailClean;

  const { data, error } = await supabase
    .from("profiles")
    .upsert(payload, { onConflict: "id" })
    .select("id,email,full_name,phone,role,created_at,updated_at")
    .single();

  throwIfError(error);
  return data ?? null;
}

export async function getUserRole(userId) {
  if (!userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (error) return null;
  return data?.role ?? null;
}
