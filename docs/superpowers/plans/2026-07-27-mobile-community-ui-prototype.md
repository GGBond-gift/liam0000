# Mobile Community UI Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local-only first version of the Haoxiaohui mobile community UI with entry gates, a two-column waterfall feed, post image previews, profile controls, and message rules.

**Architecture:** Keep this as a static, server-rendered prototype in the existing Vinext app. Use `app/page.tsx` for page structure and `app/globals.css` for the full responsive interface; keep the existing OAuth and mail API skeletons unchanged.

**Tech Stack:** Vinext, React Server Components, CSS, Node test runner.

## Global Constraints

- All website-related files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- Do not deploy, publish, push, add production secrets, or connect production external services.
- Use the confirmed UI rules: first page entry choices, two-column waterfall feed, avatar + image + text post cards, first 4 images as a 2x2 grid, post detail supports horizontal image swiping, bottom navigation, personal homepage, settings, and stranger DM limits.

---

### Task 1: Rendered UI Contract

**Files:**
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`

**Interfaces:**
- Consumes: rendered HTML from the existing worker test harness.
- Produces: assertions that lock the local UI prototype shape.

- [ ] Add assertions for `登录准入`, `注册准入`, `访客查看`, `双列瀑布流`, `四宫格`, `首页`, `关注`, `消息`, `我的`, `私信陌生人最多三句话`.
- [ ] Run `npm.cmd test` and verify the test fails before implementation because these new strings are absent.

### Task 2: Page Structure

**Files:**
- Modify: `haoxiaohui-site/app/page.tsx`

**Interfaces:**
- Consumes: no new backend API.
- Produces: static local UI markup for the approved prototype.

- [ ] Replace the old landing-page structure with a mobile app shell: entry gate, waterfall wall, detail preview, profile, messages, and bottom nav.
- [ ] Keep Google and Microsoft login start links unchanged.
- [ ] Do not add new production routes or secrets.

### Task 3: Responsive CSS

**Files:**
- Modify: `haoxiaohui-site/app/globals.css`

**Interfaces:**
- Consumes: classes emitted by `app/page.tsx`.
- Produces: responsive mobile-first UI, two-column waterfall cards, 2x2 image grids, swipe detail carousel, profile settings, and message panels.

- [ ] Replace old landing styles with the new token system and app UI CSS.
- [ ] Use CSS Grid/Flex and stable dimensions to avoid layout jumps.
- [ ] Preserve keyboard-visible controls and mobile safe-area spacing.

### Task 4: Progress and Verification

**Files:**
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: verification output.
- Produces: progress record with changes, test results, and next step.

- [ ] Run focused/full verification.
- [ ] Update progress with local-only implementation status and no-deployment boundary.
