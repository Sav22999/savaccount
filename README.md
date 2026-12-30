# SavAccount

One account to sign in to many services, deciding what each one gets: an OpenID Connect provider with its own accounts
(email and password, always verified), two-step verification (passkeys, authenticator app or email code, plus recovery codes), and a panel for the services.

**https://www.savaccount.eu**

| Path | What |
| --- | --- |
| `index.html`, `assets/` | The site: plain JavaScript modules, no build step, Italian and English |
| `assets/phone.js` | Phones and tablets: which screen this is (`phone`, `touch`; the same queries are in `assets/app.css`), the bar at the top, the steps of a flow in the history (back undoes one), the keyboard. With a mouse the pages do not change |
| `assets/vendor/` | [SavComponents](https://savcomponents.com) 1.1.0 (Tilt style) and its icons, copied here so the pages only run scripts of this domain |
| `api.php` | The only entrance to the server: `/api/*`, `/oauth/*`, `/.well-known/*`, `/cron/cleanup`. Session in a HttpOnly cookie, cross-site requests refused |
| `server/` | Code and settings, never served: accounts, two-step verification, services, OpenID Connect. `server/tests/` has the end-to-end test |
| `server/credentials.php` | Git-ignored; template in `server/credentials-sample.php` |
| `button/v1/` | The "Continue with SavAccount" button for other sites: web component and SVG pictures. Keep v1 compatible: other sites load it |
| `button/<version>/` | A frozen copy of the button (same files) that never changes, with its `integrity.json` (sha384): sites that want Subresource Integrity pin this one. `tools/freeze-button.sh` makes it from `button/v1/` |
| `assets/examples/` | The code shown on /docs, tested as it is |
| `.htaccess` | Routes, https, Content-Security-Policy |

The database is shared with saveriomorelli.com (tables `sva_`).

## Going live

1. Copy `server/credentials-sample.php` to `server/credentials.php` and fill it in. Back up `$secret_key`: without it no password works.
2. Set `$enabled = true` and upload. The tables are created by the first request.
3. Register with a master address, turn on two-step verification, create the services in the panel.
4. Once a day: `GET /cron/cleanup` with the header `X-Cron-Key` (saveriomorelli.com's clean-up does it).

## Security choices

- Passwords: Argon2id over an HMAC with a key outside the database; leaked passwords refused.
- Sessions, links, codes, OAuth tokens and client secrets are stored only as hashes. Authenticator secrets and the RSA signing key are encrypted (AES-256-GCM).
- Email codes: 6 digits, 15 minutes, 5 attempts, counted before they are compared. Links do nothing until confirmed.
- The answers do not tell whether an address has an account. Sensitive actions ask for the password (and second step) again.
- OpenID Connect: code flow only, PKCE S256 for everyone, exact redirect addresses, rotating refresh tokens with reuse detection, pairwise identifiers.
  Consent the first time (and whenever the scopes grow); after that https services and confidential ones go straight back,
  while public native apps (app scheme or loopback) always show it, since another app on the device could use the same
  address (RFC 8252, 8.6). The consent page says where the person goes back: the site, the app or a program on the device.
  With two or more verified addresses and a request that asks for `email`, the consent shows at every sign-in, so the person
  picks which address the service gets (the last choice preselected, and the page says whether the service was already
  allowed and with which address); with `prompt=none` there is no page, so the last choice is used.
- Sign-in with a QR code: the new device keeps the secret of the request, the QR code (or its 8-character short code)
  only lets a device already signed in approve it, after seeing which device asks. 3 minutes, single use; the second step
  is still asked on the new device, and the session starts without the "password just confirmed" window (amr `swk`).
  A link to `/qr` can come from anyone, so an account without a second step approves only with its password; the approving
  device, not the asking one, decides whether the new session lasts 30 days.
- Administrators must have two-step verification on.

Rotating the signing key: set `retired_at = UTC_TIMESTAMP()` on its row in `sva_signing_keys`; a new one is made at the next sign-in.

## Use it in a service

https://www.savaccount.eu/docs

## Secrets

Never commit `server/credentials.php`. Check what a commit would add before committing.
