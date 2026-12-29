# Auth: context

Identity platform, phase 0. The only sign-in method is Google, through Supabase Auth.

## Architecture

| Piece | File | Role |
|---|---|---|
| Browser client | `lib/supabase/client.ts` | `createClient()` for client components |
| Server clients | `lib/supabase/server.ts` | `createClient()` (session cookies, RLS) and `createServiceRoleClient()` (bypasses RLS) |
| Middleware | `middleware.ts` | Calls `getUser()`, refreshes cookies, sends signed-out users to `/login` |
| Login page | `app/login/page.tsx` | Starts Google sign-in, shows errors |
| Callback | `app/auth/callback/route.ts` | Exchanges the code for a session |
| Redirect guard | `lib/auth/safe-redirect.ts` | Validates `next` |
| Error codes | `lib/auth/errors.ts` | Allowlist of codes and the messages shown |
| Audit log | `lib/auth/events.ts` | Writes `public.auth_events` |
| Sign-out | `components/NavBar.tsx` | `auth.signOut()` |

Protected by middleware: `/dashboard`, `/log`, `/logs`, `/report`, `/onboarding`,
`/injections`, `/taper`. A new protected page must be added to `config.matcher`.
API routes are not covered: each calls `getUser()` itself. The cron routes use
`CRON_SECRET` instead of a session. Vercel cron (`vercel.json`) is the only
scheduler.

## Conventions

- Use the shared `createClient` from `lib/supabase/`. `middleware.ts` is the one
  exception, because it reads and writes cookies on the request and response.
- On the server, trust `getUser()`, not `getSession()`.
- Redirect URLs are exact match. Register each full
  `https://<origin>/auth/callback` in Supabase, with no wildcards.
- Pass every redirect target from a request through `safeRedirectPath`.
- Never display or store `error_description` or other provider text. Add new
  codes to the allowlist in `lib/auth/errors.ts`.
- `auth_events` holds no passwords, tokens, raw emails, IP addresses or health
  data. Only the service role writes it.
- Users may write only `name`, `medication`, `current_dose` and `start_date` on
  `users_profile`. A new user-writable column needs its own grant in a migration.

## Google sign-in with PKCE

```mermaid
sequenceDiagram
    actor U as User
    participant B as Browser (/login)
    participant S as Supabase Auth
    participant G as Google
    participant C as /auth/callback
    participant DB as Postgres

    U->>B: Continue with Google
    B->>S: GET /auth/v1/health
    B->>B: Create code_verifier, store it in a cookie
    B->>S: GET /authorize (provider=google, code_challenge, redirect_to)
    S->>G: Redirect to consent screen
    U->>G: Choose account and consent
    G->>S: Redirect to /auth/v1/callback
    S->>B: Redirect to /auth/callback?code=…
    B->>C: GET /auth/callback?code=… (with verifier cookie)
    C->>S: exchangeCodeForSession(code + code_verifier)
    alt success
        S-->>C: Session and user
        C->>DB: auth_events: success (service role)
        C-->>B: Set session cookies, redirect to /dashboard
    else provider error or failed exchange
        C->>DB: auth_events: failure + code (service role)
        C-->>B: Redirect to /login?error=code
    end
```

The verifier cookie belongs to one origin. `NEXT_PUBLIC_APP_URL` must be the
origin users sign in from, or they arrive on another host without a session.

## auth_events

One row per sign-in attempt that reaches the callback: `event = 'sign_in'`,
`method = 'google'`, `outcome`, `error_code`, `user_id` (null on failure, and
after the account is deleted).

- Failures before the redirect (auth server unreachable, `signInWithOAuth`
  error) happen in the browser and are not recorded.
- The callback is public, so anyone can create failure rows by requesting it.
- A logging failure is written to the server log and never blocks sign-in.
- Nothing deletes old rows yet.
- For detail behind a `server_error`, read Supabase Dashboard → Logs → Auth.

`009_waitlist_unique_email.sql` allows one waitlist row per
`lower(trim(email))`. The API treats a repeat signup as success.

## Account deletion

After `008_cascade_user_deletes.sql`, deleting a user in Supabase (Authentication
→ Users) permanently deletes their profile, logs, insights, injections,
maintenance goals and feedback. `auth_events` rows stay, with `user_id` cleared.
Users cannot delete their own profile row, and the app has no delete button.

## Protein target

`lib/protein.ts` is the only place it is calculated: 1.2 g per kg of the latest
logged `weight_kg` by `log_date`, however old, or 80 kg if none is logged. The
dashboard, off-ramp score and weekly and daily AI prompts use it.

## Database

Migrations in `supabase/migrations/` are applied by hand in the SQL editor, in
filename order. `006_catch_up_production.sql` matches the repo to the schema
dumped from production on 2026-12-27. Re-run `supabase/dump_schema.sql` to check
for new drift.

Row Level Security is on for every table. The `ensure_rls` event trigger turns it
on for new tables in `public`. `waitlist_signups` and `auth_events` have no
policies, so only the service role can use them.

Production is looser than a database built from the repo:

| Item | Production | Built from the repo |
|---|---|---|
| `health_logs.energy_level` 1 to 5 check | missing (the log API checks it) | present |
| `health_logs.log_date`, `weekly_insights.week_ending`, waitlist fields | nullable | `NOT NULL` |
| (user, date) indexes on `health_logs`, `weekly_insights` | only the unique key on `health_logs` | present |

`007_weekly_insights_read_only.sql` leaves users able only to read their own
`weekly_insights`. Writes go through the service role, so the 7-day limit in
`/api/insights` cannot be reset by deleting rows.

## Automated checks

`npm test` (Vitest, in `tests/`) and `npm run build`.

## Manual test checklist

Run on the production origin after deploying.

- [ ] New Google account: sign in, reach onboarding, save, see the dashboard
- [ ] Returning account: sign in and reach the dashboard
- [ ] Cancel on Google's screen: `/login` shows "cancelled or access was not granted"
- [ ] Open `/auth/callback` directly: `/login` shows "Sign-in did not complete"
- [ ] `/login?error=<b>x</b>` shows only the generic message
- [ ] Signed in, finish a sign-in with `next=//example.com`: stays on this site
- [ ] Signed out, open `/injections` and `/taper`: both go to `/login`
- [ ] Sign out, then use Back and reload: no protected data
- [ ] `auth_events` has a row for each success and failure above, with no personal data
- [ ] As a signed-in user, a REST `PATCH` of `users_profile.subscription_status` with the anon key is refused
- [ ] Onboarding, daily log, injection log and feedback still save
