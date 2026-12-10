# JaVeR / JVR — Website Test

Public test copy of the main JaVeR / JVR project index.

- Source repository: https://github.com/JaVeR-JVR/JaVeR-JVR.github.io
- GitHub Pages fallback: https://javer-jvr.github.io/JVR-Website-Test/
- Dedicated isolated test host (Cloudflare Pages): https://jvr-website-test-auth.pages.dev/
- Static HTML, CSS and JavaScript. No build step, framework, or server-side frontend.

## Account system

The test branch contains a real account UI integration:

- Registration and sign-in use Auth0 Universal Login with username + password.
- JVR API exchanges the provider access token for a separate JVR session.
- Remember Me stores only the JVR session token in browser localStorage for up to 30 days.
- Without Remember Me, the token is kept in sessionStorage for up to 12 hours.
- Logout revokes the JVR session on the backend, clears browser session storage, and ends the Auth0 login session.
- The website never stores or sends the password to the JVR Worker.

The Auth0 domain and SPA client ID are public configuration values in auth-config.js. Never put a client secret or bot/API secret into browser files.

## Setup required from the owner

1. Create an Auth0 Free tenant and a Database Connection using Flexible Identifiers.
2. Configure username as the required identifier (not email) and set the username length to 3–24.
3. Create an API with audience https://api.jvr-platform and RS256 signing.
4. Create a public Single Page Application and set the callback, logout and web origin URLs to https://jvr-website-test-auth.pages.dev/.
5. Add a Post Login Action that adds the signed username claim described in the backend docs.
6. Put the tenant domain and SPA Client ID into auth-config.js.
7. Configure the OIDC variables and allowed test origin on the existing development Worker.
8. Apply migration 0002 to the existing development D1 only after creating and verifying a D1 export.

The Auth0 client ID and domain are safe to publish. Do not share a password or client secret with anyone.

## Hosting and isolation

The dedicated Cloudflare Pages project is intended to publish from the test branch only. It uses a pages.dev hostname separate from the main GitHub Pages origin, so the test site's browser storage cannot be read by scripts running on the main javer-jvr.github.io origin.

The GitHub Pages copy remains a UI fallback and is not authorized by the backend CORS allowlist.

## 2FA

Telegram/Discord 2FA is intentionally not exposed in the current frontend. It will be added as a separate phase after bot identity linking and approval callbacks are implemented and tested.

## Publishing

The test branch is isolated from main. Merge only after the dedicated Pages deployment and account flow have been verified.
