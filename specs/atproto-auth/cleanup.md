# Post-rollout cleanup

Tracks the debt this refactor _intentionally_ leaves behind for a transition
window, so a future agent/session can act on it directly instead of
re-deriving it from the diff. Nothing here is safe to remove at merge time.

## 1. Legacy JWT→session exchange path

The only item with real removal risk. Kept so existing installs with a
pre-overhaul cached JWT (no `refreshToken`) upgrade silently and immediately on
their first v2.9 authenticated call instead of being logged out or waiting for
the old 180-day JWT to approach expiry.

**Where it lives:**

- Server (`supabase/functions/auth-bridge/index.ts`):
  `handleLegacyExchange`, the `userId`+`expired_jwt` branch in `handleRefresh`,
  and the current call to `refreshUpstreamAtproto`. Once this migration path is
  gone, reassess the upstream-refresh helpers against the future PDS-write flow;
  routine Mustard session rotation no longer calls them.
- Client (`src/background/auth/SupabaseAuth.ts`): the "no `refreshToken` in
  cache → send legacy `{userId, expired_jwt}` shape" fallback in
  `getSupabaseJwt`.
- Tests: the legacy-shape fixture option in
  `test/e2e/authenticated/authenticated.fixture.ts` and the
  "silently exchanges a legacy jwt-only storage state…" case in
  `session-refresh.spec.ts`, plus the valid-long-lived legacy-cache regression
  in `test/background/auth/SupabaseAuth.test.ts`.
- Docs: transitional note in the `atproto-supabase-auth` skill.

**Why it's not just time-boxed:** the old JWT was accepted as identity proof
up to 365 days past its own 180-day expiry — a _guaranteed_-safe deadline is
theoretically ~545 days after rollout, which is useless as a practical target.
Use adoption evidence instead.

**Removal gate (all must hold):**

```mermaid
flowchart TD
    A[Ship refactor] --> B["Watch Supabase logs for<br/>'[auth-bridge] legacy exchange:' lines"]
    B --> C{Zero hits for<br/>30 consecutive days<br/>AND ≥90 days since rollout?}
    C -- no --> B
    C -- yes --> D["Bump app_config.min_client_version<br/>to force any dormant old build to update<br/>(belt-and-suspenders; store auto-update<br/>already covers most users)"]
    D --> E[Wait ~1 day for stragglers<br/>forced-updated by D to exchange once more]
    E --> F[Delete legacy path:<br/>server + client + fixture + skill doc]
```

`app_config.min_client_version` is the existing force-update gate (see
`AppStatusService.ts` / `supabase/migrations/008_app_config.sql`) — already
used for similar payload-shape retirements, e.g. `get-index-v2`.

## 2. Pre-upgrade `oauth_session.as_issuer` backfill — no action needed

**Correction of an earlier (wrong) assumption in this doc:** pre-upgrade
atproto `oauth_session` rows (authorized as a public client) are NOT "dead
anyway" once client-metadata.json goes confidential. Verified against
`@atproto/oauth-provider`'s reference AS (which `bsky.social` runs): it checks
each request's auth method against the _live_ client-metadata document, not
the method the session was originally issued with, and explicitly allows a
`none`-issued session to "upgrade" by presenting a client assertion on
refresh. So any account active within the last <2 weeks needs that assertion
on its next refresh, or it breaks — a real regression this doc originally
missed.

This requires **no manual backfill migration** because `refreshAtprotoToken`
resolves it lazily: `resolveAsIssuer()` re-derives the issuer via AS discovery
and persists it to `oauth_session.as_issuer` the first time a pre-upgrade row
is refreshed, then every subsequent refresh is a plain DB read. Noted here
only so nobody spends time writing a one-off bulk-backfill script for it.

v2.9 triggers this opportunity promptly: a cache without a Mustard refresh
token takes the legacy exchange before the valid-JWT fast path. Only upstream
sessions still valid when that first v2.9 call occurs can upgrade; an already
expired public-client session still requires interactive re-login.

If issuer discovery fails, the migration preserves the `oauth_session` row and
continues creating the Mustard session. Discovery and transport failures do not
prove that the refresh token is invalid; a future PDS operation can retry.
Only definitive invalidation such as OAuth `invalid_grant` deletes the row.

## 3. One-shot cutover scaffolding — completed

The confidential-client rollout succeeded on 2026-08-07: live metadata reported
`private_key_jwt`, a real Bluesky login succeeded, and `auth-bridge` logs had no
client-authentication errors. The now-obsolete
`docs/client-metadata.confidential.json` and
`scripts/go-live-atproto-confidential-client.sh` were removed immediately
afterward. Do not restore or re-run them: production already uses the
confidential `docs/client-metadata.json`.

## 4. Legacy `resolve-identities` action in auth-bridge

Account UUID → identity resolution moved into the standalone public
`resolve-identities` Edge Function (no login required). Extension builds from
before that split still POST `{ action: 'resolve-identities', currentJwt,
userIds }` to `auth-bridge`, so the action stays as a thin, equally public
delegate to the shared lookup in `supabase/functions/_shared/identities.ts`.

**Deploy order:** deploy the `resolve-identities` function before publishing a
client that calls it.

**Removal gate:** once `app_config.min_client_version` is at or above the
first release that calls the standalone function, delete the
`resolve-identities` case and `handleResolveIdentities` from
`supabase/functions/auth-bridge/index.ts`, and the legacy entry in the
`atproto-supabase-auth` skill.

## Explicitly not in scope for this cleanup

- The `did` column kept "for backward-compat" on `oauth_session` — pre-existing
  debt from an earlier refactor, unrelated to this auth overhaul.
- `specs/atproto-auth/sketch.md` and `implementation-plan.md` — keep as
  historical design record after rollout; not cleanup targets themselves.
- `docs/client-metadata-test.json` — the dedicated confidential `client_id` used
  by the live Bluesky OAuth CI job. It is now permanent test infrastructure, not
  throwaway cutover scaffolding.
