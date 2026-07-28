# Core UI Consistency Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Polish `/wall`, `/messages`, and `/me` into one restrained campus-community visual system without changing their information architecture or business rules.

**Architecture:** Keep the existing React page markup and route separation. Introduce a small set of shared layout tokens in `app/globals.css`, then apply them to the wall, messages, profile, and existing bottom navigation so each page keeps its own content pattern while sharing spacing, surfaces, controls, and responsive behavior.

**Tech Stack:** React 19, Next-compatible Vinext routing, TypeScript, CSS, Node test runner.

## Global Constraints

- Keep `/wall`, `/messages`, and `/me` as separate routes.
- Keep the wall as a two-column waterfall feed.
- Keep the profile background full-cover and scoped to `/me`.
- Keep the shared bottom navigation at the user-approved `54px` height.
- Do not change admission, login, registration, messaging, or backend behavior.
- Do not add packages, production configuration, deployment, public APIs, or external service connections.
- Do not create a commit because the target files already contain uncommitted project work that must remain intact.

---

### Task 1: Lock The Shared Visual Contract

**Files:**
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`
- Test: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: existing `app/globals.css`
- Produces: a regression contract for shared page gutters, compact wall heading, clean profile background, and the unchanged compact bottom navigation

- [ ] **Step 1: Write the failing test**

Add a test that reads `app/globals.css`, extracts `.wallScreen`, `.messageInboxShell`, `.fullBleedProfile`, and `.wallIntro h1`, and asserts:

```js
assert.match(css, /--app-page-gutter:\s*clamp\(16px,\s*4vw,\s*28px\)/);
assert.match(wallScreenCss, /padding-inline:\s*var\(--app-page-gutter\)/);
assert.match(messageShellCss, /padding-inline:\s*var\(--app-page-gutter\)/);
assert.match(profileCss, /padding-inline:\s*var\(--app-page-gutter\)/);
assert.match(wallHeadingCss, /font-size:\s*clamp\(28px,\s*5vw,\s*42px\)/);
assert.doesNotMatch(css, /\.fullBleedProfile::before\s*\{/);
```

- [ ] **Step 2: Run the focused test and verify RED**

Run:

```powershell
node --test --test-name-pattern "uses one visual system across core community pages" tests/rendered-html.test.mjs
```

Expected: FAIL because the shared gutter token and compact wall heading do not exist and the profile still renders decorative radial overlays.

### Task 2: Apply The Shared Visual System

**Files:**
- Modify: `haoxiaohui-site/app/globals.css`
- Test: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: `--app-bg`, `--app-surface`, `--app-ink`, `--app-muted`, `--app-line`, `--app-primary`, `--app-accent`
- Produces: `--app-page-gutter`, `--app-panel-radius`, `--app-control-size`, `--app-content-width`

- [ ] **Step 1: Add the shared layout tokens**

Add to both light and dark theme token groups where appropriate:

```css
--app-page-gutter: clamp(16px, 4vw, 28px);
--app-panel-radius: 8px;
--app-control-size: 44px;
--app-content-width: 960px;
```

- [ ] **Step 2: Tighten the wall**

Make `.wallScreen` use `var(--app-content-width)` and `var(--app-page-gutter)`. Reduce `.wallIntro` vertical space, set its heading to `clamp(28px, 5vw, 42px)`, keep the two-column waterfall, and give post cards a restrained border and shadow based on the shared application tokens.

- [ ] **Step 3: Clarify the messages page**

Apply the shared gutter to `.messageInboxShell`, keep the content width suited to a message list, normalize header control dimensions to `var(--app-control-size)`, and reduce oversized conversation typography while preserving the existing story rail and list structure.

- [ ] **Step 4: Clean the profile page**

Apply the shared gutter to `.fullBleedProfile`, remove `.fullBleedProfile::before` and its decorative radial gradients, keep the full-cover photograph, and align profile controls and overlay panels with the shared radius, border, and shadow language.

- [ ] **Step 5: Preserve the compact navigation**

Keep these existing values unchanged:

```css
.bottomNav {
  width: min(846px, calc(100vw - 86px));
  min-height: 54px;
}

.bottomNav .createButton {
  width: min(158px, 82%);
  min-height: 52px;
}
```

- [ ] **Step 6: Run the focused test and verify GREEN**

Run:

```powershell
node --test --test-name-pattern "uses one visual system across core community pages" tests/rendered-html.test.mjs
```

Expected: PASS.

### Task 3: Verify Responsive Output And Record Progress

**Files:**
- Modify: `CURRENT_PROGRESS.md`
- Verify: `haoxiaohui-site/app/globals.css`
- Verify: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: completed CSS and regression test
- Produces: verified local UI polish and a dated project progress entry

- [ ] **Step 1: Run full automated verification**

Run:

```powershell
npm.cmd test
npm.cmd run lint
git diff --check
```

Expected: all tests pass, lint reports zero errors, and diff check reports no whitespace errors.

- [ ] **Step 2: Inspect the three routes locally**

Check `/wall`, `/messages`, and `/me` at mobile and desktop widths. Confirm that content does not overlap, the profile image covers the viewport, the wall stays in two columns, the messages list remains readable, and the bottom navigation stays `54px` high.

- [ ] **Step 3: Update project progress**

Prepend a dated entry to `CURRENT_PROGRESS.md` recording the shared UI tokens, page-specific polish, exact verification results, and that no deployment or production configuration was performed.

## Self-Review

- Spec coverage: all confirmed targets are covered; route structure, business rules, and backend behavior remain unchanged.
- Placeholder scan: no deferred implementation steps or unspecified error handling remain.
- Type consistency: this pass changes CSS and a CSS regression test only; no TypeScript interfaces are introduced.
