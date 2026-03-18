// sentry.js — initialize Sentry (production only)
import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";

export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

const dsn = Constants.expoConfig?.extra?.SENTRY_DSN;

if (!__DEV__ && dsn) {
  Sentry.init({
    dsn,
    enabled: true,
    environment: "production",
    integrations: [navigationIntegration],
    tracesSampleRate: 0.2,
  });
}
