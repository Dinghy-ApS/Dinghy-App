import Constants from "expo-constants";

const APP_ENVS = ["development", "staging", "production"];
const NON_PRODUCTION_MARKER_RE =
  /(localhost|127\.0\.0\.1|0\.0\.0\.0|ngrok|dev|development|stage|staging|test|sandbox)/i;

let warned = false;

function readEnv(name, fallbackNames = []) {
  const extra = Constants.expoConfig?.extra ?? {};
  const candidates = [name, ...fallbackNames];

  for (const candidate of candidates) {
    const fromExtra = extra?.[candidate];
    if (typeof fromExtra === "string" && fromExtra.trim()) return fromExtra.trim();

    const fromProcess = process?.env?.[candidate];
    if (typeof fromProcess === "string" && fromProcess.trim()) return fromProcess.trim();
  }

  return "";
}

function normalizeAppEnv(rawValue) {
  let appEnv = String(rawValue || "").trim().toLowerCase();

  if (!appEnv && typeof __DEV__ !== "undefined" && __DEV__) appEnv = "development";
  if (!appEnv) appEnv = "development";
  if (appEnv === "dev") appEnv = "development";
  if (appEnv === "prod") appEnv = "production";

  if (!APP_ENVS.includes(appEnv)) {
    throw new Error(
      `[env] Invalid EXPO_PUBLIC_APP_ENV "${rawValue}". Expected one of: ${APP_ENVS.join(", ")}.`
    );
  }

  return appEnv;
}

function toBool(value, fallback = false) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value === 1;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["1", "true", "yes", "on"].includes(normalized)) return true;
    if (["0", "false", "no", "off"].includes(normalized)) return false;
  }
  return fallback;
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

function validateRuntimeEnvironment(env) {
  const errors = [];
  const warnings = [];

  if (!env.supabaseUrl) errors.push("Missing EXPO_PUBLIC_SUPABASE_URL.");
  if (!env.supabaseAnonKey) errors.push("Missing EXPO_PUBLIC_SUPABASE_ANON_KEY.");
  if (!env.stripePublishableKey) errors.push("Missing EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY.");

  if (!env.supabaseUrlParsed) errors.push("EXPO_PUBLIC_SUPABASE_URL must be a valid URL.");

  if (!env.authWebBase && env.appEnv !== "development") {
    errors.push("Missing EXPO_PUBLIC_AUTH_WEB_BASE.");
  }

  if (env.authWebBase && !env.authWebBaseParsed) {
    errors.push("EXPO_PUBLIC_AUTH_WEB_BASE must be a valid URL.");
  }

  if (env.supabaseProjectRef && env.derivedSupabaseProjectRef) {
    if (env.supabaseProjectRef !== env.derivedSupabaseProjectRef) {
      errors.push(
        `EXPO_PUBLIC_SUPABASE_PROJECT_REF (${env.supabaseProjectRef}) does not match EXPO_PUBLIC_SUPABASE_URL (${env.derivedSupabaseProjectRef}).`
      );
    }
  }

  if (env.appEnv === "production") {
    if (!/^pk_live_/.test(env.stripePublishableKey)) {
      errors.push("Production requires a Stripe live publishable key (pk_live_...).");
    }
    if (NON_PRODUCTION_MARKER_RE.test(String(env.supabaseUrl || "").toLowerCase())) {
      errors.push("Production cannot use a localhost/dev/staging/test Supabase URL.");
    }
    if (NON_PRODUCTION_MARKER_RE.test(String(env.authWebBase || "").toLowerCase())) {
      errors.push("Production cannot use a localhost/dev/staging/test AUTH web base.");
    }
  } else if (/^pk_live_/.test(env.stripePublishableKey)) {
    errors.push(`${env.appEnv} cannot use a Stripe live publishable key (pk_live_...).`);
  }

  if (!env.authWebBase) {
    warnings.push(
      "EXPO_PUBLIC_AUTH_WEB_BASE is missing. Development is using https://www.dinghy.dk."
    );
  }

  if (!env.criiptoDomain) warnings.push("EXPO_PUBLIC_CRIIPTO_DOMAIN is missing.");
  if (!env.criiptoClientId) warnings.push("EXPO_PUBLIC_CRIIPTO_CLIENT_ID is missing.");
  if (!env.sentryDsn) warnings.push("EXPO_PUBLIC_SENTRY_DSN is missing. Sentry will be disabled.");

  return { errors, warnings };
}

const appEnv = normalizeAppEnv(readEnv("EXPO_PUBLIC_APP_ENV", ["APP_ENV"]));
const authWebBase = readEnv("EXPO_PUBLIC_AUTH_WEB_BASE", ["AUTH_WEB_BASE"]);
const supabaseUrl = readEnv("EXPO_PUBLIC_SUPABASE_URL");

const runtimeEnv = {
  appEnv,
  isDevelopment: appEnv === "development",
  isStaging: appEnv === "staging",
  isProduction: appEnv === "production",
  supabaseUrl,
  supabaseUrlParsed: parseUrl(supabaseUrl),
  supabaseAnonKey: readEnv("EXPO_PUBLIC_SUPABASE_ANON_KEY"),
  stripePublishableKey: readEnv("EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY"),
  authWebBase: authWebBase || "https://www.dinghy.dk",
  authWebBaseParsed: parseUrl(authWebBase || "https://www.dinghy.dk"),
  criiptoDomain: readEnv("EXPO_PUBLIC_CRIIPTO_DOMAIN"),
  criiptoClientId: readEnv("EXPO_PUBLIC_CRIIPTO_CLIENT_ID"),
  sentryDsn: readEnv("EXPO_PUBLIC_SENTRY_DSN", ["SENTRY_DSN"]),
  sentryEnvironment: readEnv("EXPO_PUBLIC_SENTRY_ENV") || appEnv,
  requireOwnerEmailVerification: toBool(
    readEnv("EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION"),
    true
  ),
  requireProviderEmailVerification: toBool(
    readEnv("EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION"),
    true
  ),
  supabaseProjectRef:
    readEnv("EXPO_PUBLIC_SUPABASE_PROJECT_REF") || getSupabaseProjectRef(supabaseUrl),
  derivedSupabaseProjectRef: getSupabaseProjectRef(supabaseUrl),
};

const { errors, warnings } = validateRuntimeEnvironment(runtimeEnv);

if (warnings.length && !warned) {
  warned = true;
  console.warn(`[env] ${warnings.join(" ")}`);
}

if (errors.length) {
  throw new Error(
    `[env] Invalid runtime configuration for ${runtimeEnv.appEnv}: ${errors.join(" ")}`
  );
}

export { runtimeEnv };
