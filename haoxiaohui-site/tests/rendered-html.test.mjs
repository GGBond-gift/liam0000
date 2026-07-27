import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", {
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

test("server-renders the haoxiaohui landing page", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<html lang="zh-Hans">/i);
  assert.match(html, /<title>濠校匯<\/title>/i);
  assert.match(html, /答题准入/);
  assert.match(html, /留言墙/);
  assert.match(html, /个人主页/);
  assert.match(html, /准入答题/);
  assert.match(html, /发布留言/);
  assert.match(html, /待审核/);
  assert.match(html, /使用 Google 登录/);
  assert.match(html, /使用 Microsoft 登录/);
  assert.match(html, /href="\/api\/auth\/google\/start\?return_to=%2Fme"/);
  assert.match(
    html,
    /href="\/api\/auth\/microsoft\/start\?return_to=%2Fme"/,
  );
  assert.match(html, /Microsoft 登录只用于身份认证/);
  assert.doesNotMatch(html, /Mail\.Read|Calendars\.Read|Contacts\.Read|Files\.Read/);
  assert.doesNotMatch(html, /\/api\/internal\/mail\/send-test/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|SkeletonPreview/i);
});

test("removes disposable starter preview code", async () => {
  const [page, layout, packageJson] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/layout.tsx", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);

  assert.match(page, /濠校匯/);
  assert.match(layout, /lang="zh-Hans"/);
  assert.doesNotMatch(page, /SkeletonPreview|codex-preview/);
  assert.doesNotMatch(layout, /Starter Project|next\/font\/google/);
  assert.doesNotMatch(packageJson, /react-loading-skeleton/);

  await assert.rejects(
    access(new URL("app/_sites-preview/SkeletonPreview.tsx", projectRoot)),
  );
});
