# Environment Model

This project now uses one explicit app environment selector:

- `APP_ENV=development`
- `APP_ENV=staging`
- `APP_ENV=production`

## Local config sources

Create one file per environment:

- `.env.development`
- `.env.staging`
- `.env.production`

`app.config.js` loads only the file that matches `APP_ENV`.

Migration note:

- local `development` may still fall back to a legacy `.env`
- `staging` and `production` do not fall back to `.env`

## EAS mapping

`eas.json` maps build profiles directly to the environment model:

- `development` -> `APP_ENV=development`
- `staging` -> `APP_ENV=staging`
- `preview` -> extends `staging`
- `production` -> `APP_ENV=production`

## Safety checks

Build-time and runtime checks now enforce:

- required Supabase public app config is present
- required Stripe publishable key is present
- production cannot use Stripe test keys
- non-production cannot use Stripe live keys
- production cannot use obviously non-production Supabase/Auth endpoints

The Stripe edge functions also validate:

- `APP_ENV`
- `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET` where relevant

See [.env.example](./.env.example) for the full variable list and [supabase/functions/README.md](./supabase/functions/README.md) for backend env requirements.
