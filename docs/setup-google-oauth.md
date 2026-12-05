# Google sign-in setup (do this together with the server setup)

The code is done (M3-E1-S03, commit 47200d0). Google sign-in stays off, and its button stays hidden, until
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Do these steps once the staging and prod domains resolve.

## Before you start

- The staging and prod domains point at the VPS (A records), and Caddy serves HTTPS on both.
- `CLIENT_URL` in `deploy/env/<env>.env` is the site root with a trailing slash, e.g. `https://staging.example.id/`.
- You have a Google account that will own the project. Use a shared or team account, not a personal one, if others
  will maintain the game.

## 1. Create the project

1. Open https://console.cloud.google.com/ and create a project, e.g. `numerouno-62`.
2. Select that project in the top bar for every step below.

## 2. Configure the consent screen (Google Auth Platform)

1. Go to **Google Auth Platform → Branding** (older consoles: **APIs & Services → OAuth consent screen**).
2. App name: the game's public name. User support email: a mailbox you read.
3. App logo: optional. Adding one triggers Google's brand verification, which takes days. Skip it at first.
4. Authorized domains: add the registrable domain of staging and prod (e.g. `example.id`).
5. Links: home page `CLIENT_URL`, privacy policy URL (PRD §6 requires a privacy page; it must be live before you
   publish the app), terms URL if you have one.
6. Developer contact email: your address.
7. **Audience**: User type **External**. Leave it in **Testing** while you check staging. In Testing, only the test
   users you add (max 100) can sign in, and their sessions expire after 7 days.
8. **Data access**: add the scopes `openid` and `.../auth/userinfo.email` only. These are non-sensitive, so publishing
   needs no security review.

## 3. Create the OAuth client

1. **Google Auth Platform → Clients → Create client** (older: **Credentials → Create credentials → OAuth client ID**).
2. Application type: **Web application**. Name: `numerouno-staging` (make a second one, `numerouno-prod`, for prod).
3. Authorized JavaScript origins: leave empty. The flow is server-side.
4. Authorized redirect URIs: exactly `CLIENT_URL` + `api/auth/google/callback`, e.g.
   `https://staging.example.id/api/auth/google/callback`. Scheme, host, path and the absence of a trailing slash must
   match character for character, or Google answers `redirect_uri_mismatch`.
5. Create, then copy the **Client ID** and **Client secret**. The secret is shown once in newer consoles; download
   the JSON or store it in your password manager right away.

## 4. Put the values on the server

On the VPS, in `deploy/env/staging.env` (and later `prod.env`), never in git:

```sh
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-...
```

Then recreate the game container (`docker compose ... up -d game`, see `docs/deploy.md`).

## 5. Check it

1. `curl -s https://staging.example.id/api/auth/providers` returns `{"google":true,...}`.
2. In a browser: **Main bareng teman** → the **Masuk dengan Google** button is visible.
3. Sign in with a test user. You land back on the site with the "Berhasil masuk." toast.
4. Play as a guest first, then sign in with Google: `GET /api/me` keeps the same user id (in-place upgrade).
5. Sign in with Google on a second browser as a new guest: that guest merges into the account (history moves).
6. Take a screenshot for `production/qa/evidence/m3-e1-s03/`.

## 6. Go live

1. **Audience → Publish app** (Testing → In production). With only `openid` and `email` no review is needed.
2. Repeat step 3 for prod with the prod redirect URI, and step 4 with `prod.env`.

## Troubleshooting

| Symptom | Cause |
|---|---|
| `redirect_uri_mismatch` | The redirect URI in Google differs from `CLIENT_URL` + `api/auth/google/callback` (http vs https, `www`, trailing slash). |
| `access_denied` / "app not verified" | App still in Testing and the account isn't a test user. |
| Back on the site with "Link masuk tidak valid…" toast | `?login=fail`: state cookie missing or expired (over 10 min), or the token exchange failed. Check the game log. |
| Button never shows | `GOOGLE_CLIENT_ID`/`SECRET` empty in the container env, or the page is not served from the same origin as the API. |

## Rotating the secret

Create a new secret in the client, update `*.env`, recreate the game container, then delete the old secret.
Existing player sessions are not affected (they use `JWT_SECRET`).
