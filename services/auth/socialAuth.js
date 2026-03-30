// services/auth/socialAuth.js
import { Platform } from "react-native";
import * as Random from "expo-random";
import * as Crypto from "expo-crypto";

import { supabase } from "../../supabase";
import { ensureProfileRow } from "./profiles";
import { cleanStr, throwIfError } from "./helpers";

// Optional: expo-device (kun for bedre fejlbeskeder)
let ExpoDevice = null;
try {
  ExpoDevice = require("expo-device");
} catch (_) {
  ExpoDevice = null;
}

// Apple kan mangle i visse builds – gør import robust
let AppleAuthentication = null;
try {
  AppleAuthentication = require("expo-apple-authentication");
} catch (_) {
  AppleAuthentication = null;
}

// expo-web-browser bruges til Google OAuth redirect
let WebBrowser = null;
try {
  WebBrowser = require("expo-web-browser");
} catch (_) {
  WebBrowser = null;
}

// Uint8Array -> hex string (0-9a-f)
function toHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function createNonce(byteLength = 32) {
  // 32 bytes -> 64 hex chars
  const bytes = await Random.getRandomBytesAsync(byteLength);
  return toHex(bytes);
}

function appleFriendlyError(e) {
  const code = e?.code || "UNKNOWN";
  // Expo/Apple: ERR_REQUEST_CANCELED er normal “brugeren annullerede”
  if (code === "ERR_REQUEST_CANCELED") return null;

  if (code === "ERR_REQUEST_UNKNOWN") {
    const isSim = ExpoDevice?.isDevice === false;
    return (
      "Apple-login fejlede (ERR_REQUEST_UNKNOWN). " +
      (isSim
        ? "Du kører i iOS Simulator. Prøv på en fysisk iPhone eller log ind i Simulator Settings med en Apple ID. "
        : "") +
      "Tjek også at iOS-build’en er signeret med korrekt Apple Team, og at 'Sign In with Apple' capability/entitlements er tilføjet i Xcode."
    );
  }

  // fallback
  return (
    e?.message ||
    `Apple-login fejlede (kode: ${code}). Prøv igen eller tjek din iOS opsætning.`
  );
}

/**
 * Efter social login vil vi gemme rolle/navn/telefon,
 * så resten af appen virker (owner/provider flows).
 */
async function applyPostAuthProfilePatch({ fullName, role, phone } = {}) {
  const patch = {
    full_name: cleanStr(fullName),
    role: cleanStr(role),
    phone: cleanStr(phone),
  };

  Object.keys(patch).forEach((k) => patch[k] == null && delete patch[k]);
  if (Object.keys(patch).length === 0) return;

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  throwIfError(userErr);

  const u = userData?.user;
  if (!u?.id) return;

  const { error: updErr } = await supabase.auth.updateUser({ data: patch });
  throwIfError(updErr);

  await ensureProfileRow(u.id, {
    fullName: patch.full_name ?? null,
    role: patch.role ?? null,
    phone: patch.phone ?? null,
    email: u.email ?? null,
  });
}

/**
 * ✅ Google OAuth via expo-web-browser
 * Åbner browser med Supabase OAuth URL, venter på callback deep-link,
 * og exchange koden for en Supabase-session.
 * Returnerer true ved succes, false hvis bruger annullerede.
 */
export async function signInWithGoogle() {
  if (!WebBrowser) {
    throw new Error("expo-web-browser er ikke installeret. Kør: expo install expo-web-browser");
  }

  const { getGoogleOAuthUrl } = require("./api");
  const { getRedirectTo } = require("./helpers");

  const url = await getGoogleOAuthUrl();
  const redirectUrl = getRedirectTo("auth/callback");

  const result = await WebBrowser.openAuthSessionAsync(url, redirectUrl);

  console.log("[GoogleAuth] openAuthSessionAsync result:", result.type, result.url ?? "");

  if (result.type === "cancel" || result.type === "dismiss") {
    // iOS kan lukke browseren og åbne appen via deep link i stedet.
    // App.js's Linking-handler tager sig af det — returner false her.
    console.log("[GoogleAuth] Browseren lukket (dismiss/cancel) – afventer evt. deep link.");
    return false;
  }
  if (result.type !== "success") {
    throw new Error(
      `Google-login blev afbrudt (${result.type}). Hvis du tester i iOS Simulator, prøv på en rigtig iPhone i stedet.`
    );
  }

  // Udtræk authorization code fra callback-URL og exchange for session
  const callbackUrl = result.url;
  if (!callbackUrl) return false;

  const parsed = new URL(callbackUrl);

  // PKCE flow: URL indeholder ?code=...
  const code = parsed.searchParams.get("code");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw new Error(error.message);
  } else {
    // Implicit flow: URL indeholder #access_token=...&refresh_token=...
    const hash = parsed.hash.slice(1);
    const params = new URLSearchParams(hash);
    const access_token  = params.get("access_token");
    const refresh_token = params.get("refresh_token");
    if (access_token && refresh_token) {
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) throw new Error(error.message);
    } else {
      return false;
    }
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const u = sessionData?.session?.user;
  if (!u?.id) return false;

  const meta = u.user_metadata || {};
  await ensureProfileRow(u.id, {
    fullName: meta.full_name || meta.name || null,
    role:     meta.role || null,
    phone:    meta.phone || null,
    email:    u.email || null,
  }).catch((e) => console.warn("[GoogleAuth] ensureProfileRow:", e?.message || e));

  return true;
}

/**
 * ✅ Apple (native) -> Supabase (signInWithIdToken)
 */
export async function signInWithAppleNative({ fullName, role, phone } = {}) {
  if (Platform.OS !== "ios") {
    throw new Error("Apple-login er kun tilgængelig på iOS.");
  }

  if (!AppleAuthentication?.isAvailableAsync || !AppleAuthentication?.signInAsync) {
    throw new Error(
      "Apple-login er ikke tilgængelig i denne build. Rebuild dev-client/beta build og prøv igen."
    );
  }

  const available = await AppleAuthentication.isAvailableAsync();
  if (!available) {
    throw new Error("Apple-login er ikke tilgængelig på denne enhed.");
  }

  try {
    // ✅ nonce best practice: rawNonce (client) + sha256(rawNonce) sendes til Apple
    const rawNonce = await createNonce();
    const hashedNonce = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      rawNonce
      // default encoding = HEX (matcher Supabase’s forventning om sha256 hex)
    );

    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      // Apple får den hashed nonce (string)
      nonce: hashedNonce,
    });

    const identityToken = credential?.identityToken;
    if (!identityToken) {
      throw new Error("Mangler identityToken fra Apple.");
    }

    // Supabase får RAW nonce (så den kan validere mod token’s nonce)
    const { error } = await supabase.auth.signInWithIdToken({
      provider: "apple",
      token: identityToken,
      nonce: rawNonce,
    });
    throwIfError(error);

    const appleName =
      credential?.fullName
        ? AppleAuthentication.formatFullName(credential.fullName)
        : null;

    await applyPostAuthProfilePatch({
      fullName: fullName ?? appleName,
      role,
      phone,
    });

    return true;
  } catch (e) {
    // Debug log (hjælper enormt)
    console.log("[AppleAuth] error code:", e?.code, "message:", e?.message);

    // User cancelled
    if (e?.code === "ERR_REQUEST_CANCELED") return false;

    // Give nicer message for unknown
    const nice = appleFriendlyError(e);
    if (nice) throw new Error(nice);

    throw e;
  }
}
