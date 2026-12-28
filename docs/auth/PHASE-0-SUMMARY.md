# Phase 0: what we fixed, and what comes next

*28 December 2026. GLP Coach identity platform.*

**In one line:** before adding new ways to sign in, we made the existing Google
sign-in and the data behind it safer. Phase 0 is live.

## What we fixed

| Problem | What could happen | Now |
|---|---|---|
| The sign-in return link accepted any destination | A crafted link could send someone to another website after signing in | Only pages on our own site are allowed |
| Failed sign-ins gave one vague message | Users did not know what went wrong | A clear message for common cases, such as cancelling |
| Two pages were missing from the sign-in check | Injections and Taper relied on their own checks only | Both are protected like the other private pages |
| Users had broad rights over their own profile | Someone could mark their own account as paid | Users can write only name, medication, dose and start date |
| Users could delete their own AI reports | This reset the once-a-week limit on paid AI calls | Users can read reports, not change them |
| No record of sign-ins | No way to investigate a problem | Each Google sign-in success or failure is logged, without emails or health data |
| A database housekeeping function was open to everyone | Unnecessary exposure | Access removed; it still does its job |
| The code's database setup did not match the live one | A new copy of the app would be missing tables | A catch-up script closes the main gaps |

We also added automated tests and a technical guide (`CONTEXT.md`).

## Checked on the live site

Sign-in, cancelled sign-in, new-account onboarding, daily log and injection log
all work. Both successful and cancelled sign-ins appear in the log.

## What we are doing next

Four known issues:

1. **Account deletion fails** for anyone who has a profile.
2. **Protein target** assumes everyone weighs 80 kg.
3. **Waitlist** saves the same email more than once.
4. **A weekly scheduled job on GitHub** calls the wrong address and does nothing.
   A second scheduler already does this work.

## What this sets up

The aim is an identity platform built in phases. With Phase 0 in place:

- New sign-in methods can reuse the same return page, messages and sign-in log.
- We can see whether sign-ins succeed, so a new method can be judged on evidence.
- Users cannot change their own paid status, so paid features can rely on it.
- Fixing account deletion gives users a clean way to be removed.

Which sign-in method or feature comes in the next phase is still to be decided.

## Limits to keep in mind

- Sign-ins that fail before reaching Google are not logged.
- There is no "delete my account" button in the app.
- Old sign-in log entries are never cleared.
