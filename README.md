# SavAccount

One account to sign in to many services, deciding what each one gets: an OpenID Connect provider with its own accounts
(email and password, always verified), two-step verification, and a panel for the services.

**https://www.savaccount.eu**

| Path | What |
| --- | --- |
| `index.html`, `assets/` | The site: plain JavaScript modules, no build step, Italian and English |
| `assets/vendor/` | [SavComponents](https://savcomponents.com) 1.0.0 (Tilt style) and its icons, copied here so the pages only run scripts of this domain |
| `gateway.php` | Forwards `/api/*`, `/oauth/*` and `/.well-known/*` to the API on saveriomorelli.com; keeps the session in a HttpOnly cookie |
| `gateway-config.php` | Git-ignored; template in `gateway-config-sample.php` |
| `.htaccess` | Routes, https, Content-Security-Policy |

The API is in another repository: saveriomorelli.com, `projects/savaccount`.

## Use it in a service

Discovery: `https://www.savaccount.eu/.well-known/openid-configuration`. Authorization code flow with PKCE (S256).
See https://www.savaccount.eu/developers.

## Secrets

Never commit `gateway-config.php`. Check what a commit would add before committing.
