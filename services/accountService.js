// services/accountService.js  ✅ Supabase version
import Constants from "expo-constants";
import * as Linking from "expo-linking";
import { supabase } from "../supabase";

const extra = Constants.expoConfig?.extra ?? {};

// Din Supabase Edge Function base-url (uden trailing slash)
const SUPABASE_URL =
  extra.EXPO_PUBLIC_SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || "";

// Navnet på din Edge Function (fx "delete-user-data")
const DELETE_FN_NAME =
  extra.EXPO_PUBLIC_DELETE_USER_FN || process.env.EXPO_PUBLIC_DELETE_USER_FN || "delete-user-data";

function isHtml(s) {
  const t = String(s || "").trim().toLowerCase();
  return (
    t.startsWith("<!doctype") ||
    t.startsWith("<html") ||
    t.includes("<title>") ||
    t.includes("<body")
  );
}

function mustHaveEnv(value, name) {
  if (!value) throw new Error(`Mangler ${name}. Sæt den i app env/extra.`);
  return value;
}

/**
 * 1) Server-side sletning af data
 * - Kalder en Supabase Edge Function som selv håndterer RLS/privilegier og sletter alt for current user.
 * - Functionen skal verificere JWT (via Authorization: Bearer <access_token>)
 */
export async function requestServerDeleteUserData() {
  // Sørg for vi har en session (og token)
  const { data: sData, error: sErr } = await supabase.auth.getSession();
  if (sErr) throw sErr;

  const session = sData?.session;
  const accessToken = session?.access_token;
  const uid = session?.user?.id;

  if (!uid || !accessToken) throw new Error("Ikke logget ind.");

  const baseUrl = mustHaveEnv(SUPABASE_URL, "EXPO_PUBLIC_SUPABASE_URL");

  // Edge functions ligger typisk på: `${SUPABASE_URL}/functions/v1/<name>`
  const url = `${baseUrl.replace(/\/$/, "")}/functions/v1/${DELETE_FN_NAME}`;

  console.log("[DeleteAccount] url:", url);
  console.log("[DeleteAccount] uid:", uid);

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({}), // evt. payload hvis du vil
  });

  const text = await res.text();

  console.log("[DeleteAccount] HTTP:", res.status);
  console.log("[DeleteAccount] body preview:", text?.slice?.(0, 300));

  if (isHtml(text)) {
    throw new Error("Serveren returnerede et uventet svar. Tjek Edge Function logs.");
  }

  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    payload = { ok: false, raw: text };
  }

  if (!res.ok) {
    const msg =
      payload?.error ||
      payload?.message ||
      payload?.raw ||
      text ||
      `HTTP ${res.status}`;
    throw new Error(msg);
  }

  return payload;
}

/**
 * 2) Slet auth-brugeren i Supabase
 *
 * VIGTIGT:
 * - Supabase tillader ikke at en client bare "sletter sig selv" direkte via JS SDK.
 * - Den korrekte løsning er: Edge Function / server som bruger service_role key og sletter user via Admin API.
 *
 * Derfor: denne funktion kalder typisk samme Edge Function, eller en anden (fx "delete-auth-user"),
 * som gør: supabase.auth.admin.deleteUser(userId)
 */
export async function deleteAuthAccount() {
  // Her laver vi det simpelt:
  // - Kald Edge Functionen igen med et flag (hvis du vil skelne)
  // - Alternativt kan din delete-user-data function også slette auth-brugeren til sidst
  const { data: sData, error: sErr } = await supabase.auth.getSession();
  if (sErr) throw sErr;

  const session = sData?.session;
  const accessToken = session?.access_token;
  const uid = session?.user?.id;

  if (!uid || !accessToken) throw new Error("Ikke logget ind.");

  const baseUrl = mustHaveEnv(SUPABASE_URL, "EXPO_PUBLIC_SUPABASE_URL");
  const url = `${baseUrl.replace(/\/$/, "")}/functions/v1/${DELETE_FN_NAME}`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    // hvis du vil, kan din edge function tjekke action === "delete_auth"
    body: JSON.stringify({ action: "delete_auth" }),
  });

  const text = await res.text();

  if (!res.ok) {
    let payload = {};
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { raw: text };
    }

    // Supabase svarer typisk JSON ved fejl
    const msg = payload?.error || payload?.message || payload?.raw || text || `HTTP ${res.status}`;

    // "requires recent login" i Supabase-verdenen:
    // supabase kan returnere at session ikke er valid / for gammel / needs reauth
    // Vi mapper det til samme UX som før.
    const lower = String(msg).toLowerCase();
    if (lower.includes("jwt") || lower.includes("reauth") || lower.includes("expired")) {
      const err = new Error("Af sikkerhedshensyn skal du logge ind igen for at slette kontoen.");
      err.code = "auth/requires-recent-login";
      throw err;
    }

    throw new Error(msg);
  }

  // Efter server har slettet brugeren, ryd session lokalt
  await supabase.auth.signOut();
  return true;
}
