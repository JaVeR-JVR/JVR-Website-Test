# JaVeR / JVR — Website Test

Public test copy of the main JaVeR / JVR project index.

- Source repository: https://github.com/JaVeR-JVR/JaVeR-JVR.github.io
- Test page: https://javer-jvr.github.io/JVR-Website-Test/
- Static HTML, CSS and JavaScript. No frontend framework or build step.

## Account system (temporary Telegram-backed development mode)

- Registration, sign-in, session restoration and logout happen inside the website modal. The visitor is not redirected to Auth0 or another identity-provider page.
- The website sends username and password over HTTPS to the JVR Telegram bot service API.
- The bot service verifies passwords using salted PBKDF2-HMAC-SHA256 hashes and stores account metadata and password hashes in its private SQLite database.
- The private Telegram channel receives account-event records (for example, account registration). Passwords, password hashes, session tokens and recovery secrets must never be sent to Telegram messages.
- The browser stores only an opaque JVR session token: sessionStorage for a 12-hour session, or localStorage for a 30-day remembered session.
- The Telegram channel is an event ledger / audit destination, not a queryable transactional database. The bot service's persistent SQLite database is the temporary operational source of truth.

## Configuration required before the account forms can authenticate

1. Deploy the Telegram bot service with HTTPS and a persistent volume for its SQLite database.
2. Set `CORS_ALLOWED_ORIGINS` on the bot service to the exact website origin. GitHub Pages uses `https://javer-jvr.github.io` (the path `/JVR-Website-Test/` is not part of the origin).
3. Set `apiBaseUrl` in `account-config.js` to the deployed HTTPS bot-service URL.
4. Configure `BOT_TOKEN`, `MINI_APP_URL`, `BOOTSTRAP_ADMIN_USERNAME` and the private channel's numeric `REGISTRY_CHANNEL_ID` as server-side environment secrets/settings.
5. Add the bot as an administrator in the private channel with permission to post messages.

Do not put the bot token into this public website repository. Do not use the test bot token that was exposed in chat; rotate it before deployment.

## Security / current scope

- Account passwords are never saved in browser storage or published to the Telegram channel.
- Account roles, blocking and archival are managed by the Telegram Registry Mini App.
- Website registration always creates a normal `user` account; it cannot assign administrator privileges.
- Email recovery and 2FA are not enabled in this temporary phase.
- A persistent SQLite volume and a single bot-service instance are required. The channel log is not a substitute for backups.


## Test-origin limitation

GitHub Pages serves this project at a path under `https://javer-jvr.github.io`, which is the same browser origin as the main JVR site. Paths do not isolate localStorage or CORS permissions. Treat this as a test environment only; before real users or real credentials are onboarded, move the test site to its own hostname and change the API CORS allowlist to that exact origin.


## Commit notes

Detailed descriptions and public commit SHA mappings for this repository are maintained in the private engineering repository, in its `commits/` directory. Public commit subjects remain concise and technical; the private ledger records the corresponding full change descriptions.
