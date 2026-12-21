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
 *
 * `allow` lists axe rule ids that are known to fail on this page today. Use it
 * only for an existing violation, with a comment saying what fails, so every
 * other rule stays enforced and new violations still fail the suite.
 */
export async function expectNoSeriousViolations(
  page: Page,
  { allow = [] }: { allow?: string[] } = {}
): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const blocking = violations
    .filter((violation) => violation.impact && BLOCKING_IMPACTS.includes(violation.impact))
    .filter((violation) => !allow.includes(violation.id))
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      help: violation.help,
      targets: violation.nodes.map((node) => String(node.target)),
    }))

  expect(blocking, `Serious or critical accessibility violations on ${page.url()}`).toEqual([])
}
