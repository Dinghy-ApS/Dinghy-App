// constants/authProviders.js
// Central konfiguration for alle auth-metoder i Dinghy.

export const AUTH_METHODS = {
  EMAIL:  "email",
  GOOGLE: "google",
  APPLE:  "apple",
};

// Hvor mange sekunder før "Send igen" knappen aktiveres
export const OTP_RESEND_COOLDOWN_SEC = 30;

// Antal cifre i OTP-koden
export const OTP_LENGTH = 6;
