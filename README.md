# Dinghy Mobile

Dinghy is an Expo / React Native marketplace app that connects boat owners with marine service providers. The mobile app talks to Supabase for auth, Postgres data, RLS-protected APIs, Realtime, and Edge Functions, and uses Stripe Connect for marketplace payments and provider payouts.

This repo now includes:

- hardened environment separation for `development`, `staging`, and `production`
- Stripe payment intent creation and webhook handling
- Zod validation for high-risk input paths
- targeted tests for payment and status logic
- reviews V1 with database constraints and RLS

For environment details, start with [ENVIRONMENT.md](./ENVIRONMENT.md). For backend function variables, see [supabase/functions/README.md](./supabase/functions/README.md). For release and incident procedures, see [RUNBOOK.md](./RUNBOOK.md).

## Core Stack

- Expo 54 + React Native 0.81
- React Navigation
- Supabase Auth, Postgres, Realtime, RLS, Edge Functions
- Stripe Connect + `@stripe/stripe-react-native`
- Zod for validation
- Jest for targeted backend/domain tests
- Sentry for error reporting

## Prerequisites

- Node.js LTS and `npm`
- Xcode for iOS simulator work
- Android Studio for Android emulator work
- Docker Desktop if you want to run Supabase locally
- Supabase CLI for migrations and Edge Functions
- Stripe CLI if you want to test webhooks locally

## Local Setup

From the repo root:

```bash
cd HarborHub_Business_Development
npm install
```

Create environment files from the template:

```bash
cp .env.example .env.development
cp .env.example .env.staging
cp .env.example .env.production
```

Fill the values for the environment you are working against. The app reads only the file that matches `APP_ENV`, with a legacy `.env` fallback only for local development.

Minimum app variables for first launch:

- `APP_ENV`
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`
- `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_AUTH_WEB_BASE`

Recommended before team use:

- `EXPO_PUBLIC_SUPABASE_PROJECT_REF`
- `EXPO_PUBLIC_CRIIPTO_DOMAIN`
- `EXPO_PUBLIC_CRIIPTO_CLIENT_ID`
- `EXPO_PUBLIC_SENTRY_DSN`
- `GOOGLE_MAPS_API_KEY`

## Environment Model

The app has one explicit environment selector:

- `development`
- `staging`
- `production`

Use it consistently across Expo, EAS, Supabase, and Stripe:

```bash
APP_ENV=development npm start
APP_ENV=staging npm start
APP_ENV=production npm start
```

Build-time and runtime checks will fail fast if required values are missing or if production points at obviously non-production Supabase or Stripe settings.

More detail: [ENVIRONMENT.md](./ENVIRONMENT.md)

## Run The Expo App

Start Metro:

```bash
cd HarborHub_Business_Development
APP_ENV=development npm start
```

Run on iOS:

```bash
APP_ENV=development npm run ios
```

Run on Android:

```bash
APP_ENV=development npm run android
```

Run on web:

```bash
APP_ENV=development npm run web
```

Quick config sanity check without launching the app:

```bash
APP_ENV=development node -e "require('./app.config.js')"
```

## Run Supabase Locally

This repo supports local Supabase CLI work. The checked-in config lives in `supabase/config.toml`.

Start the local stack:

```bash
cd HarborHub_Business_Development
supabase start
```

Stop it:

```bash
supabase stop
```

Rebuild the local database from migrations:

```bash
supabase db reset
```

Notes:

- Docker must be running before `supabase start`.
- This repo does not include a committed local Edge Function env file. For `supabase functions serve`, either export variables in your shell or use an untracked env file with `--env-file`.
- Payment, email, push, and AI-related flows still depend on real external secrets even when Supabase itself is running locally.

## Apply Migrations

Create a new migration:

```bash
cd HarborHub_Business_Development
supabase migration new your_change_name
```

Test migrations locally:

```bash
supabase db reset
```

Push pending migrations to a linked remote project:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Before pushing to staging or production:

- confirm you are linked to the correct Supabase project
- confirm the target project has the right secrets for that environment
- read the new SQL for destructive or locking behavior

## Deploy Edge Functions

This repo contains Edge Functions for payments, Stripe webhooks, notifications, auth flows, Connect onboarding, and utility workflows. The most payment-critical functions are:

- `create-payment-intent`
- `stripe-webhook`
- `connect-create-account`
- `connect-account-link`
- `connect-account-status`

Set secrets before deploy:

```bash
supabase secrets set --project-ref <project-ref> \
  APP_ENV=staging \
  SUPABASE_URL=https://<project-ref>.supabase.co \
  SUPABASE_ANON_KEY=<anon-key> \
  SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
  STRIPE_SECRET_KEY=<stripe-secret-key> \
  STRIPE_WEBHOOK_SECRET=<stripe-webhook-secret>
```

Deploy one function:

```bash
supabase functions deploy create-payment-intent --project-ref <project-ref>
```

Deploy the webhook handler:

```bash
supabase functions deploy stripe-webhook --project-ref <project-ref>
```

Serve a function locally:

```bash
supabase functions serve create-payment-intent --env-file ./supabase/.env.local
```

Important: `supabase/config.toml` explicitly lists many functions, but not every function folder currently in `supabase/functions/` is declared there. Review that file before assuming local CLI behavior matches every deployed function automatically.

## Stripe Webhooks

Marketplace payments depend on Stripe webhooks reaching the `stripe-webhook` Edge Function.

Current event handling includes:

- `payment_intent.succeeded`
- `payment_intent.payment_failed`
- `account.updated`
- `charge.dispute.created`

High-level flow:

1. The app calls `create-payment-intent`.
2. Stripe confirmation happens in the mobile app.
3. Stripe sends the event to `stripe-webhook`.
4. The webhook updates `payments` and `service_requests`.
5. The app reflects the new payment/request status.

For local webhook forwarding with Stripe CLI:

```bash
stripe listen \
  --events payment_intent.succeeded,payment_intent.payment_failed,account.updated,charge.dispute.created \
  --forward-to http://127.0.0.1:54321/functions/v1/stripe-webhook
```

After creating or rotating the webhook endpoint secret, update `STRIPE_WEBHOOK_SECRET` in the matching Supabase environment and redeploy `stripe-webhook`.

## Run Tests

The test suite is intentionally small and focused on high-risk logic.

Run all tests:

```bash
cd HarborHub_Business_Development
npm test
```

Watch mode:

```bash
npm run test:watch
```

Coverage:

```bash
npm run test:coverage
```

Current targeted coverage areas:

- job creation validation
- bid submission validation
- payment intent input and Stripe payload logic
- webhook payment status transitions
- review rule logic

## Architecture Overview

At a high level:

- `App.js` and the component tree provide the Expo / React Native UI.
- `supabase.js` creates the app’s Supabase client from validated runtime config.
- `services/` contains frontend data-access helpers and business actions.
- `lib/schemas/` contains Zod validation for high-risk domain inputs.
- `supabase/migrations/` contains database schema, constraints, RPCs, triggers, and RLS changes.
- `supabase/functions/` contains Edge Functions for payments, notifications, auth, and automation.

Critical flows:

- Job marketplace flow: owner creates request -> providers bid -> owner accepts bid.
- Payment flow: app requests PaymentIntent -> Stripe SDK confirms payment -> webhook marks payment/request state.
- Review flow: owner can leave one review for the accepted provider after a paid request, enforced by DB constraints and RLS.

## Troubleshooting

### App crashes on startup with an env error

- Run `APP_ENV=development node -e "require('./app.config.js')"` to surface build-time env issues.
- Check `.env.<environment>` exists and matches `APP_ENV`.
- Confirm Stripe key mode matches the environment:
  - `development` / `staging` => `pk_test_...`
  - `production` => `pk_live_...`

### Supabase local stack will not start

- Confirm Docker Desktop is running.
- Retry `supabase start`.
- If schema state is messy, use `supabase db reset`.

### Payment intent creation fails

- Confirm the service request is in an eligible payment state.
- Confirm the accepted provider exists and has a `stripe_account_id`.
- Confirm the provider’s Stripe account is fully onboarded and `charges_enabled`.
- Confirm Stripe secrets are set in the target Supabase project.

### Stripe payment succeeds in Stripe but the app does not update

- Check that `stripe-webhook` is deployed to the correct environment.
- Check `STRIPE_WEBHOOK_SECRET` matches the current endpoint.
- Inspect `webhook_logs` and `payments` rows in Supabase.
- Replay the event from Stripe after fixing the endpoint or secret mismatch.

### Reviews cannot be submitted

- Confirm the signed-in user is the request owner.
- Confirm the request is paid or has a succeeded payment record.
- Confirm there is an accepted provider on the request.
- Confirm there is not already a review for the same `service_request_id`, `owner_id`, and `provider_id`.
- Check the reviews RLS migration is applied in the target environment.

## Repo Pointers

- Environment model: [ENVIRONMENT.md](./ENVIRONMENT.md)
- Edge Function variables: [supabase/functions/README.md](./supabase/functions/README.md)
- Operational procedures: [RUNBOOK.md](./RUNBOOK.md)
