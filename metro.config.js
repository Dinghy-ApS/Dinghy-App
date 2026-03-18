// metro.config.js
const { getDefaultConfig } = require("expo/metro-config");
const { withSentryConfig } = require("@sentry/react-native/metro");

const config = getDefaultConfig(__dirname);

// Ignorér Supabase edge function kode (Deno/TS) så Metro ikke parser det
config.resolver.blockList = [
  /supabase\/functions\/.*/,
  /supabase\/\.temp\/.*/,
];

module.exports = withSentryConfig(config);
 