# Service Category Audit

Audit date: 2026-04-06

Status legend:
- `canonical`: current source-of-truth or primary runtime path
- `legacy-compatible`: still referenced for rollout/backwards compatibility, but no longer primary
- `problematic`: should not remain an active rollout dependency
- `non-category`: mentions `app_meta` / `app_metadata` but is unrelated to service categories

## Runtime category source

- `services/categories/catalog.js:1,40,193` — canonical category contract, root derivation, normalization, `misc.custom` fallback, snapshot building. Status: `canonical`.
- `services/categories/index.js:18,29,64,91,96` — loads `service_categories` from Supabase, caches rows, exposes roots/leaves/meta helpers. Status: `canonical`.
- `services/providers/catalog.js:2,4` — `getAvailableServices()` now reads the canonical category tree instead of `app_meta.service_catalog`. Status: `canonical`.

## Request creation, reads, edits, and writes

- `services/requests/normalize.js:16,69,91,103,123` — request insert/UI normalization writes `category_key`, derives `category_root`, mirrors `service_type` only for compatibility. Status: `canonical`.
- `services/requests/crud.js:15,19,27,44` — request creation uses canonical normalized payload and has rollout-safe retry if `service_requests.category_root` is not deployed yet. Status: `canonical`.
- `services/requests/updates.js:82,98,101,104,194,226,241,248,267` — request updates normalize all category fields around `category_key`, derive `category_root`, and preserve `service_type` as legacy mirror only. Status: `canonical`.
- `services/requests/jobs.js:391,405,516,585,587` — request read normalization prefers `category_key`, resolves root labels/icons from canonical data, and queries `category_root` when available with legacy fallback select support. Status: `canonical`.
- `components/boatowners/requests/NewRequestScreen.js:249,334,377,421,464,479,493,498` — new request flow uses canonical root -> leaf selection, validates `misc.custom`, and submits canonical category fields. Status: `canonical`.
- `components/boatowners/requests/EditRequestScreen.js:186,190,442,475,813,855,870` — edit request flow rebuilds the selected leaf from canonical fields and saves back `category_key`/derived root. Status: `canonical`.
- `components/boatowners/requests/OwnerJobsScreen.js:101,116,319` — owner request list titles/grouping now prefer canonical category fields and derive root from `category_key`. Status: `canonical`.
- `components/boatowners/profile/OwnerHistoryScreen.js:91,105` — owner history cards now prefer canonical category labels over legacy `service_type`. Status: `canonical`.

## Picker UI and draft state

- `stores/useDraftStore.js:69,70,98,99` — draft state now persists `selectedRootId` and `customCategoryText` for the canonical picker. Status: `canonical`.
- `components/boatowners/requests/newRequest/useServiceSelector.js:61,109,125,166,200,240,319` — shared picker hook loads canonical categories, keeps root/leaf state in sync, calls `suggest-service-tasks`, and supports `misc.custom`. Status: `canonical`.
- `components/boatowners/requests/newRequest/steps/ServiceStep.js:19,63,203` — root chips, leaf selection, and free-text input for `misc.custom`. Status: `canonical`.

## Service book and service entry alignment

- `services/servicebook/entries.js:42,55,56,57` — manual service book entry creation writes canonical `category_key`, derived `category_root`, and compatibility `service_type`. Status: `canonical`.
- `services/servicebook/metadata.js:89,93,111,135,204` — service book grouping/inference now prefers `category_key`, with only legacy keyword/component compatibility left. Status: `legacy-compatible`.
- `components/boatowners/servicebook/OwnerLogRepairScreen.js:120,132,177,205,221` — manual service book entry UI loads canonical categories, preserves `misc.custom`, and saves canonical fields. Status: `canonical`.
- `components/boatowners/servicebook/OwnerServiceBookTimelineScreen.js:159,316,351` — service book display/grouping resolves icon/root from canonical category metadata and only keeps `service_type` in search fallback. Status: `canonical`.
- `components/mechanics/requests/finishJob/FinishJobContext.js:166,172,193` — finish-job flow loads canonical leaf options from `service_categories` for entry finalization. Status: `canonical`.
- `supabase/functions/servicebook-finalize-entry/index.ts:148,153,157,267,334,347,381` — request completion and service entry upsert now use canonical category resolution, derive root from canonical key, and only keep `service_type` as compatibility output. Status: `canonical`.

## Provider/job matching and provider-facing surfaces

- `components/mechanics/requests/requestsfeed/JobsFeedScreen.js:122,339,366,375` — provider jobs feed now matches provider services against canonical `category_key` first, with legacy compatibility values still accepted. Status: `canonical`.
- `components/mechanics/requests/AssignedJobsScreen.js:29,109` — assigned jobs use normalized canonical request data. Status: `canonical`.
- `components/mechanics/profile/ProviderCalendarScreen.js:114,127` — provider calendar titles now prefer canonical category labels/keys over `service_type`. Status: `canonical`.
- `components/mechanics/profile/ProviderCompletedJobsScreen.js:28,42` — completed jobs titles now prefer canonical category labels/keys over `service_type`. Status: `canonical`.
- `components/mechanics/profile/ProviderReviewsScreen.js:30,44,131` — provider review titles now prefer canonical category labels/keys. Status: `canonical`.
- `services/providers/reviews.js:13,21,247,262` — review feed fetches `category_key` and resolves review titles from the canonical model. Status: `canonical`.
- `services/providers/portfolio.js:33,42,54,84,93` — provider portfolio reads `category_key` and renders canonical category labels instead of relying on `service_type`. Status: `canonical`.

## Suggestion, chat, and server-side flows

- `supabase/functions/suggest-service-tasks/index.ts:29,30,38,161,195,222` — suggestion function loads allowed leaf keys from `service_categories` and emits canonical `category_key` values. Status: `canonical`.
- `supabase/functions/suggest-next-service/index.ts:89,111,144` — next-service suggestion logic reads service book categories from canonical fields. Status: `canonical`.
- `supabase/functions/notify-providers-job-match/index.ts:35,38,127,155` — job match notifications prefer canonical `category_key` but still include legacy `service_type` and payload arrays for compatibility while provider service arrays are migrated. Status: `legacy-compatible`.
- `supabase/functions/chat/index.ts:320,375,409,448,455` — chat tools now select and display canonical category fields for both requests and service entries. Status: `canonical`.

## Category constants and compatibility maps

- `constants/serviceCategories.js:3` — file explicitly documents that runtime source-of-truth moved to `service_categories`. Status: `canonical note`.
- `constants/serviceCategories.js:13-61` — keyword hints for text inference/backfill support. Status: `legacy-compatible`.
- `constants/serviceCategories.js:63-81` — legacy component-to-category mapping kept for controlled compatibility and review queries. Status: `legacy-compatible`.
- `constants/serviceCategories.js:84-92` — thin wrappers around canonical helpers. Status: `legacy-compatible`.

## Database migrations and SQL scripts

- `supabase/migrations/20260322121000_service_categories.sql:1-34` — original flat `service_categories` table introduction and first `category_key` columns. Status: `legacy-compatible`.
- `supabase/migrations/20260406103000_finalize_service_categories.sql:3-65,85-142` — final hierarchical schema, indexes, `updated_at` trigger, derived-root triggers, and non-destructive backfill. Status: `canonical`.
- `supabase/scripts/service_categories_upsert.sql:3-95,150-153` — canonical root + leaf upsert catalog, including `misc.custom` with `allow_free_text = true`, and safe deactivation of rows not in the new catalog. Status: `canonical`.
- `supabase/scripts/service_category_backfill.sql:5-77,81-129` — conservative backfill for `service_requests` and `service_entries` using explicit mappings only, then deriving `category_root`. Status: `canonical`.
- `supabase/scripts/service_category_review_queries.sql:2-41,45-84,87-131,134-218` — unresolved-row review queries, legacy frequency reports, and service book component validation. Status: `canonical`.

## Remaining legacy or risky references

- `supabase/migrations/update_service_categories.sql:6-171` — historical migration still writes `app_meta.service_catalog`, truncates `service_categories`, and backfills too aggressively (`category_key = category_root`, `category_key = service_type`). This should not be used as the final rollout artifact. Status: `problematic`.
- `services/requests/winterStorage.js:148-152,313,327` — winter storage still uses a dedicated `service_type` task marker (`winter_storage`) outside the normal service category picker. This is a separate workflow and was not folded into the canonical service category catalog in this refactor. Status: `legacy-compatible`.
- `services/servicebook/metadata.js:204` and `constants/serviceCategories.js:84` — `categoryRootFromType` is retained as a compatibility alias, but it now simply derives root from canonical key semantics. Status: `legacy-compatible`.

## Non-category `app_meta` / `app_metadata` references

- `services/requests/tables.js:5` and `services/providers/tables.js:5` — table-name constants only; no `service_catalog` usage. Status: `non-category`.
- `supabase/migrations/20260328130000_email_webhook_triggers.sql:5,9,15` and `supabase/migrations/20260405120000_send_service_request_completed_trigger.sql:5,7,10,18` — `app_meta` is used for webhook secret storage, not categories. Status: `non-category`.
- `supabase/functions/auth-provider-signup/index.ts:18,93` and `supabase/functions/auth-provider-confirm-email/index.ts:18,86` — Supabase Auth `app_metadata` usage, unrelated to service categories. Status: `non-category`.

## Tests added for this refactor

- `__tests__/serviceCategoryCatalog.test.js:3,48,56` — verifies hierarchical snapshot building, `misc.custom` fallback, and refusal to promote flat legacy `service_type` values into canonical category keys. Status: `canonical`.
- `__tests__/serviceRequestNormalize.test.js:3,8,37,54` — verifies request insert normalization, derived root behavior, `misc.custom`, and legacy compatibility handling. Status: `canonical`.
- `__tests__/serviceBookMetadata.test.js:1,40,50,60` — verifies service book component normalization, canonical `category_key` preference, and legacy component-key mapping compatibility. Status: `canonical`.

## Audit conclusion

- No active runtime read of `app_meta.service_catalog` remains in app code or edge functions.
- `service_categories` is now the only runtime source-of-truth inside this repository.
- `category_key` is the primary category field across request creation, editing, rendering, completion, service entry creation, and service book grouping.
- `category_root` is treated as derived data.
- `service_type` remains present only for compatibility, historical data migration, and intentionally separate legacy flows.
