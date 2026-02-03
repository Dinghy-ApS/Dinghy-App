// services/auth/socialAuth.js
import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import * as Random from "expo-random";
import * as Crypto from "expo-crypto";

import { supabase } from "../../supabase";
import { ensureProfileRow } from "./profiles";
import { cleanStr, throwIfError } from "./helpers";

// Expo anbefaler dette når man bruger openAuthSessionAsync (Facebook-flow)
WebBrowser.maybeCompleteAuthSession();

const APP_SCHEME = "harborhub";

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

function getDeepLinkRedirect(path = "auth/callback") {
  // harborhub://auth/callback
  return Linking.createURL(path, { scheme: APP_SCHEME });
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

/**
 * ✅ Facebook (OAuth via Supabase) -> WebBrowser -> exchangeCodeForSession
 */
export async function signInWithFacebookOAuth({ fullName, role, phone } = {}) {
  const redirectTo = getDeepLinkRedirect("auth/callback");

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "facebook",
    options: {
      redirectTo,
      // hvis supabase-js ikke kender den: ignoreres typisk bare
      skipBrowserRedirect: true,
    },
  });
  throwIfError(error);

  const authUrl = data?.url;
  if (!authUrl) throw new Error("Mangler OAuth URL fra Supabase.");

  const res = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);

  if (res.type !== "success" || !res.url) {
    // cancelled / dismissed
    return false;
  }

  const parsed = Linking.parse(res.url);
  const code = parsed?.queryParams?.code;

  if (!code) {
    const errMsg =
      parsed?.queryParams?.error_description ||
      parsed?.queryParams?.error ||
      "Facebook login fejlede (mangler code).";
    throw new Error(String(errMsg));
  }

  const { error: exchErr } = await supabase.auth.exchangeCodeForSession(String(code));
  throwIfError(exchErr);

  await applyPostAuthProfilePatch({ fullName, role, phone });

  return true;
}
