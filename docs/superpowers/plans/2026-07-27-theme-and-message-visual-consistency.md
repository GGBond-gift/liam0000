# Theme and Message Visual Consistency Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a local light/dark appearance selector in settings and align the messages page with the site's own consistent community style rather than copying the reference image.

**Architecture:** Use CSS custom properties and a root `data-theme` attribute for global theme values. Add a small client component on the settings page that stores `system`, `light`, or `dark` in `localStorage` and applies it immediately. Keep the messages page static and front-end only.

**Tech Stack:** Vinext/Next-style app routes, React client component for local storage, existing Node rendered HTML tests, global CSS.

## Global Constraints

- All website files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- No backend API, production secret, deployment, public link update, or external service connection.
- Reference images guide component density only; do not copy their content, account names, exact visual identity, or business assumptions.
- Theme preference is local browser state only for now; logged-in profile persistence is deferred.

---

### Task 1: Theme Contract and Settings Control

**Files:**
- Create: `haoxiaohui-site/app/theme-picker.tsx`
- Modify: `haoxiaohui-site/app/layout.tsx`
- Modify: `haoxiaohui-site/app/me/settings/page.tsx`
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`
- Modify: `haoxiaohui-site/app/globals.css`

**Interfaces:**
- Produces: `ThemePicker` React component with localStorage key `hxh-theme`.
- Produces: root `data-theme` values: `light`, `dark`, or omitted while following system.

- [ ] Write rendered HTML assertions for settings page appearance controls and root theme bootstrap marker.
- [ ] Run `npm.cmd test` and verify the new assertions fail.
- [ ] Add a root inline script that reads `localStorage.hxh-theme`, applies `document.documentElement.dataset.theme`, and respects system preference when unset or `system`.
- [ ] Add `ThemePicker` as a client component with three buttons: `跟随系统`, `明亮模式`, `暗色模式`.
- [ ] Add global theme tokens for light and dark mode.
- [ ] Run `npm.cmd test` and verify all tests pass.

### Task 2: Message Page Visual Cleanup

**Files:**
- Modify: `haoxiaohui-site/app/messages/page.tsx`
- Modify: `haoxiaohui-site/app/globals.css`
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: global theme tokens from Task 1.
- Produces: messages page classes using theme variables instead of hard-coded copied-reference styling.

- [ ] Replace copied-reference demo names and heat labels with original campus/community message categories.
- [ ] Update rendered HTML assertions to require original濠校匯 message content and reject copied-reference terms.
- [ ] Run `npm.cmd test` and verify the new assertions fail before implementation.
- [ ] Update `/messages` markup and CSS to use consistent site colors, spacing, badges, and bottom navigation.
- [ ] Run `npm.cmd test`, `npm.cmd run lint`, local HTTP checks, and a browser visual check.
- [ ] Update `CURRENT_PROGRESS.md`.
