// app.config.js
require("dotenv").config();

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
      process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY,

    EXPO_PUBLIC_CRIIPTO_DOMAIN: process.env.EXPO_PUBLIC_CRIIPTO_DOMAIN,
    EXPO_PUBLIC_CRIIPTO_CLIENT_ID: process.env.EXPO_PUBLIC_CRIIPTO_CLIENT_ID,

    SENTRY_DSN: process.env.SENTRY_DSN || process.env.EXPO_PUBLIC_SENTRY_DSN,
    EXPO_PUBLIC_SENTRY_ENV:
      process.env.EXPO_PUBLIC_SENTRY_ENV || (process.env.NODE_ENV === "production" ? "production" : "development"),
    EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION:
      process.env.EXPO_PUBLIC_REQUIRE_OWNER_EMAIL_VERIFICATION || "true",
    EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION:
      process.env.EXPO_PUBLIC_REQUIRE_PROVIDER_EMAIL_VERIFICATION || "true",

    EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
    EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
    AUTH_WEB_BASE: "https://dinghy.dk",
    APP_FUNCTION_SECRET: process.env.APP_FUNCTION_SECRET,

    eas: {
      projectId: "34750e06-4f99-4623-a5ed-c7743b954ece",
    },
  },
};
