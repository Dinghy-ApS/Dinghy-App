// /services/authService.js  ✅ Supabase-only (robust + RLS-safe)
import { supabase } from "../supabase";
import * as Linking from "expo-linking";

/**
 * Exports:
 * - signUpUser
 * - signIn
 * - sendPasswordReset
 * - updatePassword
 * - logout
 * - getSession
 * - getCurrentUser
 * - getUserId
 * - onAuthStateChange
 * - ensureProfileRow
 * - getUserRole
 */

/* -------------------------
   Helpers
-------------------------- */

function getRedirectTo(path = "auth/callback") {
  // Expo Go vs Standalone håndteres af Linking.createURL
  return Linking.createURL(path);
}

function throwIfError(error) {
  if (!error) return;
  throw new Error(error.message || String(error));
}

function cleanStr(v) {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s : null;
}

/* -------------------------
   Profiles helpers
-------------------------- */

/**
 * ✅ Sikrer at der findes en række i public.profiles for userId.
 * IMPORTANT:
 * - Skriver IKKE felter til null (overskriver ikke eksisterende data)
 * - RLS skal tillade select/insert/update for id = auth.uid()
 * - OnConflict: "id" matcher jeres primary key
 */
export async function ensureProfileRow(
  userId,
  { fullName, role, phone, email } = {}
) {
  if (!userId) return null;

  const payload = {
    id: userId,
    updated_at: new Date().toISOString(),
  };

  const full_name = cleanStr(fullName);
  const roleClean = cleanStr(role);
  const phoneClean = cleanStr(phone);
  const emailClean = cleanStr(email);

  // Kun sæt felter hvis vi har en “rigtig” værdi (undgå at nulstille)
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

/** Hent role fra profiles (bruges typisk i App.js bootstrap) */
export async function getUserRole(userId) {
  if (!userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  // Hvis RLS eller row mangler, returner null og lad appen håndtere det
  if (error) return null;
  return data?.role ?? null;
}

/* -------------------------
   Auth API
-------------------------- */

export async function signUpUser(email, password, fullName, role, phone) {
  const emailRedirectTo = getRedirectTo("auth/callback");

  const cleanEmail = cleanStr(email);
  if (!cleanEmail) throw new Error("Email mangler.");
  if (!password) throw new Error("Password mangler.");

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo,
      data: {
        full_name: cleanStr(fullName),
        role: cleanStr(role),
        phone: cleanStr(phone),
      },
    },
  });

  throwIfError(error);

  // ✅ Sørg for profiles-row (RLS skal tillade det)
  const userId = data?.user?.id || data?.session?.user?.id || null;
  if (userId) {
    try {
      await ensureProfileRow(userId, {
        fullName,
        role,
        phone,
        email: cleanEmail,
      });
    } catch (e) {
      // Signup kan stadig være “ok” hvis email confirmation er på (session=null),
      // men vi logger fordi det kan give problemer senere.
      console.warn("[authService] ensureProfileRow on signup failed:", e?.message || e);
    }
  }

  return data; // { user, session }
}

export async function signIn(email, password) {
  const cleanEmail = cleanStr(email);
  if (!cleanEmail) throw new Error("Email mangler.");
  if (!password) throw new Error("Password mangler.");

  const { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  throwIfError(error);

  // ✅ Ved login: sørg for profiles-row findes, men overskriv ikke eksisterende værdier
  const u = data?.user;
  if (u?.id) {
    const meta = u.user_metadata || {};
    const fullName = meta.full_name || meta.fullName || null;
    const role = meta.role || null;
    const phone = meta.phone || null;

    try {
      await ensureProfileRow(u.id, {
        fullName,
        role,
        phone,
        email: u.email || cleanEmail,
      });
    } catch (e) {
      console.warn(
        "[authService] ensureProfileRow on login failed:",
        e?.message || e
      );
    }
  }

  return data; // { user, session }
}

export async function logout() {
  const { error } = await supabase.auth.signOut();
  throwIfError(error);
  return true;
}

export async function getSession() {
  const { data, error } = await supabase.auth.getSession();
  throwIfError(error);
  return data?.session ?? null;
}

export async function getCurrentUser() {
  // getUser() læser fra session (og kan refreshe)
  const { data, error } = await supabase.auth.getUser();
  throwIfError(error);
  return data?.user ?? null;
}

export async function getUserId() {
  const session = await getSession();
  return session?.user?.id ?? null;
}

/** Password reset */
export async function sendPasswordReset(email) {
  const cleanEmail = cleanStr(email);
  if (!cleanEmail) throw new Error("Email mangler.");

  const redirectTo = getRedirectTo("auth/callback");

  const { data, error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });

  throwIfError(error);
  return data;
}

/** Efter recovery-link: opdatér password */
export async function updatePassword(newPassword) {
  if (!newPassword) throw new Error("Nyt password mangler.");

  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  throwIfError(error);

  // (valgfrit) sørg for profile row stadig findes
  const userId = data?.user?.id ?? null;
  if (userId) {
    try {
      await ensureProfileRow(userId, { email: data?.user?.email ?? null });
    } catch (e) {
      console.warn("[authService] ensureProfileRow after password update failed:", e?.message || e);
    }
  }

  return data;
}

/** Auth state listener (App.js bruger den) */
export function onAuthStateChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback?.(event, session);
  });
  return data.subscription;
}
