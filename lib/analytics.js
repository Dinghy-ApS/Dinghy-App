// lib/analytics.js
import PostHog from "posthog-react-native";

export const posthogClient = new PostHog("phc_pQJufnJj8vrKC2ZiXAv5z285khtBhbwwwmdz9oNYCTYd", {
  host: "https://eu.i.posthog.com",
  captureAppLifecycleEvents: true,
});

// ─── Identity ─────────────────────────────────────────────────────────────────

export function identifyUser(user) {
  if (!user?.id) return;
  posthogClient.identify(user.id, {
    role: user.role ?? null,
    email: user.email ?? null,
    created_at: user.created_at ?? null,
  });
}

export function resetUser() {
  posthogClient.reset();
}

// ─── Bid flow events ──────────────────────────────────────────────────────────

export function captureJobCreated({ transport_mode, category }) {
  posthogClient.capture("job_created", { transport_mode, category });
}

export function captureBidReceived({ job_id, provider_id, amount }) {
  posthogClient.capture("bid_received", { job_id, provider_id, amount });
}

export function captureBidAccepted({ job_id, time_to_accept_hours }) {
  posthogClient.capture("bid_accepted", { job_id, time_to_accept_hours });
}

export function captureAppointmentConfirmed({ job_id }) {
  posthogClient.capture("appointment_confirmed", { job_id });
}

export function capturePaymentCompleted({ job_id, amount }) {
  posthogClient.capture("payment_completed", { job_id, amount });
}
