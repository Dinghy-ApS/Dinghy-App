// services/auth/api.js
import { supabase } from "../../supabase";
import { cleanStr, getRedirectTo, throwIfError } from "./helpers";
import { ensureProfileRow } from "./profiles";
import Constants from "expo-constants";

/**
 * Opret bruger.
 * VIGTIGT:
 * - Hvis Supabase returnerer en session (fx hvis email confirmation er OFF),
 *   så logger vi ud igen, så appen ikke skifter til logged-in flow.
 */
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

  const userId = data?.user?.id || data?.session?.user?.id || null;
  const hasActiveSession = !!data?.session?.access_token;

  // IMPORTANT: Ved email verification er der ofte ingen session endnu.
  // I det tilfælde vil profile-write ramme RLS (anon), så vi udsætter til første login.
  if (userId && hasActiveSession) {
    ensureProfileRow(userId, { fullName, role, phone, email: cleanEmail }).catch((e) => {
      console.warn("[auth] ensureProfileRow on signup failed:", e?.message || e);
    });
  } else if (!userId) {
    console.warn("[auth] signup returned no userId (can happen with email confirmation flows).");
  } else {
    console.log("[auth] signup has no active session; deferring profile row creation until login.");
  }

  // NEW: Hvis signup gav en aktiv session, så log ud igen (for at tvinge login-flow)
  if (data?.session) {
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        console.warn("[auth] signOut after signUp failed:", signOutError.message);
      }
    } catch (e) {
      console.warn("[auth] signOut after signUp threw:", e?.message || e);
    }
  }

  return data;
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
      console.warn("[auth] ensureProfileRow on login failed:", e?.message || e);
    }
  }

  return data;
}

/**
 * Logout (main).
 * Returnerer true hvis alt OK.
 */
export async function logout() {
  const { error } = await supabase.auth.signOut();
  throwIfError(error);
  return true;
}

/**
 * Alias så du kan kalde signOutUser() i UI uden at ændre alle steder.
 */
export async function signOutUser() {
  return logout();
}

export async function sendPasswordReset(email) {
  const cleanEmail = cleanStr(email);
  if (!cleanEmail) throw new Error("Email mangler.");

  const extra = Constants.expoConfig?.extra ?? {};
  const webBase = extra.AUTH_WEB_BASE ?? "https://www.harborhub.me";

  // ✅ Mail-link åbner ALTID en HTTPS side (fungerer på mobil + desktop)
  const redirectTo = `${webBase}/auth/reset`;

  const { data, error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo,
  });

  throwIfError(error);
  return data;
}

export async function updatePassword(newPassword) {
  if (!newPassword) throw new Error("Nyt password mangler.");

  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  throwIfError(error);

  const userId = data?.user?.id ?? null;
  if (userId) {
    try {
      await ensureProfileRow(userId, { email: data?.user?.email ?? null });
    } catch (e) {
      console.warn("[auth] ensureProfileRow after password update failed:", e?.message || e);
    }
  }

  return data;
}

export async function resendSignupVerification(email) {
  const cleanEmail = cleanStr(email);
  if (!cleanEmail) throw new Error("Email mangler.");

  const emailRedirectTo = getRedirectTo("auth/callback");

  const { data, error } = await supabase.auth.resend({
    type: "signup",
    email: cleanEmail,
    options: { emailRedirectTo },
  });

  throwIfError(error);
  return data;
}

export function isEmailVerified(user) {
  return !!user?.email_confirmed_at;
}
