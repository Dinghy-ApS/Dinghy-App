// app.config.js
const {
  normalizeAppEnv,
  loadEnvironmentFile,
  validateBuildEnvironment,
} = require("./config/buildEnv");

const appEnv = normalizeAppEnv(
  process.env.APP_ENV || process.env.EXPO_PUBLIC_APP_ENV,
  process.env.EAS_BUILD_PROFILE
);
const loadedEnvironmentFile = loadEnvironmentFile(appEnv, __dirname);

process.env.APP_ENV = appEnv;
process.env.EXPO_PUBLIC_APP_ENV = appEnv;

const { errors, warnings, values } = validateBuildEnvironment(appEnv);

if (loadedEnvironmentFile) {
  console.log(`[env] Loaded ${loadedEnvironmentFile} for APP_ENV=${appEnv}.`);
} else {
  console.log(`[env] No local env file found for APP_ENV=${appEnv}; using process.env only.`);
}

if (warnings.length) {
  console.warn(`[env] ${warnings.join(" ")}`);
}

if (errors.length) {
  throw new Error(`[env] ${errors.join(" ")}`);
}

module.exports = {
  name: "Dinghy",
  slug: "dinghy",
  scheme: "dinghy",
  owner: "dinghy-aps",
  version: "1.0.0",
  orientation: "portrait",
  userInterfaceStyle: "light",
  icon: "./assets/Dinghy-logo1.png",
  splash: {
    image: "./assets/Dinghy-logo1.png",
    resizeMode: "contain",
    backgroundColor: "#55A6D5",
  },
  assetBundlePatterns: ["**/*"],

  ios: {
    bundleIdentifier: "dk.dinghy.app",
    buildNumber: "1.0.1",
    supportsTablet: true,
    usesAppleSignIn: true,
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        "Dinghy bruger din placering til at sætte opgavens position.",
      UIBackgroundModes: ["remote-notification"],
      ITSAppUsesNonExemptEncryption: false,
    },
  },

  android: {
    package: "dk.dinghy.app",
    versionCode: 1,
    config: {
      googleMaps: {
        apiKey: process.env.GOOGLE_MAPS_API_KEY,
      },
    },
    permissions: [
      "ACCESS_COARSE_LOCATION",
      "ACCESS_FINE_LOCATION",
      "POST_NOTIFICATIONS",
    ],
    adaptiveIcon: {
      foregroundImage: "./assets/Dinghy-logo1.png",
      backgroundColor: "#55A6D5",
    },
  },

  notification: {
    icon: "./assets/Dinghy-logo1.png",
    color: "#0B6EEF",
  },

  web: {
    favicon: "./assets/Dinghy-logo1.png",
  },

  plugins: [
    "expo-apple-authentication",
    "expo-notifications",
    "expo-video",
    "react-native-compressor",
    [
      "@criipto/verify-expo",
      {
        androidAppLinks: [], 
      },
    ],
    [
      "@sentry/react-native/expo",
      {
        url: "https://sentry.io/",
        project: "dinghy-mobile",
        organization: "dinghy-17",
        uploadSourceMaps: false,
      },
    ],
  ],

  extra: {
    EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY:
      values.stripePublishableKey,

    EXPO_PUBLIC_APP_ENV: appEnv,

    EXPO_PUBLIC_CRIIPTO_DOMAIN: values.criiptoDomain,
    EXPO_PUBLIC_CRIIPTO_CLIENT_ID: values.criiptoClientId,

    EXPO_PUBLIC_SENTRY_DSN: values.sentryDsn,
    SENTRY_DSN: values.sentryDsn,
    EXPO_PUBLIC_SENTRY_ENV: values.sentryEnvironment,
    EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION:
      values.requireOwnerEmailVerification,
    EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION:
      values.requireProviderEmailVerification,

    EXPO_PUBLIC_SUPABASE_URL: values.supabaseUrl,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: values.supabaseAnonKey,
    EXPO_PUBLIC_SUPABASE_PROJECT_REF: values.supabaseProjectRef,
    EXPO_PUBLIC_AUTH_WEB_BASE: values.authWebBase,
    AUTH_WEB_BASE: values.authWebBase,

    eas: {
      projectId: "34750e06-4f99-4623-a5ed-c7743b954ece",
    },
  },
};
