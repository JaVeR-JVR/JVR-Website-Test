# JaVeR / JVR — Website Test

Public test copy of the main JaVeR / JVR project index.

- Source repository: https://github.com/JaVeR-JVR/JaVeR-JVR.github.io
- Test site URL: https://javer-jvr.github.io/JVR-Website-Test/
- HTML, CSS, and image assets are maintained independently from the main site.
- The stylesheet and image paths are relative so the project works from the GitHub Pages subdirectory.

## Account interface preview

The test copy now includes an account dialog with:
- Sign-in by username and password.
- Account registration with username, password, and confirmation.
- An optional “Remember me” browser-session choice.
- An explanation of optional Telegram / Discord second-factor approval.

**This is currently an interface preview only.** It does not submit, transmit, or store credentials. The account API, D1 migration, cookie/CORS deployment design, and bot-based 2FA are not active yet. Do not enter a real password in this preview.

The current site is hosted on GitHub Pages under github.io, while the existing development API uses workers.dev. A secure browser session integration needs a reviewed same-site domain or other explicit authentication transport design before connecting these origins.

## Publishing

Open **Settings → Pages**, choose **Deploy from a branch**, select branch `main` and folder `/ (root)`, then save. GitHub will publish this static site at the URL above.

Changes in this repository are independent from the main site. Test new features here before moving approved changes to the main repository.