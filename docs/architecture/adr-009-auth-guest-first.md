# ADR-009: Auth — guest-first upgrade, JWT session and WS resume-token split

## Status

Accepted (2026-12-05). Decided in architecture §6; this records it before M3-E1-S01.

## Context

PRD §2 asks for instant guest play with zero PII, upgrade in place (history and stats migrate), sign-in by email
magic link and Google OAuth, and no stored passwords. The server already issues an opaque per-seat resume token for
WebSocket reconnect (M2, `rooms.ts`). Accounts must not weaken that seat-binding nor turn it into a login credential.

## Decision

- **Guest first.** The client generates a random device key (128-bit, kept in `localStorage`). `POST /api/guest`
  with that key finds or creates a `users` row (`is_guest = true`, `guest_device_key` unique, generated
  display name). The server stores SHA-256 of the device key, so a database leak cannot be replayed. No PII is collected.
- **One user id for life.** Upgrading (magic link or Google) inserts an `auth_identities` row pointing at the
  *current* user id and sets `is_guest = false`. History, stats and friends hang off `users.id`, so nothing moves.
  If the identity already belongs to another user, the guest's rows merge into that account (M3-E1-S04) and the
  guest row is retired.
- **Session = signed JWT in an httpOnly cookie.** HS256, secret from `JWT_SECRET` (env, never in the image).
  Claims: `sub` (user id), `guest` (bool), `iat`, `exp` (30 days; refreshed on use after half-life). Cookie:
  `HttpOnly; Secure; SameSite=Lax; Path=/`. JavaScript never reads it. The WebSocket upgrade request carries the
  cookie (same origin behind Caddy); the server verifies it once at connect and binds the connection to `sub`.
  A missing or bad cookie still allows offline-style anonymous play only where M2 allowed it (private rooms);
  persistence and ranked queueing need a valid session.
- **Resume token stays separate.** The M2 resume token (random 128-bit, rotated on every resume, dead after grace
  or kick) only rebinds a socket to a seat in a live room. It never authenticates a user and is never a JWT. A
  resume is accepted only when the reconnecting socket's session `sub` equals the seat's user id (anonymous
  seats: token only, as in M2).
- **Magic link.** Single-use random token, stored hashed (SHA-256), 15-minute expiry, consumed in one transaction.
  The email transport sits behind an interface; dev/local logs the link. The real provider is chosen with the user.
- **Google.** OAuth authorization-code flow with `state` (and PKCE), `UNIQUE(provider, provider_subject)`.
- **Logout** clears the cookie. Revocation before `exp` is not supported in v1 (`ponytail:` add a
  `users.session_epoch` claim check when account deletion or "log out everywhere" ships).

## Alternatives considered

- **Server-side session table.** Rejected for v1: one more table and a lookup per request for no revocation need yet.
- **JWT in `localStorage` / bearer header.** Rejected: readable by any injected script.
- **Reuse the resume token as identity.** Rejected: it is seat-scoped and short-lived by design; mixing the two
  makes a leaked reconnect token a login.
- **Account-first (login wall).** Rejected by PRD: guests must play instantly.

## Consequences

- A lost device key loses an un-upgraded guest's history. Accepted; the UI nudges upgrade after the first finished match.
- `JWT_SECRET` rotation logs everyone out (guests keep their device key and get a new session for the same user).
- CSRF: state-changing HTTP endpoints are `POST` with JSON bodies and `SameSite=Lax`; the WS checks `Origin`.

## ADR Dependencies

- ADR-010 (JSON wire v1): the WS `resume` message is unchanged.
- ADR-011 (deployment): Caddy keeps API, WS and client on one origin, which the cookie relies on.

## Engine Compatibility

Web (Node `^22.12 || ^24 || >=26`). `node:crypto` covers HMAC-SHA256, random bytes and hashing; no JWT library is
required.

## GDD Requirements Addressed

PRD §2 Login, §6 Privacy. Stories M3-E1-S01..S04.
