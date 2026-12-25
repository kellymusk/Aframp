/**
 * Issue #1429 — replay sample rates were set but Session Replay was never
 * enabled (no `replayIntegration` was registered). Verifies config and
 * behaviour now agree: the integration is actually registered, with full
 * masking, and only records a session that hit an error (no random
 * session-sample recording in this payments app).
 */
jest.mock(
  '@sentry/nextjs',
  () => ({
    init: jest.fn(),
    replayIntegration: jest.fn((options) => ({ __isReplayIntegration: true, options })),
    captureRouterTransitionStart: jest.fn(),
  }),
  { virtual: true }
)

async function loadInstrumentationClient() {
  const Sentry = await import('@sentry/nextjs')
  await import('../instrumentation-client')
  return Sentry
}

beforeEach(() => {
  jest.resetModules()
  jest.clearAllMocks()
})

describe('instrumentation-client Sentry config (#1429)', () => {
  it('registers replayIntegration with full masking', async () => {
    const Sentry = await loadInstrumentationClient()
    expect(Sentry.replayIntegration).toHaveBeenCalledWith({
      maskAllText: true,
      maskAllInputs: true,
      blockAllMedia: true,
    })
  })

  it('never randomly samples sessions, but always records a session that errored', async () => {
    const Sentry = await loadInstrumentationClient()
    const initOptions = (Sentry.init as jest.Mock).mock.calls[0][0]
    expect(initOptions.replaysSessionSampleRate).toBe(0)
    expect(initOptions.replaysOnErrorSampleRate).toBe(1.0)
  })

  it('passes the registered replay integration instance to init', async () => {
    const Sentry = await loadInstrumentationClient()
    const initOptions = (Sentry.init as jest.Mock).mock.calls[0][0]
    const replayResult = (Sentry.replayIntegration as jest.Mock).mock.results[0].value
    expect(initOptions.integrations).toContain(replayResult)
  })
})
