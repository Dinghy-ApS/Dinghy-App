const APP_ENVS = new Set(["development", "staging", "production"]);
const NON_PRODUCTION_MARKER_RE =
  /(localhost|127\.0\.0\.1|0\.0\.0\.0|ngrok|dev|development|stage|staging|test|sandbox)/i;

type FunctionEnvOptions = {
  requireAppEnv?: boolean;
  requireSupabaseAnonKey?: boolean;
  requireSupabaseServiceRoleKey?: boolean;
  requireStripeSecretKey?: boolean;
  requireStripeWebhookSecret?: boolean;
};

export type FunctionEnv = {
  appEnv: "development" | "staging" | "production";
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
};

function readEnv(name: string, fallbackNames: string[] = []): string {
  for (const candidate of [name, ...fallbackNames]) {
    const value = Deno.env.get(candidate);
    if (value && value.trim()) return value.trim();
  }
  return "";
}

function normalizeAppEnv(rawValue: string): FunctionEnv["appEnv"] | "" {
  let appEnv = String(rawValue || "").trim().toLowerCase();

  if (appEnv === "dev") appEnv = "development";
  if (appEnv === "prod") appEnv = "production";

  return APP_ENVS.has(appEnv)
    ? (appEnv as FunctionEnv["appEnv"])
    : "";
}

export function getFunctionEnv(options: FunctionEnvOptions = {}): FunctionEnv {
  const rawAppEnv = readEnv("APP_ENV", ["EXPO_PUBLIC_APP_ENV"]);
  const appEnv = normalizeAppEnv(rawAppEnv) || "development";
  const supabaseUrl = readEnv("SUPABASE_URL", ["HARBORHUB_SUPABASE_URL"]);
  const supabaseAnonKey = readEnv("SUPABASE_ANON_KEY");
  const supabaseServiceRoleKey = readEnv("SUPABASE_SERVICE_ROLE_KEY", [
    "HARBORHUB_SUPABASE_SERVICE_ROLE_KEY",
  ]);
  const stripeSecretKey = readEnv("STRIPE_SECRET_KEY");
  const stripeWebhookSecret = readEnv("STRIPE_WEBHOOK_SECRET");

  const errors: string[] = [];

  if (options.requireAppEnv && !normalizeAppEnv(rawAppEnv)) {
    errors.push("Missing APP_ENV. Set APP_ENV to development, staging, or production.");
  }

  if (!supabaseUrl) {
    errors.push("Missing SUPABASE_URL (or HARBORHUB_SUPABASE_URL).");
  }

  if (options.requireSupabaseAnonKey && !supabaseAnonKey) {
    errors.push("Missing SUPABASE_ANON_KEY.");
  }

  if (options.requireSupabaseServiceRoleKey && !supabaseServiceRoleKey) {
    errors.push(
      "Missing SUPABASE_SERVICE_ROLE_KEY (or HARBORHUB_SUPABASE_SERVICE_ROLE_KEY)."
    );
  }

  if (options.requireStripeSecretKey && !stripeSecretKey) {
    errors.push("Missing STRIPE_SECRET_KEY.");
  }

  if (options.requireStripeWebhookSecret && !stripeWebhookSecret) {
    errors.push("Missing STRIPE_WEBHOOK_SECRET.");
  }

  if (appEnv === "production") {
    if (stripeSecretKey && !/^sk_live_/.test(stripeSecretKey)) {
      errors.push("Production requires a Stripe live secret key (sk_live_...).");
    }
    if (supabaseUrl && NON_PRODUCTION_MARKER_RE.test(supabaseUrl.toLowerCase())) {
      errors.push("Production cannot use a localhost/dev/staging/test Supabase URL.");
    }
  } else if (stripeSecretKey && /^sk_live_/.test(stripeSecretKey)) {
    errors.push(`${appEnv} cannot use a Stripe live secret key (sk_live_...).`);
  }

  if (appEnv === "staging" && /localhost|127\.0\.0\.1|ngrok/i.test(supabaseUrl.toLowerCase())) {
    errors.push("Staging cannot use a localhost or ngrok Supabase URL.");
  }

  if (errors.length) {
    throw new Error(errors.join(" "));
  }

  return {
    appEnv,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    stripeSecretKey,
    stripeWebhookSecret,
  };
}
