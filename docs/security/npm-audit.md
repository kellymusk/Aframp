# npm audit status

Last reviewed: 2026-12-19, against `package-lock.json` on this branch.

## Summary

| Scope                               | Result                               |
| ----------------------------------- | ------------------------------------ |
| `npm audit --omit=dev` (shipped)    | **0 vulnerabilities**                |
| `npm audit` (incl. dev tooling)     | 18 moderate, 0 high, 0 critical      |
| CI (`npm audit --audit-level=high`) | passes — nothing at high or critical |

## What was fixed

`npm audit fix` (no `--force`, no major-version bumps) updated transitive
packages in `package-lock.json` only, clearing:

- **critical** — `cross-spawn` 7.0.0–7.1.0: command/argument injection when
  spawning batch files on Windows
- **high** — `ws` 7.0.0–7.5.13 / 8.0.0–8.22.2: memory exhaustion via unbounded
  automatic pong responses
- **moderate** — `semver` ReDoS in range parsing

No `package.json` ranges changed.

## Accepted: remaining 18 moderate advisories

All 18 trace back to two packages, `glob` and `minimatch`, inside Jest's
coverage tooling. The other 16 entries (`jest`, `@jest/*`, `babel-jest`,
`babel-plugin-istanbul`, `test-exclude`, …) are only flagged because they
depend on those two.

| Advisory                                                                                                                       | Package / affected range     |
| ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- |
| [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) — AbortSignal cancellation bypass                     | `glob` >=9.0.0 <13.0.7       |
| [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) — `ignore` patterns lack braceExpandMax               | `glob` >=13.0.5 <=14.0.5     |
| [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) — absolute `ignore` bypassed when root/cwd has braces | `glob` <=14.0.5              |
| [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) — DoS via globparts amplification                     | `minimatch` >=7.0.0 <11.0.1  |
| [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) — `escape()` output mismatch                          | `minimatch` >=7.4.0 <=11.0.7 |

Dependency paths:

```
ts-jest / jest → @jest/transform → babel-plugin-istanbul@8 → test-exclude@7 → glob@10 → minimatch@9
                                                                            → minimatch@10
jest → @jest/core → @jest/reporters, jest-config, jest-runtime → glob@13.0.7 → minimatch@10
```

### Why they don't affect this app

- **Not shipped.** These are devDependencies of the test runner. They are not
  imported by `app/`, `components/` or `lib/`, are not in the Next.js bundle,
  and are not installed in the production Docker image. `npm audit --omit=dev`
  reports 0 vulnerabilities.
- **No untrusted input.** Every advisory needs an attacker to control a glob
  pattern, an `ignore` pattern, the search root, or an AbortSignal timeout.
  Here, Jest builds those from our own `jest.config.js` (`testMatch`,
  `collectCoverageFrom`, ignore patterns) and the repository's file paths.
  Nobody outside the repo can supply them.
- **Worst case is a slow or wrong test run** on a developer machine or CI
  runner, not a production compromise or data exposure.

### Why they aren't upgraded now

There is no non-breaking fix. The patched releases are `glob` >= 14.0.6 and
`minimatch` >= 11.0.8, which are major-version jumps from the ranges that
`test-exclude` (`glob ^10`, `minimatch ^9 / ^10`) and Jest 30's
`@jest/reporters` / `jest-config` / `jest-runtime` (`glob ^13`) declare. Even
the newest `test-exclude` (8.0.0) still requires `glob ^13.0.6`, which is in a
vulnerable range. Forcing them with npm `overrides` would run the coverage
toolchain on glob/minimatch majors that Jest has not been tested against, for
no runtime benefit.

### When to revisit

Re-run `npm audit` after each Jest / `babel-plugin-istanbul` / `test-exclude`
release. Once they accept `glob` >= 14.0.6 and `minimatch` >= 11.0.8, a plain
`npm audit fix` (or `npm update`) should clear all 18. Dependabot's weekly npm
updates will surface those releases.
