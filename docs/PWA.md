# Progressive Web App (PWA) Testing

## Prerequisites

Browser installation requires a valid web app manifest served from a secure
context. A service worker is useful for offline behavior but is not required by
current Chrome versions just to offer installation. `localhost` is considered
secure for local development; on a phone, use an HTTPS preview deployment or
forward the development server to the device (see Android below).

Aframp is installable as a PWA:

- `app/manifest.ts` - web app manifest (served at `/manifest.webmanifest`).
- `public/sw.js` - service worker, registered by `app/layout.tsx`. It only
  loads the push-notification handler and does **not** cache anything, so
  financial data is never stale.
- `hooks/use-install-prompt.ts` - captures `beforeinstallprompt`, counts visits
  in `localStorage`, detects iOS (which has no install prompt API, so it gets
  instructions instead), and exposes `eligible`, `platform`, `install()` and
  `dismiss()`.
- `components/pwa/install-prompt-banner.tsx` - the banner, mounted in
  `app/layout.tsx`.

## Behaviour

The banner appears from the **2nd visit** (`MIN_VISITS_BEFORE_PROMPT` in the
hook), only when the app is not already running standalone and the user has
not dismissed it.

Notes:

- `beforeinstallprompt` is Chromium-only; iOS Safari users get add-to-home-screen instructions instead.
- The icon is a single SVG; add 192/512 PNGs to the manifest for broader support.

## Start the app locally

1. Install dependencies if needed:

   ```bash
   npm install
   ```

2. Start the development server:

   ```bash
   npm run dev
   ```

3. Open `http://localhost:3000` in the browser you are testing.
4. In Chromium DevTools, open **Application** and check **Manifest**. Resolve
   any manifest errors. If the app includes a service worker, check **Service
   Workers** and confirm it is activated.

Chromium may wait for a repeat visit and user engagement before offering
installation. For this app's install banner, visit once, then return or reload
the page to trigger the prompt. Browser eligibility and prompt timing can vary;
the browser may suppress its own UI even when the site is installable.

## Chrome desktop

1. Use a current version of Chrome and open the app at `http://localhost:3000`
   or its HTTPS preview URL.
2. Visit the app, interact with it, and then reload or revisit it. If the app's
   install banner is configured to appear on the second visit, it should now
   be eligible to appear.
3. Verify the banner's install action opens Chrome's install confirmation.
   Complete the installation if you also need to test the installed window.
4. If there is no banner, open Chrome's menu and check whether **Install
   Aframp** (or **Install app**) is available. This checks browser
   installability, but does not by itself verify the app's banner.

## Android Chrome

For a local server running on your development computer, connect the Android
device over USB, enable USB debugging, and forward the port:

```bash
adb reverse tcp:3000 tcp:3000
```

Then:

1. Open Chrome on the device and visit `http://localhost:3000`. Alternatively,
   use the app's HTTPS preview URL.
2. Visit and interact with the app, then return or reload it to meet the repeat
   visit requirement.
3. Verify the app's install banner appears and that tapping its action opens
   Chrome's install flow.
4. If needed, use Chrome's menu and select **Install app** or **Add to Home
   screen** to check whether Chrome considers the site installable.

To test again after dismissing the prompt or installing the app, remove the
installed app and clear the site's data in Chrome (**Settings → Site settings →
All sites → Aframp → Clear & reset**). Then repeat the visits.

## iOS Safari

Safari does not provide the Chromium `beforeinstallprompt` event or an
equivalent automatic install banner. Test the iOS install instructions instead:

1. Open the app using its HTTPS URL in Safari on the iPhone or iPad.
2. Tap **Share**.
3. Tap **Add to Home Screen**. If shown, enable **Open as Web App**, then tap
   **Add**.
4. Launch Aframp from the Home Screen and check that it opens as expected.

To repeat the test, remove the Home Screen app and add it again. Do not expect
the Chromium install banner to appear in iOS Safari.

## Troubleshooting

- In Chromium DevTools **Application → Manifest**, check that the manifest
  loads and has no errors. If the app includes a service worker, check that it
  is registered and activated under **Service Workers**.
- Use HTTPS on real devices. A computer's `localhost` is not the phone's
  `localhost`; use `adb reverse` or an HTTPS deployment.
- An app that is already installed, or a prompt that was recently dismissed,
  may not show the banner again. Clear site data and remove the installed app
  before retrying.
- Chromium's menu install option confirms browser installability, not that the
  app's own banner displayed. iOS Safari uses the manual Share menu flow above.
