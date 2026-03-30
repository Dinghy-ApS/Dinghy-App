// services/auth/api.js
import { supabase } from "../../supabase";
import { cleanStr, getRedirectTo, throwIfError } from "./helpers";
import { ensureProfileRow } from "./profiles";
import Constants from "expo-constants";
import { isProviderEmailVerificationRequired } from "./verification";

const PROVIDER_SIGNUP_FUNCTION = "auth-provider-signup";
const PROVIDER_CONFIRM_EMAIL_FUNCTION = "auth-provider-confirm-email";

function isProviderRole(role) {
  return cleanStr(role) === "provider";
}

function isEmailNotConfirmedError(error) {
  const msg = String(error?.message || "").toLowerCase();
  return msg.includes("email not confirmed");
}

async function signUpProviderWithoutEmailVerification({
  email,
  password,
  fullName,
  phone,
}) {
  const extra = Constants.expoConfig?.extra ?? {};
  const { data, error } = await supabase.functions.invoke(PROVIDER_SIGNUP_FUNCTION, {
    body: {
      email,
      password,
      fullName: cleanStr(fullName),
      phone: cleanStr(phone),
    },
    headers: {
      "x-app-secret": extra.APP_FUNCTION_SECRET ?? "",
    },
  });

  throwIfError(error);

  if (!data?.ok) {
    throw new Error(data?.error || "Kunne ikke oprette mekaniker-konto.");
  }

  return data;
}

async function tryAutoConfirmProviderEmail(email) {
  try {
    const extra = Constants.expoConfig?.extra ?? {};
    const { data, error } = await supabase.functions.invoke(PROVIDER_CONFIRM_EMAIL_FUNCTION, {
      body: { email },
      headers: {
        "x-app-secret": extra.APP_FUNCTION_SECRET ?? "",
      },
    });

    if (error) {
      console.warn("[auth] provider confirm-email function failed:", error?.message || error);
      return false;
    }

    return !!data?.ok && !!data?.isProvider;
  } catch (e) {
    console.warn("[auth] provider confirm-email function threw:", e?.message || e);
    return false;
  }
}

/**
 * Opret bruger.
 * VIGTIGT:
 * - Hvis Supabase returnerer en session (fx hvis email confirmation er OFF),
 *   så logger vi ud igen, så appen ikke skifter til logged-in flow.
 */
export async function signUpUser(email, password, fullName, role, phone) {
  const emailRedirectTo = getRedirectTo("auth/callback");

  const cleanEmail = cleanStr(email);
  const cleanRole = cleanStr(role);
  const requireProviderEmailVerification = isProviderEmailVerificationRequired();
  if (!cleanEmail) throw new Error("Email mangler.");
  if (!password) throw new Error("Password mangler.");

  // Tjek om telefonnummeret allerede er i brug (begge flows)
  const normalizedPhone = String(phone || "").replace(/[\s\-().]/g, "") || null;
  if (normalizedPhone) {
    const { data: phoneUsed } = await supabase.rpc("phone_exists", { p_phone: normalizedPhone });
    if (phoneUsed) {
      throw new Error("Dette telefonnummer er allerede registreret. Log ind i stedet.");
    }
  }

  if (isProviderRole(cleanRole) && !requireProviderEmailVerification) {
    const providerData = await signUpProviderWithoutEmailVerification({
      email: cleanEmail,
      password,
      fullName,
      phone,
    });

    return {
      user: providerData?.user ?? null,
      session: null,
    };
  }

  const { data, error } = await supabase.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo,
      data: {
        full_name: cleanStr(fullName),
        role: cleanRole,
        phone: cleanStr(phone),
      },
    },
  });

  throwIfError(error);

  // Supabase returnerer en bruger med tom `identities`-array når e-mailen
  // allerede er registreret (email confirmation flow). Ingen fejl kastes, men
  // der sendes heller ingen bekræftelsesmail — vi håndterer det eksplicit.
  if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("Denne e-mail er allerede registreret. Brug 'Glemt adgangskode' hvis du vil nulstille din adgangskode.");
  }

  const userId = data?.user?.id || data?.session?.user?.id || null;
  const hasActiveSession = !!data?.session?.access_token;

  // IMPORTANT: Ved email verification er der ofte ingen session endnu.
  // I det tilfælde vil profile-write ramme RLS (anon), så vi udsætter til første login.
  if (userId && hasActiveSession) {
    ensureProfileRow(userId, { fullName, role: cleanRole, phone, email: cleanEmail }).catch((e) => {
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
  const requireProviderEmailVerification = isProviderEmailVerificationRequired();
  if (!cleanEmail) throw new Error("Email mangler.");
  if (!password) throw new Error("Password mangler.");

  let { data, error } = await supabase.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });

  if (!requireProviderEmailVerification && error && isEmailNotConfirmedError(error)) {
    const providerAutoConfirmed = await tryAutoConfirmProviderEmail(cleanEmail);
    if (providerAutoConfirmed) {
      const retry = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      data = retry.data;
      error = retry.error;
    }
  }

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
  const webBase = extra.AUTH_WEB_BASE ?? "https://www.dinghy.dk";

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

// ─── Email OTP ────────────────────────────────────────────────────────────────

/**
 * Gensend bekræftelsesmail (bruges hvis "Confirm email" er slået til i Supabase).
 */
export async function resendConfirmation(email) {
  const clean = cleanStr(email);
  if (!clean) throw new Error("Email mangler.");
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: clean,
  });
  if (error) throw error;
}

/**
 * Send OTP-kode til email.
 */
export async function sendOtp(email) {
  const clean = cleanStr(email);
  if (!clean) throw new Error("Email mangler.");

  const { data, error } = await supabase.auth.signInWithOtp({
    email: clean,
    options: { shouldCreateUser: true },
  });
  throwIfError(error);
  return data;
}

/**
 * Verificér email OTP-kode.
 * Returns { user, session }
 */
export async function verifyOtp(email, token) {
  const clean = cleanStr(email);
  if (!clean) throw new Error("Email mangler.");
  if (!token) throw new Error("Manglende kode.");

  const { data, error } = await supabase.auth.verifyOtp({
    email: clean,
    token: cleanStr(token),
    type:  "email",
  });
  throwIfError(error);

  const u = data?.user;
  if (u?.id) {
    const meta = u.user_metadata || {};
    ensureProfileRow(u.id, {
      fullName: meta.full_name || meta.fullName || null,
      role:     meta.role || null,
      phone:    meta.phone || null,
      email:    clean,
    }).catch((e) => console.warn("[auth] ensureProfileRow after OTP verify:", e?.message || e));
  }

  return data;
}

// ─── Google OAuth ─────────────────────────────────────────────────────────────

/**
 * Start Google OAuth-flow via browser redirect.
 * Returnerer { url } som skal åbnes med Linking.openURL() eller WebBrowser.
 */
export async function getGoogleOAuthUrl() {
  const redirectTo = getRedirectTo("auth/callback");

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      skipBrowserRedirect: true,
      queryParams: {
        prompt: "select_account",
      },
    },
  });

  throwIfError(error);
  if (!data?.url) throw new Error("Kunne ikke starte Google-login.");
  return data.url;
}

/**
 * Afgør om brugeren er ny (første login) baseret på created_at vs last_sign_in_at.
 */
export function isNewUser(user) {
  if (!user) return false;
  const created = new Date(user.created_at).getTime();
  const lastSignIn = new Date(user.last_sign_in_at).getTime();
  // Tillad 10 sekunders tolerance (provider round-trips)
  return Math.abs(created - lastSignIn) < 10_000;
}
