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
  tracesSampleRate: 0.2,
});
