// /sentry/index.js
import * as Sentry from "@sentry/react-native";

// Opret navigation integration FØR Sentry.init, så den kan passes som integration.
export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;

if (!dsn) {
  console.warn("[Sentry] No DSN found (EXPO_PUBLIC_SENTRY_DSN). Sentry disabled.");
} else {
  try {
    Sentry.init({
      dsn,
      enableInExpoDevelopment: true,
      debug: typeof __DEV__ !== "undefined" ? __DEV__ : false,
      tracesSampleRate: 0.1,
      integrations: [navigationIntegration],
    });
  } catch (e) {
    console.warn("[Sentry] Init error:", e?.message);
  }
}

export { Sentry };
