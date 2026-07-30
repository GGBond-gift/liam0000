import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${path}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(`http://localhost${path}`, {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async () => new Response("Not found", { status: 404 }),
      },
    },
    {
      waitUntil() {},
      passThroughOnException() {},
    },
  );
}

async function htmlFor(path) {
  const response = await render(path);
  assert.equal(response.status, 200, `${path} should render`);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  return response.text();
}

test("root renders only the entry screen and links to separate routes", async () => {
  const html = await htmlFor("/");

  assert.match(html, /<html lang="zh-Hans">/i);
  assert.match(html, /<title>濠校匯<\/title>/i);
  assert.match(html, /选择你的进入方式/);
  assert.match(html, /登录准入/);
  assert.match(html, /注册准入/);
  assert.match(html, /访客查看/);
  assert.match(html, /访客只能查看/);
  assert.match(html, /href="\/admission"/);
  assert.match(html, /href="\/wall"/);
  assert.match(html, /href="\/me"/);
  assert.match(html, /使用 Google 登录/);
  assert.match(html, /使用 Microsoft 登录/);
  assert.match(html, /href="\/api\/auth\/google\/start\?return_to=%2Fme"/);
  assert.match(
    html,
    /href="\/api\/auth\/microsoft\/start\?return_to=%2Fme"/,
  );
  assert.match(html, /Microsoft 登录仅用于身份认证/);
  assert.doesNotMatch(html, /双列瀑布流/);
  assert.doesNotMatch(html, /私信陌生人最多三句话/);
  assert.doesNotMatch(html, /href="#wall"|href="#messages"|href="#profile"/);
});

test("renders admission as its own page", async () => {
  const html = await htmlFor("/admission");

  assert.match(html, /准入答题/);
  assert.match(html, /每季度需要通过 1 次准入答题/);
  assert.match(html, /注册用户必须答题/);
  assert.match(html, /进入留言墙/);
});

test("renders wall as a separate waterfall feed page", async () => {
  const html = await htmlFor("/wall");

  assert.match(html, /濠校匯留言墙/);
  assert.match(html, /双列瀑布流/);
  assert.match(html, /前四张图片以四宫格展示/);
  assert.match(html, /贴主头像 \+ 图片 \+ 文字/);
  assert.match(html, /href="\/post\/campus-review"/);
  assert.match(html, /发帖/);
  assert.match(html, /首页/);
  assert.match(html, /关注/);
  assert.match(html, /消息/);
  assert.match(html, /我的/);
  assert.doesNotMatch(html, /href="#wall"|href="#messages"|href="#profile"/);
});

test("renders post detail as a separate swipe gallery page", async () => {
  const html = await htmlFor("/post/campus-review");

  assert.match(html, /帖子详情/);
  assert.match(html, /左右滑动查看全部图片/);
  assert.match(html, /评论和互动/);
});

test("renders messages as a separate page", async () => {
  const html = await htmlFor("/messages");

  assert.match(html, /messageInbox/);
  assert.match(html, /aria-label="搜索消息"/);
  assert.match(html, /aria-label="新建消息"/);
  assert.match(html, /校园动态/);
  assert.match(html, /互动消息/);
  assert.match(html, /准入提醒/);
  assert.match(html, /濠校匯小组/);
  assert.match(html, /bottomNav/);
  assert.match(html, /createButton/);
  assert.match(html, /关注/);
  assert.match(html, /消息/);
  assert.match(html, /私信陌生人最多三句话/);
  assert.match(html, /对方未回关前不能发送图片/);
  assert.doesNotMatch(html, /csgo|Paradox|Yenox|AngelMade|🔥|重燃中/);
  assert.doesNotMatch(html, /messageBottomNav|messageCreateButton|messageOrb/);
});

test("renders profile and settings as separate pages", async () => {
  const profileHtml = await htmlFor("/me");
  const settingsHtml = await htmlFor("/me/settings");

  assert.match(profileHtml, /我的主页/);
  assert.match(profileHtml, /个人资料/);
  assert.match(profileHtml, /fullBleedProfile/);
  assert.match(profileHtml, /settingsIcon/);
  assert.match(profileHtml, /aria-label="设置"/);
  assert.match(profileHtml, /⚙/);
  assert.match(profileHtml, /点击头像区域上传头像/);
  assert.match(profileHtml, /更换头像时进入自动审核/);
  assert.match(profileHtml, /href="\/me\/settings"/);

  assert.match(settingsHtml, /绑定邮箱/);
  assert.match(settingsHtml, /绑定手机号/);
  assert.match(settingsHtml, /最近浏览过的 15 张贴/);
  assert.match(settingsHtml, /背景只在“我的”这一页面生效/);
  assert.match(settingsHtml, /外观模式/);
  assert.match(settingsHtml, /跟随系统/);
  assert.match(settingsHtml, /明亮模式/);
  assert.match(settingsHtml, /暗色模式/);
  assert.match(settingsHtml, /hxh-theme/);
  assert.match(settingsHtml, /返回我的主页/);
});

test("keeps sensitive routes and scopes out of rendered pages", async () => {
  const combinedHtml = [
    await htmlFor("/"),
    await htmlFor("/wall"),
    await htmlFor("/messages"),
    await htmlFor("/me/settings"),
  ].join("\n");

  assert.doesNotMatch(combinedHtml, /Mail\.Read|Calendars\.Read|Contacts\.Read|Files\.Read/);
  assert.doesNotMatch(combinedHtml, /\/api\/internal\/mail\/send-test/);
  assert.doesNotMatch(
    combinedHtml,
    /codex-preview|Your site is taking shape|SkeletonPreview/i,
  );
});

test("removes the messages header orb button", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const messageInboxCss = css.match(/\.messageInbox\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.match(messageInboxCss, /\.messageInbox\s*\{/);
  assert.doesNotMatch(css, /\.messageOrb\s*\{/);
  assert.doesNotMatch(messageInboxCss, /radial-gradient\([^}]*var\(--app-primary\)/);
});

test("removes the profile viewer label", async () => {
  const profileHtml = await htmlFor("/me");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.doesNotMatch(profileHtml, /viewerBadge/);
  assert.doesNotMatch(profileHtml, /空友爱看|绌哄弸鐖辩湅/);
  assert.doesNotMatch(css, /\.viewerBadge\s*\{/);
});

test("renders three evenly distributed profile shortcuts", async () => {
  const profileHtml = await htmlFor("/me");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const shortcutCss =
    css.match(/\.profileShortcutRow\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const responsiveShortcutCss =
    css.match(
      /@media \(max-width: 820px\)\s*\{[\s\S]*?\.profileShortcutRow\s*\{[\s\S]*?\n  \}/,
    )?.[0] ?? "";

  assert.match(profileHtml, /帖帖/);
  assert.match(profileHtml, /相册/);
  assert.match(profileHtml, /留言/);
  assert.doesNotMatch(profileHtml, /说说|日志|更多/);
  assert.match(
    shortcutCss,
    /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
  );
  assert.match(
    responsiveShortcutCss,
    /grid-template-columns:\s*repeat\(3,\s*minmax\(var\(--app-control-size\),\s*1fr\)\)/,
  );
  assert.doesNotMatch(shortcutCss, /repeat\(5/);
  assert.doesNotMatch(responsiveShortcutCss, /repeat\(5/);
});

test("removes disposable starter preview code", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /濠校匯/);
  assert.match(layout, /lang="zh-Hans"/);
  assert.match(layout, /hxh-theme/);
  assert.match(layout, /dataset\.theme/);
  assert.doesNotMatch(page, /SkeletonPreview|codex-preview/);
  assert.doesNotMatch(layout, /Starter Project|next\/font\/google/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);

  await assert.rejects(
    access(new URL("app/_sites-preview/SkeletonPreview.tsx", projectRoot)),
  );
});

test("keeps the shared bottom navigation compact", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");

  assert.match(css, /\.bottomNav\s*\{/);
  assert.match(css, /width:\s*min\(846px,\s*calc\(100vw - 86px\)\)/);
  assert.match(css, /min-height:\s*54px/);
  assert.match(css, /\.bottomNav \.createButton\s*\{/);
  assert.match(css, /width:\s*min\(158px,\s*82%\)/);
  assert.match(css, /min-height:\s*52px/);
  assert.doesNotMatch(css, /width:\s*min\(846px,\s*calc\(100vw - 32px\)\)/);
});

test("uses one visual system across core community pages", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const wallScreenCss = css.match(/\.wallScreen\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const messageShellCss =
    css.match(/\.messageInboxShell\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const profileCss =
    css.match(/\.fullBleedProfile\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const wallHeadingCss =
    css.match(/\.wallIntro h1\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const storyRailCss = css.match(/\.storyRail\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const responsiveProfileShortcutCss =
    css.match(
      /@media \(max-width: 820px\)\s*\{[\s\S]*?\.profileShortcutRow\s*\{[\s\S]*?\n  \}/,
    )?.[0] ?? "";

  assert.match(css, /--app-page-gutter:\s*clamp\(16px,\s*4vw,\s*28px\)/);
  assert.match(css, /--app-panel-radius:\s*8px/);
  assert.match(css, /--app-control-size:\s*44px/);
  assert.match(css, /--app-content-width:\s*960px/);
  assert.match(wallScreenCss, /padding-inline:\s*var\(--app-page-gutter\)/);
  assert.match(messageShellCss, /padding-inline:\s*var\(--app-page-gutter\)/);
  assert.match(profileCss, /padding-inline:\s*var\(--app-page-gutter\)/);
  assert.match(wallHeadingCss, /font-size:\s*clamp\(28px,\s*5vw,\s*42px\)/);
  assert.match(
    storyRailCss,
    /margin-inline:\s*calc\(-1 \* var\(--app-page-gutter\)\)/,
  );
  assert.match(storyRailCss, /padding-inline:\s*var\(--app-page-gutter\)/);
  assert.doesNotMatch(storyRailCss, /margin-inline:\s*-18px/);
  assert.match(
    responsiveProfileShortcutCss,
    /grid-template-columns:\s*repeat\(3,\s*minmax\(var\(--app-control-size\),\s*1fr\)\)/,
  );
  assert.doesNotMatch(responsiveProfileShortcutCss, /repeat\(5/);
  assert.doesNotMatch(responsiveProfileShortcutCss, /minmax\(54px,\s*1fr\)/);
  assert.doesNotMatch(css, /\.fullBleedProfile::before\s*\{/);
});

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
  const combinedHtml = [
    await htmlFor("/admin"),
    await htmlFor("/admin/content"),
  ].join("\n");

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

test("styles admin prototype with the shared visual system", async () => {
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const adminShellCss = css.match(/\.adminShell\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const adminMetricCss = css.match(/\.adminMetricGrid\s*\{[\s\S]*?\n\}/)?.[0] ?? "";
  const adminModerationCss =
    css.match(/\.adminModerationLayout\s*\{[\s\S]*?\n\}/)?.[0] ?? "";

  assert.match(
    adminShellCss,
    /background:\s*linear-gradient\(180deg,\s*var\(--app-bg-soft\),\s*var\(--app-bg\)\)/,
  );
  assert.match(adminShellCss, /padding-inline:\s*var\(--app-page-gutter\)/);
  assert.match(
    adminMetricCss,
    /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
  );
  assert.match(
    adminModerationCss,
    /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(320px,\s*0\.55fr\)/,
  );
  assert.doesNotMatch(adminShellCss, /hero/i);
});

test("keeps OAuth callback and session routes local and secret-free", async () => {
  const [googleCallback, microsoftCallback, statusRoute, logoutRoute] =
    await Promise.all([
      readFile(new URL("../app/api/auth/google/callback/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../app/api/auth/microsoft/callback/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../app/api/auth/status/route.ts", import.meta.url), "utf8"),
      readFile(new URL("../app/api/auth/logout/route.ts", import.meta.url), "utf8"),
    ]);
  const combined = [googleCallback, microsoftCallback, statusRoute, logoutRoute].join("\n");

  assert.match(googleCallback, /buildOAuthCallbackResponse/);
  assert.match(microsoftCallback, /buildOAuthCallbackResponse/);
  assert.match(statusRoute, /buildAuthStatusPayload/);
  assert.match(logoutRoute, /buildLogoutResponse/);
  assert.doesNotMatch(combined, /GOOGLE_CLIENT_SECRET|MICROSOFT_CLIENT_SECRET/);
  assert.doesNotMatch(combined, /Mail\.Read|Mail\.ReadWrite|Calendars\.Read|Contacts\.Read|Files\.Read/);
});
