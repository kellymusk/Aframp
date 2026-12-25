import * as Sentry from '@sentry/nextjs'

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 0,
  // #1429: replaysSessionSampleRate/replaysOnErrorSampleRate alone did
  // nothing — no replayIntegration was registered, so Session Replay was
  // never actually recording. Rather than enable 10% random-session
  // recording in a payments app (wallet addresses, amounts, bank details
  // visible on screen), this only ever records a session that hit an
  // error — replaysSessionSampleRate stays 0 — and masks all text/inputs
  // and blocks all media even then.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 1.0,
  integrations: [
    Sentry.replayIntegration({
      maskAllText: true,
      maskAllInputs: true,
      blockAllMedia: true,
    }),
  ],
  environment: process.env.NODE_ENV,
  enabled: process.env.NODE_ENV === 'production',
  release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? 'dev',
  ignoreErrors: [
    'ResizeObserver loop limit exceeded',
    'Non-Error promise rejection captured',
    /^Loading chunk \d+ failed/,
    'NetworkError when attempting to fetch resource',
    'User rejected the request',
    'User denied transaction signature',
  ],
  beforeSend(event) {
    if (event.breadcrumbs) {
      event.breadcrumbs = event.breadcrumbs.map((breadcrumb) => ({
        ...breadcrumb,
        message: breadcrumb.message?.replace(/G[A-Z2-7]{55}/g, '[STELLAR_ADDR]'),
      }))
    }
    return event
  },
})

// Sentry 11 instruments App Router navigations through this hook.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart
