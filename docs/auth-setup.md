# Google Auth (local development)

No credentials are included. This is the application's OAuth configuration, separate from IDE connectors.

1. In an existing Google Cloud project, configure Google Auth Platform Branding/Audience/Data Access; add intended test accounts under Testing, and use only openid/email/profile scopes.
2. Create a Web application client. Authorized JavaScript origin: `http://127.0.0.1:5185`. Authorized redirect URI: `http://127.0.0.1:54321/auth/v1/callback`.
3. Copy `.env.supabase.local.example` to `.env.supabase.local` without overwriting an existing file. Enter `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` in a local editor, never in chat or VITE_ variables.
4. Enable the Google provider in `supabase/config.toml`, then run `npm run auth:restart` and `npm run auth:doctor`. The restart helper preserves local database data and hides CLI output that could contain keys.
5. `npm run dev:auth` starts the real adapter on `http://127.0.0.1:5185/`. Keep this origin throughout PKCE. The application callback is `/auth/callback`, while Google's registered callback is the Supabase API callback above.

New logins remain pending. To bootstrap the first administrator, verify the intended Auth UUID locally and explicitly update only that profile using a trusted database connection: `update public.profiles set role='admin',status='active' where id='VERIFIED_AUTH_UUID'::uuid;`. There is no first-login administrator or email-based application account merge.

The application requires PKCE S256 and WebCrypto. LAN HTTP generally lacks a secure context; localhost on a phone refers to the phone, not a development computer. Mobile real OAuth needs reachable trusted HTTPS for the app/API/callback, with matching Google and Supabase redirect configuration. No hosted infrastructure or deployment is supplied.

[Supabase Google](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [PKCE](https://supabase.com/docs/guides/auth/sessions/pkce-flow) · [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server)
