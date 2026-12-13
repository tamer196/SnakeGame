<!-- shared: pull_request_template v1.0.0 (tamer196/tamer196.github.io/shared) -->
## Paca task
PORT-<n> — <task title>

## What & why
<summary>

## How to test
<exact commands, e.g. npm run lint && npm run test:ci && npm run build:pages && npm run e2e,
 or docker compose -f compose.test.yaml run --rm test>

## Screenshots (UI changes)

## Checklist
- [ ] Tests added/updated and passing (CI green)
- [ ] Accessibility checked (keyboard, focus, contrast, axe in E2E)
- [ ] No third-party runtime requests; every HTML page keeps its CSP; no service worker
- [ ] Browser storage: prefixed keys, read through an allow-list, no user input stored
- [ ] Lockfile: no new `resolved` host other than registry.npmjs.org; no install script re-enabled without a reason
- [ ] New assets licensed and credited
- [ ] Docs / README / `.env.example` / OpenAPI updated where relevant
- [ ] No secrets (Trivy secret rules pass), no debug leftovers, no build output committed

Reviewer (Paca): code-reviewer-N
