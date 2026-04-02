module.exports = {
  testEnvironment: "node",
  transform: {
    "^.+\\.[jt]sx?$": "babel-jest",
  },
  testMatch: ["**/__tests__/**/*.test.js"],
  modulePathIgnorePatterns: [
    "<rootDir>/android/",
    "<rootDir>/ios/",
    "<rootDir>/dist/",
  ],
  watchman: false,
  collectCoverageFrom: [
    "lib/schemas/jobSchema.js",
    "lib/schemas/bidSchema.js",
    "supabase/functions/_shared/payment-intent-core.js",
    "supabase/functions/_shared/stripe-webhook-core.js",
  ],
};
