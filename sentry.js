// sentry.js — initialize Sentry (production only)
import * as Sentry from "@sentry/react-native";
import { runtimeEnv } from "./config/runtimeEnv";

export const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

const dsn = runtimeEnv.sentryDsn;

Sentry.init({
  dsn: dsn ?? "",
  enabled: !runtimeEnv.isDevelopment && !!dsn,
  environment: runtimeEnv.sentryEnvironment,
  integrations: [navigationIntegration],
  sampleRate: 1.0, // TODO: Skru ned til 0.2-0.5 når app er stabil i produktion
  tracesSampleRate: 1.0, // TODO: Skru ned til 0.2-0.5 når app er stabil i produktion
});

export { Sentry };
