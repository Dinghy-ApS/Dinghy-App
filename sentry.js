// sentry.js — initialize Sentry (production only)
import * as Sentry from "@sentry/react-native";
import Constants from "expo-constants";

export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

const dsn = Constants.expoConfig?.extra?.SENTRY_DSN;

Sentry.init({
  dsn: dsn ?? "",
  enabled: !__DEV__ && !!dsn,
  environment: "production",
  integrations: [navigationIntegration],
  sampleRate: 1.0, // TODO: Skru ned til 0.2-0.5 når app er stabil i produktion
  tracesSampleRate: 1.0, // TODO: Skru ned til 0.2-0.5 når app er stabil i produktion
});
