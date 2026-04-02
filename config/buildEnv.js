const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const APP_ENVS = ["development", "staging", "production"];
const PROFILE_TO_APP_ENV = {
  development: "development",
  preview: "staging",
  staging: "staging",
  production: "production",
};
const NON_PRODUCTION_MARKER_RE =
  /(localhost|127\.0\.0\.1|0\.0\.0\.0|ngrok|dev|development|stage|staging|test|sandbox)/i;

function normalizeAppEnv(rawValue, fallbackProfile) {
  const fallback = PROFILE_TO_APP_ENV[String(fallbackProfile || "").trim().toLowerCase()] || "";
  let appEnv = String(rawValue || fallback || "development").trim().toLowerCase();

  if (appEnv === "dev") appEnv = "development";
  if (appEnv === "prod") appEnv = "production";

  if (!APP_ENVS.includes(appEnv)) {
    throw new Error(
      `[env] Invalid APP_ENV "${rawValue}". Expected one of: ${APP_ENVS.join(", ")}.`
    );
  }

  return appEnv;
}

function loadEnvironmentFile(appEnv, cwd = process.cwd()) {
  const preferredFile = `.env.${appEnv}`;
  const preferredPath = path.join(cwd, preferredFile);

  if (fs.existsSync(preferredPath)) {
    dotenv.config({ path: preferredPath });
    return preferredFile;
  }

  if (appEnv === "development") {
    const legacyPath = path.join(cwd, ".env");
    if (fs.existsSync(legacyPath)) {
      dotenv.config({ path: legacyPath });
      return ".env";
    }
  }

  return null;
}

function readEnv(name, fallbackNames = []) {
  const candidates = [name, ...fallbackNames];

  for (const candidate of candidates) {
    const value = process.env[candidate];
    if (typeof value === "string" && value.trim()) return value.trim();
  }

  return "";
}

function parseUrl(raw) {
  if (!raw) return null;

  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function getSupabaseProjectRef(supabaseUrl) {
  const parsed = parseUrl(supabaseUrl);
  const hostname = parsed?.hostname || "";
  return hostname.endsWith(".supabase.co") ? hostname.replace(/\.supabase\.co$/i, "") : "";
}

function validateBuildEnvironment(appEnv) {
  const supabaseUrl = readEnv("EXPO_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = readEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY");
  const stripePublishableKey = readEnv("EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY");
  const authWebBase = readEnv("EXPO_PUBLIC_AUTH_WEB_BASE", ["AUTH_WEB_BASE"]);
  const criiptoDomain = readEnv("EXPO_PUBLIC_CRIIPTO_DOMAIN");
  const criiptoClientId = readEnv("EXPO_PUBLIC_CRIIPTO_CLIENT_ID");
  const sentryDsn = readEnv("EXPO_PUBLIC_SENTRY_DSN", ["SENTRY_DSN"]);
  const supabaseProjectRef =
    readEnv("EXPO_PUBLIC_SUPABASE_PROJECT_REF") || getSupabaseProjectRef(supabaseUrl);

  const errors = [];
  const warnings = [];

  if (!supabaseUrl) errors.push("Missing EXPO_PUBLIC_SUPABASE_URL.");
  if (!supabaseAnonKey) errors.push("Missing EXPO_PUBLIC_SUPABASE_ANON_KEY.");
  if (!stripePublishableKey) errors.push("Missing EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY.");

  if (!authWebBase && appEnv !== "development") {
    errors.push("Missing EXPO_PUBLIC_AUTH_WEB_BASE.");
  } else if (!authWebBase) {
    warnings.push(
      "EXPO_PUBLIC_AUTH_WEB_BASE is missing. Development will fall back to https://www.dinghy.dk."
    );
  }

  if (supabaseUrl && !parseUrl(supabaseUrl)) {
    errors.push("EXPO_PUBLIC_SUPABASE_URL must be a valid URL.");
  }

  if (authWebBase && !parseUrl(authWebBase)) {
    errors.push("EXPO_PUBLIC_AUTH_WEB_BASE must be a valid URL.");
  }

  const supabaseUrlLower = String(supabaseUrl || "").toLowerCase();
  const authWebBaseLower = String(authWebBase || "").toLowerCase();

  if (appEnv === "production") {
    if (!/^pk_live_/.test(stripePublishableKey)) {
      errors.push("Production requires a Stripe live publishable key (pk_live_...).");
    }

    if (NON_PRODUCTION_MARKER_RE.test(supabaseUrlLower)) {
      errors.push("Production cannot use a localhost/dev/staging/test Supabase URL.");
    }

    if (NON_PRODUCTION_MARKER_RE.test(authWebBaseLower)) {
      errors.push("Production cannot use a localhost/dev/staging/test AUTH web base.");
    }
  } else if (/^pk_live_/.test(stripePublishableKey)) {
    errors.push(`${appEnv} cannot use a Stripe live publishable key (pk_live_...).`);
  }

  if (appEnv === "staging" && /localhost|127\.0\.0\.1|ngrok/i.test(supabaseUrlLower)) {
    errors.push("Staging cannot use a localhost or ngrok Supabase URL.");
  }

  if (supabaseProjectRef) {
    const derivedProjectRef = getSupabaseProjectRef(supabaseUrl);
    if (derivedProjectRef && derivedProjectRef !== supabaseProjectRef) {
      errors.push(
        `EXPO_PUBLIC_SUPABASE_PROJECT_REF (${supabaseProjectRef}) does not match EXPO_PUBLIC_SUPABASE_URL (${derivedProjectRef}).`
      );
    }
  }

  if (!criiptoDomain) warnings.push("EXPO_PUBLIC_CRIIPTO_DOMAIN is missing.");
  if (!criiptoClientId) warnings.push("EXPO_PUBLIC_CRIIPTO_CLIENT_ID is missing.");
  if (!sentryDsn) warnings.push("EXPO_PUBLIC_SENTRY_DSN/SENTRY_DSN is missing. Sentry will be disabled.");
  if (!readEnv("GOOGLE_MAPS_API_KEY")) warnings.push("GOOGLE_MAPS_API_KEY is missing.");

  return {
    errors,
    warnings,
    values: {
      appEnv,
      supabaseUrl,
      supabaseAnonKey,
      supabaseProjectRef,
      stripePublishableKey,
      authWebBase: authWebBase || "https://www.dinghy.dk",
      criiptoDomain,
      criiptoClientId,
      sentryDsn,
      sentryEnvironment: appEnv,
      requireOwnerEmailVerification:
        readEnv("EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION") || "true",
      requireProviderEmailVerification:
        readEnv("EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION") || "true",
    },
  };
}

module.exports = {
  normalizeAppEnv,
  loadEnvironmentFile,
  validateBuildEnvironment,
};
