# Edge Function Environment

The app now uses a clear three-environment model:

- `development`
- `staging`
- `production`

Set `APP_ENV` in every Supabase project so payment/connect functions can enforce the right Stripe key mode and reject obviously wrong endpoints.

## Canonical shared variables

Set one environment-specific set of these in each Supabase project:

- `APP_ENV`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

## Stripe marketplace variables

Required for the Stripe Connect + payments flow:

- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

Rules:

- `development` and `staging` should use Stripe test keys.
- `production` must use Stripe live keys.

## Other function-specific integrations

Set only where the matching function needs them:

- `DB_WEBHOOK_SECRET`
- `RESEND_API_KEY`
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`

## Legacy aliases

Some functions still accept these legacy names during migration:

- `HARBORHUB_SUPABASE_URL`
- `HARBORHUB_SUPABASE_SERVICE_ROLE_KEY`

Prefer the canonical `SUPABASE_*` names for all new setup.
