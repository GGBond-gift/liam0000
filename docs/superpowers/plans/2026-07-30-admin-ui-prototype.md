# P3-B Admin UI Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the local-only administrator UI prototype for `/admin` and `/admin/content`.

**Architecture:** Keep the admin prototype as separate pages that do not use the normal community bottom navigation. Use local static safe data in a small module, render tool-style admin screens, and verify by server-rendered HTML tests before writing UI code. Do not add new backend routes or connect the UI to production services.

**Tech Stack:** Vinext/Next app routes, React server components, shared `globals.css`, Node `node:test`, existing Worker render helper in `tests/rendered-html.test.mjs`, npm scripts.

## Global Constraints

- All website-related files stay under `C:\Users\27793\Documents\Codex\cityu 2.0`.
- P3-B is local-only.
- Do not deploy.
- Do not push.
- Do not connect production D1.
- Do not configure production secrets.
- Do not call real OAuth providers.
- Do not expose a public admin backend.
- Do not add new backend API routes.
- Do not perform real admin writes.
- Do not add admin entry to the normal bottom navigation.
- Admin rendered HTML must not include provider identity, session hash, token, or secret fields.

---

## File Structure

- Modify `haoxiaohui-site/tests/rendered-html.test.mjs`: add RED tests for `/admin`, `/admin/content`, no bottom nav on admin pages, no sensitive admin HTML, and no visible admin entry on normal pages.
- Create `haoxiaohui-site/app/admin/admin-data.ts`: static safe prototype data for metrics, posts, audits, and status labels.
- Create `haoxiaohui-site/app/admin/page.tsx`: admin overview page.
- Create `haoxiaohui-site/app/admin/content/page.tsx`: admin content moderation prototype page.
- Modify `haoxiaohui-site/app/globals.css`: admin layout and responsive styles using existing app tokens.
- Modify `CURRENT_PROGRESS.md`: record each checkpoint and verification.
- Create `.superpowers/sdd/p3-b-admin-ui-prototype-review.md`: final local review package.

---

### Task 1: Admin Render Tests

**Files:**
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: existing `htmlFor(path)` helper in `rendered-html.test.mjs`.
- Produces: failing tests that define the `/admin` and `/admin/content` HTML contract.

- [ ] **Step 1: Add failing tests**

Append these tests before `keeps OAuth callback and session routes local and secret-free` in `haoxiaohui-site/tests/rendered-html.test.mjs`:

```js
test("renders admin overview as a separate local prototype page", async () => {
  const html = await htmlFor("/admin");

  assert.match(html, /adminShell/);
  assert.match(html, /管理后台/);
  assert.match(html, /本地原型/);
  assert.match(html, /内容审核/);
  assert.match(html, /最近审计/);
  assert.match(html, /返回留言墙/);
  assert.match(html, /href="\/admin\/content"/);
  assert.match(html, /href="\/wall"/);
  assert.doesNotMatch(html, /bottomNav/);
});

test("renders admin content queue as a separate local prototype page", async () => {
  const html = await htmlFor("/admin/content");

  assert.match(html, /adminShell/);
  assert.match(html, /内容审核/);
  assert.match(html, /待审核/);
  assert.match(html, /隐藏帖子/);
  assert.match(html, /reason/);
  assert.match(html, /nonce/);
  assert.match(html, /返回管理后台/);
  assert.match(html, /href="\/admin"/);
  assert.match(html, /href="\/wall"/);
  assert.doesNotMatch(html, /bottomNav/);
});

test("keeps admin prototype pages free of sensitive identity and session fields", async () => {
  const combinedHtml = [await htmlFor("/admin"), await htmlFor("/admin/content")].join("\n");

  assert.doesNotMatch(combinedHtml, /providerIdentityHash|provider_identity_hash/i);
  assert.doesNotMatch(combinedHtml, /providerSubject|provider_subject/i);
  assert.doesNotMatch(combinedHtml, /sessionIdHash|session_id_hash/i);
  assert.doesNotMatch(combinedHtml, /\baccess[_A-Z]?token\b/i);
  assert.doesNotMatch(combinedHtml, /\brefresh[_A-Z]?token\b/i);
  assert.doesNotMatch(combinedHtml, /\bsecret\b/i);
  assert.doesNotMatch(combinedHtml, /GOOGLE_CLIENT_SECRET|MICROSOFT_CLIENT_SECRET/);
});

test("does not expose admin entry in normal community pages", async () => {
  const combinedHtml = [
    await htmlFor("/"),
    await htmlFor("/wall"),
    await htmlFor("/messages"),
    await htmlFor("/me"),
    await htmlFor("/me/settings"),
  ].join("\n");

  assert.doesNotMatch(combinedHtml, /href="\/admin"/);
  assert.doesNotMatch(combinedHtml, /href="\/admin\/content"/);
  assert.doesNotMatch(combinedHtml, /管理后台/);
});
```

- [ ] **Step 2: Run RED**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/rendered-html.test.mjs
```

Expected: FAIL because `/admin` and `/admin/content` do not exist or do not contain the expected admin prototype HTML.

- [ ] **Step 3: Record RED**

Append `CURRENT_PROGRESS.md` with the RED command, expected failure summary, and the local-only boundary.

- [ ] **Step 4: Commit tests**

Run from repository root:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/tests/rendered-html.test.mjs
git commit -m "test: define admin ui prototype rendering"
```

---

### Task 2: Static Admin Prototype Data And Pages

**Files:**
- Create: `haoxiaohui-site/app/admin/admin-data.ts`
- Create: `haoxiaohui-site/app/admin/page.tsx`
- Create: `haoxiaohui-site/app/admin/content/page.tsx`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces `adminMetrics`, `adminPrototypePosts`, `adminPrototypeAudits`, and `adminStatusFilters`.
- Produces `/admin` and `/admin/content` route pages.

- [ ] **Step 1: Create safe static data**

Create `haoxiaohui-site/app/admin/admin-data.ts`:

```ts
export const adminMetrics = [
  { label: "待审核帖子", value: "12", detail: "本地原型队列" },
  { label: "最近审计", value: "5", detail: "只展示安全摘要" },
  { label: "失败动作", value: "0", detail: "未连接生产后台" },
  { label: "系统检查", value: "本地", detail: "生产后台未开放" },
] as const;

export const adminStatusFilters = ["全部", "待审核", "已发布", "已隐藏"] as const;

export const adminPrototypePosts = [
  {
    id: "post-local-1",
    title: "课程互助资料发布",
    summary: "用户提交了课程资料整理帖，包含 3 张图片元数据，等待管理员确认是否符合社区规则。",
    authorDisplayName: "Macao",
    imageCount: 3,
    status: "pending_review",
    createdAtLabel: "今天 16:20",
  },
  {
    id: "post-local-2",
    title: "校园活动报名提醒",
    summary: "活动集合帖已发布，原型中展示可被隐藏的状态流转入口。",
    authorDisplayName: "Ivy",
    imageCount: 1,
    status: "published",
    createdAtLabel: "今天 14:05",
  },
  {
    id: "post-local-3",
    title: "重复广告内容",
    summary: "该帖已经处于隐藏状态，原型中用于展示非法重复隐藏动作的禁用提示。",
    authorDisplayName: "Liam",
    imageCount: 0,
    status: "hidden",
    createdAtLabel: "昨天 21:10",
  },
] as const;

export const adminPrototypeAudits = [
  {
    action: "post.hide",
    targetType: "post",
    targetLabel: "校园活动报名提醒",
    reasonSummary: "违反社区规则",
    createdAtLabel: "今天 15:12",
  },
  {
    action: "post.hide",
    targetType: "post",
    targetLabel: "重复广告内容",
    reasonSummary: "重复发布",
    createdAtLabel: "昨天 22:04",
  },
] as const;

export function formatAdminStatus(status: string) {
  if (status === "pending_review") {
    return "待审核";
  }
  if (status === "published") {
    return "已发布";
  }
  if (status === "hidden") {
    return "已隐藏";
  }
  return "未知";
}
```

- [ ] **Step 2: Create `/admin` overview page**

Create `haoxiaohui-site/app/admin/page.tsx`:

```tsx
import { adminMetrics, adminPrototypeAudits } from "./admin-data";

export default function AdminPage() {
  return (
    <main className="adminShell">
      <header className="adminTopbar">
        <div>
          <p className="eyebrow">Local Admin</p>
          <h1>管理后台</h1>
        </div>
        <nav className="adminTopActions" aria-label="管理员页面导航">
          <a href="/admin/content">内容审核</a>
          <a href="/wall">返回留言墙</a>
        </nav>
      </header>

      <section className="adminNotice" aria-label="后台边界">
        <strong>本地原型</strong>
        <span>后台 gate 已由服务端控制</span>
        <span>生产后台未开放</span>
        <span>危险操作需要 reason 和 nonce</span>
      </section>

      <section className="adminMetricGrid" aria-label="待处理摘要">
        {adminMetrics.map((metric) => (
          <article key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.detail}</small>
          </article>
        ))}
      </section>

      <section className="adminWorkspace">
        <article className="adminPrimaryPanel">
          <div>
            <p className="eyebrow">Moderation</p>
            <h2>内容审核</h2>
            <p>查看本地待审核队列，确认帖子状态、图片元数据和危险操作说明。</p>
          </div>
          <a className="adminPrimaryAction" href="/admin/content">
            进入内容审核
          </a>
        </article>

        <aside className="adminAuditPanel" aria-label="最近审计">
          <h2>最近审计</h2>
          {adminPrototypeAudits.map((audit) => (
            <article key={`${audit.action}-${audit.targetLabel}`}>
              <strong>{audit.action}</strong>
              <span>{audit.targetType} · {audit.targetLabel}</span>
              <small>{audit.reasonSummary} · {audit.createdAtLabel}</small>
            </article>
          ))}
        </aside>
      </section>
    </main>
  );
}
```

- [ ] **Step 3: Create `/admin/content` queue page**

Create `haoxiaohui-site/app/admin/content/page.tsx`:

```tsx
import {
  adminPrototypePosts,
  adminStatusFilters,
  formatAdminStatus,
} from "../admin-data";

const selectedPost = adminPrototypePosts[0];

export default function AdminContentPage() {
  return (
    <main className="adminShell">
      <header className="adminTopbar">
        <div>
          <p className="eyebrow">Moderation Queue</p>
          <h1>内容审核</h1>
        </div>
        <nav className="adminTopActions" aria-label="管理员页面导航">
          <a href="/admin">返回管理后台</a>
          <a href="/wall">返回留言墙</a>
        </nav>
      </header>

      <section className="adminFilterBar" aria-label="审核状态筛选">
        {adminStatusFilters.map((filter) => (
          <button type="button" key={filter} aria-pressed={filter === "待审核"}>
            {filter}
          </button>
        ))}
      </section>

      <section className="adminModerationLayout">
        <div className="adminQueueList" aria-label="审核队列">
          {adminPrototypePosts.map((post) => (
            <article key={post.id} className="adminQueueItem">
              <div>
                <strong>{post.title}</strong>
                <p>{post.summary}</p>
                <small>{post.authorDisplayName} · {post.createdAtLabel}</small>
              </div>
              <span>{formatAdminStatus(post.status)}</span>
            </article>
          ))}
        </div>

        <aside className="adminDetailPanel" aria-label="帖子审核详情">
          <h2>{selectedPost.title}</h2>
          <p>{selectedPost.summary}</p>
          <dl>
            <div>
              <dt>作者</dt>
              <dd>{selectedPost.authorDisplayName}</dd>
            </div>
            <div>
              <dt>图片元数据</dt>
              <dd>{selectedPost.imageCount} 张图片，仅本地元数据</dd>
            </div>
            <div>
              <dt>当前状态</dt>
              <dd>{formatAdminStatus(selectedPost.status)}</dd>
            </div>
          </dl>

          <form className="adminDangerZone">
            <h3>隐藏帖子</h3>
            <label>
              <span>reason</span>
              <textarea
                name="reason"
                placeholder="填写审核原因，本地原型不会提交"
                rows={4}
              />
            </label>
            <p>nonce 将由服务端签发。P3-B 第一版只固定 UI 和契约提示，不执行真实写操作。</p>
            <button type="button" disabled>
              隐藏帖子
            </button>
          </form>
        </aside>
      </section>
    </main>
  );
}
```

- [ ] **Step 4: Run GREEN render test**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/rendered-html.test.mjs
```

Expected: tests for `/admin` and `/admin/content` now pass or fail only because CSS classes are not yet defined.

- [ ] **Step 5: Record and commit**

Append `CURRENT_PROGRESS.md` with the page creation and verification result, then run from repository root:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/admin
git commit -m "feat: add admin ui prototype pages"
```

---

### Task 3: Admin Prototype Styling

**Files:**
- Modify: `haoxiaohui-site/app/globals.css`
- Modify: `haoxiaohui-site/tests/rendered-html.test.mjs`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Consumes: class names from `/admin` and `/admin/content`.
- Produces: responsive tool-style admin layout using existing app tokens.

- [ ] **Step 1: Add CSS contract assertions**

Append to `haoxiaohui-site/tests/rendered-html.test.mjs`:

```js
test("styles admin prototype with the shared visual system", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const adminShellCss = css.match(/\.adminShell\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const adminMetricCss = css.match(/\.adminMetricGrid\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const adminModerationCss =
    css.match(/\.adminModerationLayout\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.match(adminShellCss, /background:\s*linear-gradient\(180deg,\s*var\(--app-bg-soft\),\s*var\(--app-bg\)\)/);
  assert.match(adminShellCss, /padding-inline:\s*var\(--app-page-gutter\)/);
  assert.match(adminMetricCss, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(adminModerationCss, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(320px,\s*0\.55fr\)/);
  assert.doesNotMatch(css, /\.adminShell[\s\S]*?hero/i);
});
```

- [ ] **Step 2: Run RED**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/rendered-html.test.mjs
```

Expected: FAIL because admin CSS classes are not defined.

- [ ] **Step 3: Add admin CSS**

Append to `haoxiaohui-site/app/globals.css` before the `@media (max-width: 820px)` block:

```css
.adminShell {
  min-height: 100vh;
  background: linear-gradient(180deg, var(--app-bg-soft), var(--app-bg));
  color: var(--app-ink);
  padding: 30px var(--app-page-gutter) 44px;
}

.adminTopbar {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 18px;
  width: min(1120px, 100%);
  margin: 0 auto 18px;
}

.adminTopbar h1 {
  margin: 0;
  font-size: clamp(30px, 5vw, 48px);
  line-height: 1;
}

.adminTopActions {
  display: flex;
  flex-wrap: wrap;
  justify-content: end;
  gap: 10px;
}

.adminTopActions a,
.adminPrimaryAction {
  display: inline-grid;
  place-items: center;
  min-height: 40px;
  border: 1px solid var(--app-line);
  border-radius: 999px;
  background: var(--app-surface);
  color: var(--app-ink);
  padding: 9px 13px;
  font-weight: 900;
}

.adminNotice,
.adminMetricGrid,
.adminWorkspace,
.adminFilterBar,
.adminModerationLayout {
  width: min(1120px, 100%);
  margin-inline: auto;
}

.adminNotice {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  border: 1px solid var(--app-line);
  border-radius: var(--app-panel-radius);
  background: var(--app-surface-raised);
  padding: 12px;
  box-shadow: var(--app-shadow);
}

.adminNotice strong,
.adminNotice span {
  border-radius: 999px;
  background: var(--app-bg-soft);
  padding: 7px 10px;
  color: var(--app-muted);
  font-size: 13px;
  font-weight: 900;
}

.adminNotice strong {
  background: var(--app-primary);
  color: var(--app-bg);
}

.adminMetricGrid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.adminMetricGrid article,
.adminPrimaryPanel,
.adminAuditPanel,
.adminQueueItem,
.adminDetailPanel {
  border: 1px solid var(--app-line);
  border-radius: var(--app-panel-radius);
  background: var(--app-surface-raised);
  box-shadow: var(--app-shadow);
}

.adminMetricGrid article {
  display: grid;
  gap: 8px;
  padding: 16px;
}

.adminMetricGrid span,
.adminMetricGrid small,
.adminAuditPanel small,
.adminQueueItem small,
.adminDetailPanel p,
.adminDangerZone p,
.adminDetailPanel dd {
  color: var(--app-muted);
}

.adminMetricGrid strong {
  font-size: clamp(24px, 4vw, 34px);
  line-height: 1;
}

.adminWorkspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 0.42fr);
  gap: 14px;
  margin-top: 14px;
}

.adminPrimaryPanel,
.adminAuditPanel,
.adminDetailPanel {
  padding: 18px;
}

.adminPrimaryPanel {
  display: grid;
  align-content: space-between;
  min-height: 260px;
}

.adminPrimaryPanel h2,
.adminAuditPanel h2,
.adminDetailPanel h2 {
  font-size: clamp(24px, 4vw, 34px);
}

.adminAuditPanel {
  display: grid;
  gap: 10px;
}

.adminAuditPanel article {
  display: grid;
  gap: 4px;
  border-top: 1px solid var(--app-line);
  padding-top: 10px;
}

.adminFilterBar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
}

.adminFilterBar button {
  min-height: 38px;
  border: 1px solid var(--app-line);
  border-radius: 999px;
  background: var(--app-surface);
  color: var(--app-muted);
  padding: 7px 12px;
  font-weight: 900;
}

.adminFilterBar button[aria-pressed="true"] {
  border-color: var(--app-primary);
  background: var(--app-primary);
  color: var(--app-bg);
}

.adminModerationLayout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 0.55fr);
  gap: 14px;
}

.adminQueueList {
  display: grid;
  gap: 10px;
}

.adminQueueItem {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 14px;
  align-items: start;
  padding: 14px;
}

.adminQueueItem p {
  margin: 7px 0;
  color: var(--app-muted);
  line-height: 1.6;
}

.adminQueueItem > span {
  border-radius: 999px;
  background: var(--app-bg-soft);
  color: var(--app-primary);
  padding: 6px 9px;
  font-size: 13px;
  font-weight: 900;
}

.adminDetailPanel dl {
  display: grid;
  gap: 10px;
  margin: 16px 0;
}

.adminDetailPanel dl div {
  display: grid;
  grid-template-columns: 96px 1fr;
  gap: 12px;
  border-top: 1px solid var(--app-line);
  padding-top: 10px;
}

.adminDetailPanel dt {
  font-weight: 900;
}

.adminDetailPanel dd {
  margin: 0;
}

.adminDangerZone {
  display: grid;
  gap: 10px;
  border: 1px solid color-mix(in srgb, var(--app-accent), transparent 40%);
  border-radius: var(--app-panel-radius);
  background: color-mix(in srgb, var(--app-accent), transparent 92%);
  padding: 14px;
}

.adminDangerZone h3 {
  margin: 0;
}

.adminDangerZone label {
  display: grid;
  gap: 7px;
  font-weight: 900;
}

.adminDangerZone textarea {
  width: 100%;
  border: 1px solid var(--app-line);
  border-radius: var(--app-panel-radius);
  background: var(--app-surface);
  color: var(--app-ink);
  padding: 10px;
  resize: vertical;
}

.adminDangerZone button {
  min-height: 42px;
  border: 0;
  border-radius: 999px;
  background: var(--app-accent);
  color: #fffdf7;
  font-weight: 900;
  opacity: 0.58;
}
```

Inside the existing `@media (max-width: 820px)` block, add:

```css
  .adminTopbar,
  .adminWorkspace,
  .adminModerationLayout {
    grid-template-columns: 1fr;
  }

  .adminTopbar {
    display: grid;
  }

  .adminTopActions {
    justify-content: start;
  }

  .adminMetricGrid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
```

Inside the existing `@media (max-width: 520px)` block, add:

```css
  .adminMetricGrid,
  .adminQueueItem,
  .adminDetailPanel dl div {
    grid-template-columns: 1fr;
  }
```

- [ ] **Step 4: Run GREEN**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/rendered-html.test.mjs
```

Expected: PASS.

- [ ] **Step 5: Record and commit**

Append `CURRENT_PROGRESS.md` with styling verification, then run from repository root:

```powershell
git add CURRENT_PROGRESS.md haoxiaohui-site/app/globals.css haoxiaohui-site/tests/rendered-html.test.mjs
git commit -m "style: add admin ui prototype layout"
```

---

### Task 4: Final Verification And Review Package

**Files:**
- Create: `.superpowers/sdd/p3-b-admin-ui-prototype-review.md`
- Modify: `CURRENT_PROGRESS.md`

**Interfaces:**
- Produces final P3-B review evidence.

- [ ] **Step 1: Run focused verification**

Run from `haoxiaohui-site`:

```powershell
npm.cmd run build
node --test tests/rendered-html.test.mjs
```

Expected: PASS.

- [ ] **Step 2: Run full verification**

Run from `haoxiaohui-site`:

```powershell
npm.cmd test
npm.cmd run lint
```

Run from repository root:

```powershell
git diff --check
git status --short --branch
```

Expected: tests PASS, lint PASS, diff check exits 0 or only expected CRLF warnings, and status contains only intended P3-B review/progress files.

- [ ] **Step 3: Write review package**

Create `.superpowers/sdd/p3-b-admin-ui-prototype-review.md`:

```md
# P3-B Admin UI Prototype Review Package

## Scope

- Local-only `/admin` page.
- Local-only `/admin/content` page.
- Static safe admin prototype data.
- Admin UI styles using existing app tokens.
- Rendered HTML tests for admin page separation and no sensitive fields.

## Explicit Non-Scope

- No deployment.
- No push.
- No production D1.
- No production secrets.
- No real OAuth provider calls.
- No public admin backend.
- No new backend routes.
- No real admin writes.
- No admin entry in normal bottom navigation.

## Verification

- focused admin render tests: `PASS`, command, timestamp.
- `npm.cmd test`: `PASS`, total test count, timestamp.
- `npm.cmd run lint`: `PASS`, timestamp.
- `git diff --check`: exit code `0` or CRLF-only warning, timestamp.

## Review Focus

- `/admin` renders as a separate tool page.
- `/admin/content` renders as a separate queue page.
- Admin pages do not include `bottomNav`.
- Normal community pages do not expose admin links.
- Admin rendered HTML does not include provider identity, session hash, token, or secret.
- P3-B does not add backend routes or production capabilities.
```

Replace the verification placeholders with observed command results before committing.

- [ ] **Step 4: Record final progress**

Append `CURRENT_PROGRESS.md` with completed P3-B scope, verification results, final commit scope, and next recommendation.

- [ ] **Step 5: Commit review package**

Run from repository root:

```powershell
git add CURRENT_PROGRESS.md .superpowers/sdd/p3-b-admin-ui-prototype-review.md
git commit -m "docs: add p3-b admin ui review package"
```

---

## Self-Review

- Spec coverage: Tasks 1-4 cover `/admin`, `/admin/content`, static safe data, no bottom nav on admin pages, normal pages without admin entry, no sensitive rendered fields, local-only boundaries, and final validation.
- Placeholder scan: no unfinished marker words or vague implementation-only steps remain.
- Type consistency: page components consume `adminMetrics`, `adminStatusFilters`, `adminPrototypePosts`, `adminPrototypeAudits`, and `formatAdminStatus()` exactly as defined in Task 2.
- Boundary consistency: the plan does not add backend routes, deployment, push, production D1, production secrets, real OAuth provider calls, or public admin backend exposure.
