import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

const BLOCKING_IMPACTS = ['serious', 'critical']

/**
 * Scans the page in the real browser with axe-core and fails on serious or
 * critical violations. The jest-axe unit tests run in jsdom, which can't see
 * colour contrast, focus order or anything that depends on the real CSS, so
 * those issues only surface here. Moderate and minor findings are ignored.
 *
 * Call it once the page has hydrated and the state to check is on screen.
 */
export async function expectNoSeriousViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const blocking = violations
    .filter((violation) => violation.impact && BLOCKING_IMPACTS.includes(violation.impact))
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      help: violation.help,
      targets: violation.nodes.map((node) => String(node.target)),
    }))

  expect(blocking, `Serious or critical accessibility violations on ${page.url()}`).toEqual([])
}
