# Dinghy Runbook

This runbook is intentionally short. Use it for routine releases, configuration changes, and first-line incident response.

## Rotate Secrets

Use this when rotating Supabase keys, Stripe keys, webhook secrets, Sentry DSN, or app env values.

1. Decide the target environment: `development`, `staging`, or `production`.
2. Generate or fetch the replacement secret in the source system.
3. Update the local untracked env file for that environment if developers need it.
4. Update Supabase project secrets:

```bash
cd HarborHub_Business_Development
supabase secrets set --project-ref <project-ref> KEY=value
```

5. Update EAS environment values for mobile builds if the variable is used by the app build or runtime.
6. If the secret affects Edge Functions, redeploy the affected function.
7. If the secret affects Stripe webhooks, update the endpoint secret and redeploy `stripe-webhook`.
8. Smoke test the affected flow.

Minimum smoke tests after rotation:

- app launches with the intended `APP_ENV`
- login works
- payment intent creation works in the target environment
- webhook delivery succeeds

## Deploy A New Migration

1. Create the migration locally:

```bash
cd HarborHub_Business_Development
supabase migration new your_change_name
```

2. Test it locally:

```bash
supabase db reset
```

3. Review the SQL for locks, destructive statements, and RLS side effects.
4. Link the correct project:

```bash
supabase link --project-ref <project-ref>
```

5. Push migrations:

```bash
supabase db push
```

6. Verify the changed tables, RPCs, triggers, or policies in the target environment.
7. Run `npm test` if the migration touches payment, status, or review logic.

## Deploy An Edge Function

1. Confirm the function name and target project.
2. Confirm required secrets exist in that Supabase project.
3. Deploy:

```bash
cd HarborHub_Business_Development
supabase functions deploy <function-name> --project-ref <project-ref>
```

4. Trigger a small smoke test for that function.
5. If the function is payment-related, also verify downstream DB writes or webhook behavior.

Functions worth extra caution:

- `create-payment-intent`
- `stripe-webhook`
- `connect-create-account`
- `connect-account-link`
- `connect-account-status`

## Register Or Update Stripe Webhook Endpoints

1. Choose the correct Stripe mode:
   `development` and `staging` use test mode.
   `production` uses live mode.
2. Create or update the endpoint URL:

```text
https://<project-ref>.supabase.co/functions/v1/stripe-webhook
```

3. Subscribe the endpoint to:
- `payment_intent.succeeded`
- `payment_intent.payment_failed`
- `account.updated`
- `charge.dispute.created`

4. Copy the new signing secret.
5. Update `STRIPE_WEBHOOK_SECRET` in the matching Supabase project.
6. Redeploy `stripe-webhook`.
7. Send a Stripe test event or replay a recent event to confirm delivery.

For local forwarding:

```bash
stripe listen \
  --events payment_intent.succeeded,payment_intent.payment_failed,account.updated,charge.dispute.created \
  --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
```

## Verify Environment Config Before Release

Release checklist:

1. Confirm the EAS build profile matches the intended environment.
2. Confirm `APP_ENV` is correct.
3. Confirm the app uses the correct Supabase project URL and anon key.
4. Confirm Stripe key mode matches the environment:
   non-production => test keys
   production => live keys
5. Confirm `EXPO_PUBLIC_AUTH_WEB_BASE` is the correct environment URL.
6. Confirm Supabase Edge Function secrets use the same environment.
7. Confirm `STRIPE_WEBHOOK_SECRET` belongs to the current webhook endpoint.
8. Run the config sanity check:

```bash
cd HarborHub_Business_Development
APP_ENV=production node -e "require('./app.config.js')"
```

9. Run the targeted tests:

```bash
npm test
```

10. Do one payment-path smoke test in the target environment before broad rollout.

## Handle A Failed Payment Issue

Use this when a boat owner says payment failed or a provider was not marked paid.

1. Find the `service_request_id`.
2. Inspect the matching `payments` row:
   check `status`, `external_id`, `amount`, `stripe_account_id`, and timestamps.
3. Inspect `service_requests`:
   check the current request status and accepted provider fields.
4. Inspect `webhook_logs` for the Stripe event ID and event type.
5. In Stripe, inspect the PaymentIntent and delivery log for the webhook endpoint.
6. If Stripe shows success but Supabase does not:
   verify `stripe-webhook` is deployed to the right project
   verify `STRIPE_WEBHOOK_SECRET`
   replay the event after fixing config
7. If payment intent creation failed before confirmation:
   check provider onboarding
   check `charges_enabled`
   check request eligibility for payment
8. If the issue is resolved by replaying a webhook, note the root cause before closing it.

## Check Review Flow / Permissions

Use this when a user cannot leave a review or a provider profile shows unexpected review data.

1. Find the `service_request_id`, `owner_id`, and `provider_id`.
2. Confirm the request owner matches the authenticated user.
3. Confirm the request points to the accepted provider.
4. Confirm the request is review-eligible:
   status is `paid` or `reviewed`, or there is a succeeded payment record.
5. Check whether a review already exists for:
   `service_request_id`, `owner_id`, `provider_id`
6. Confirm the reviews RLS migration is applied:
   `20260402203000_reviews_rls.sql`
7. Confirm the review hardening migration is applied:
   `20260402183000_reviews_v1_hardening.sql`
8. If averages look wrong, check provider aggregate columns:
   `rating`, `rating_sum`, `rating_count`, `review_count`

Current V1 review behavior:

- authenticated users can read reviews
- only the request owner can insert
- insert is allowed only for the accepted provider on an eligible paid request
- update and delete are denied by default
