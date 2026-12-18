# Existing cloud Supabase connection

The cloud target must be an existing, explicitly selected project. These helpers do not create projects, apply schemas, configure billing, deploy the application or copy local records.

## Owner input

1. In this project's terminal, run `npx supabase login`. Complete the browser step yourself; do not send an access token or database password in chat.
2. Identify the intended existing Dashboard project URL/ref. If more than one project is available, select it explicitly; a previously suggested name is not evidence that it exists.
3. Copy `.env.cloud.local.example` to `.env.cloud.local` without overwriting an existing file. In a local editor set `VITE_SUPABASE_URL` to the project's HTTPS API URL and `VITE_SUPABASE_ANON_KEY` to its public publishable (or legacy anon) key. Never use a secret/service_role key. Values and target refs do not belong in commits, PRs or shared logs.
4. `npm run cloud:doctor` checks the shape, CLI availability and public Auth settings without printing values. After the target/schema review below, `npm run dev:cloud` starts the cloud-connected app on `http://127.0.0.1:5186/`. It does not change the backend.

Local `dev:auth` remains on port5185 and the demo on port5173. Cloud env is separate from `.env.supabase.local` (the latter is for local Google provider secrets). No local account UUID, member, note, image or data dump is uploaded.

## Required read-only review before DB writes

- Verify ownership, selected project, platform versions and whether it is dedicated to this app.
- Run `supabase/inspection/cloud-preflight.sql` in a trusted read-only connection. It returns counts, not user content. Review actual migration history and existing schema/functions/policies separately if present.
- Any existing application table, Auth user, Storage bucket/object or migration history requires a collision/ownership review. Never reset the cloud DB, repair its history, use include-all, or replace an existing application's policies to force this app in.
- For the installed CLI, an explicit-target preview is `npx supabase db push --remote=<SELECTED_REF> --dry-run --skip-vault`. Inspect results privately. Do not omit the remote target: this CLI defaults to local. Do not use include-seed/include-roles. A dry run is not proof that every SQL statement is non-destructive.
- The current local migration history contains app-master INSERTs (initial environments/settings/common deck types) inside migration SQL, and compatibility data transformations/policy replacements. Omitting include-seed does NOT remove those embedded INSERTs. Under a no-seed cloud setup, prepare/review a schema-only plan and a separately approved initial configuration before applying anything. No schema-only baseline is automatically generated or applied by these helpers.

The private Storage bucket definitions and RLS/RPC schema are required infrastructure, separate from transferring existing Storage objects or sample records. No local snapshot/database dump should be used for the cloud connection.

## Google Auth and redirects

For the selected cloud project's Auth, enable Google using the intended OAuth Web client, then add its HTTPS callback to Google Cloud:

- Google authorized redirect: `https://<SELECTED_REF>.supabase.co/auth/v1/callback`.
- Google authorized JavaScript origin for PC development: `http://127.0.0.1:5186`.
- Cloud Supabase additional allowed application redirect: `http://127.0.0.1:5186/auth/callback`.

Review the cloud Auth's existing Site URL/allowlist before changing them; do not copy the entire local config onto an existing project. The Management API supports a targeted PATCH of `/v1/projects/{ref}/config/auth` with `external_google_enabled`, `external_google_client_id`, `external_google_secret` and redirect fields. A properly scoped local management credential or Dashboard operation is required; provider secret values must stay in memory/local secret storage and must not be echoed through config diffs or request/response logs. These helpers do not issue that PATCH.

After cloud Google login, the cloud account starts pending. The initial cloud admin requires the verified cloud Auth UUID and explicit approval. Local admin IDs are not reused. Application membership is keyed by Auth UUID, not an independent email-merge routine.

## Mobile and verification boundaries

Cloud Supabase gives a hosted HTTPS API but does not make an HTTP LAN application a secure context. The app requires PKCE S256/WebCrypto. A phone's localhost points at the phone. Real mobile OAuth needs an approved reachable trusted HTTPS application origin and matching Auth/Google redirects. No tunnel, Cloudflare deployment or new cloud project is implied by connecting an existing database.

[CLI dry-run](https://supabase.com/docs/reference/cli/supabase-db-push) · [Auth config API](https://supabase.com/docs/reference/api/v1-update-auth-service-config) · [Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
