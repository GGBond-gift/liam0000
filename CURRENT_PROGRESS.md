# Current Progress

- 2026-07-27 13:49：用户要求保存当前项目进度。当前保留在分支 `codex/oauth-login-skeleton`，最新已提交规格为 `1aba06b docs: design oauth callback session skeleton`；OAuth callback/session 仍处于设计已落档、待用户复核后写实施计划阶段，尚未实现 callback/session 代码，未连接真实 Google/Microsoft token endpoint，未写入生产密钥，未部署。
- 2026-07-27 13:49：当前已完成并审查通过的实现包括 OAuth start 骨架、Outlook/Microsoft Graph 发信本地骨架和内部发信测试路由安全 gate。仍存在未跟踪 `.superpowers/sdd` 子代理临时审查文件，未进入提交；此前删除尝试被工具安全策略拦截。下一步建议：用户确认 OAuth callback/session 规格后，使用 `superpowers:writing-plans` 写实施计划，再按 TDD 实现。
- 2026-07-27 13:37：用户确认 OAuth callback/session 采用 stubbed token exchange 骨架；已写入规格文档 `docs/superpowers/specs/2026-07-27-oauth-callback-session-design.md`。范围包括 Google/Microsoft callback、state Cookie 校验、本站 `hxh_session`、`/api/auth/status`、`POST /api/auth/logout`；不连接真实 Google/Microsoft token endpoint，不写生产密钥，不接 Outlook 登录权限。
- 2026-07-27 13:37：OAuth callback/session 设计明确浏览器不接收 provider access token、refresh token 或 id token；status 不返回邮箱和 provider subject；Microsoft 登录仍只做身份认证，Outlook 发信模块继续与登录 token 分离。下一步：用户复核规格后，按 `superpowers:writing-plans` 写实施计划。
- 2026-07-27 12:05: Final branch re-review completed for `50f0e2b..5df03e5`: `Ready`, with 0 Critical and 0 Important findings. Independently verified the positive `OUTLOOK_MAIL_TEST_ROUTE_ENV=local-development` gate before JSON parsing and mail dependencies, zero-call regressions for unset/staging/preview/production-like values, no tracked production secrets, stub-only Graph tests, and unchanged `openid email profile` login scopes/no read scopes. `node --test tests/mail-core.test.mjs` passed 9/9, `npm.cmd test` passed 18/18 after build, `npm.cmd run lint` and `git diff --check` passed; malformed JSON to the local route with mail variables unset returned 404. Full review: `.superpowers/sdd/final-rereview.md`. Next: review complete; await further instruction.
- 2026-07-27 12:00: Final branch re-review started for `50f0e2b..5df03e5`. Scope is limited to confirming the prior Important local-only mail-route gate is fixed, that tests prevent token/send calls in non-local environments, and that no secrets, Graph test traffic, or OAuth/read-scope changes were introduced. No product code will be changed. Next: run independent verification and write `.superpowers/sdd/final-rereview.md`.
- 2026-07-27 11:57: Final review fix committed as `5df03e5` with message `fix: require local-only outlook mail test route env`. The explicit local-only gate, no-network regression coverage, final-review fix report, and verification record are included; no deployment or external service connection occurred. Next: final working-tree verification.
- 2026-07-27 11:55: Final review fix verification complete. `node --test tests/mail-core.test.mjs` passed 9/9; `npm.cmd test` built successfully and passed 18/18; `npm.cmd run lint` and `git diff --check` passed. Appended `.superpowers/sdd/final-review-fix-report.md`. No production keys, real Graph requests, or login scope changes. Next: review the final patch and commit the scoped fix.
- 2026-07-27 11:52: Final review fix GREEN verified with `node --test tests/mail-core.test.mjs`: 9/9 pass. Both route shell and core helper now require `OUTLOOK_MAIL_TEST_ROUTE_ENV === "local-development"`; unset, staging, preview, and production-like values return 404 before token/send dependencies. Next: run full build/test, lint, and diff whitespace verification; then append the final-review fix report and commit.
- 2026-07-27 11:51: Final review fix RED verified with `node --test tests/mail-core.test.mjs`: the new regression failed as expected because an unset `OUTLOOK_MAIL_TEST_ROUTE_ENV` returned `202` under fully populated configuration. Root cause is the old negative-only `NODE_ENV === "production"` check. Next: replace it with the exact `local-development` allowlist in both gates and rerun focused tests.
- 2026-07-27 11:50: Final review fix RED test added. New mail-core regression iterates unset, staging, preview, and production `OUTLOOK_MAIL_TEST_ROUTE_ENV` values with the enable flag, route token, and all mail credentials populated; it requires 404 and zero token/send stub calls. The existing success fixture now declares explicit `local-development`. Next: run the focused test to confirm the current gate fails, then implement the matching explicit allowlist in route shell and core helper.
- 2026-07-27 11:37: Final branch review started for `50f0e2b..a3aa323`. Scope: OAuth login skeleton and Outlook mail sending skeleton. Reviewing security boundaries, route gating, secret/token exposure, tests, and scope compliance; no implementation changes. Next: complete route-level verification and write `.superpowers/sdd/final-review.md`.
- 2026-07-27 11:40: Final branch review completed for `50f0e2b..a3aa323`. Verdict: `Changes requested` with 1 Important finding. The Outlook mail test route rejects only `NODE_ENV === "production"`; preview/staging or unset production-like environments can reach the real mail path when fully configured. Verified `git diff --check`, `npm.cmd test` (17/17), `npm.cmd run lint`, and local default route behavior (`404` for mail, `503` for unconfigured OAuth). Full review: `.superpowers/sdd/final-review.md`. Next: restrict the route to explicit local development and add non-production-like gate regressions.

- 2026-07-27 11:45：Outlook/Microsoft Graph 发信本地骨架已完成 Tasks 1-3 并通过子代理审查。已实现 `haoxiaohui-site/app/mail-core.mjs`、`haoxiaohui-site/tests/mail-core.test.mjs` 和默认关闭的 `POST /api/internal/mail/send-test` 开发测试路由；覆盖 token 请求构造、Graph `sendMail` 请求构造、收件人校验、禁止读取类 scope、固定模板渲染、HTML 转义、审计记录、生产环境 404 gate、开发 token gate 和首页不暴露内部路由。
- 2026-07-27 11:45：安全边界确认：本地测试未连接真实 Microsoft Graph，未写入任何生产密钥；登录仍保持 `openid email profile`；Outlook 发信与登录 token 分离；内部发信测试路由默认 404，生产环境即使误配 enable flag 和凭据也返回 404 且不会调用 token/sendMail 依赖；启用开发路由还必须配置并匹配 `OUTLOOK_MAIL_TEST_ROUTE_TOKEN` 请求头。
- 2026-07-27 11:45：Subagent-Driven Development 审查结果：Task 1 审查 PASS/APPROVED；Task 2 审查 PASS/APPROVED；Task 3 初审发现 2 个 Important 问题，已由 `e881be6 fix: harden outlook mail test route gate` 修复，复审 PASS/APPROVED。
- 2026-07-27 11:40: Task 3 re-review completed for `37155f0..e881be6`. No Critical or Important findings remain; verdicts are `Spec Compliance: PASS` and `Code Quality: APPROVED`. Independently ran `node --test tests/mail-core.test.mjs` (8/8) and `npm.cmd test` (17/17), with no real Graph request. Verified the production/token gates and the rendered-homepage assertion. Next: Task 3 review is complete.
- 2026-07-27 11:35: Task 3 reviewer-fix committed locally as `e881be6` (`fix: harden outlook mail test route gate`). The commit contains the core/route hardening, mail-core regression coverage, rendered-homepage coverage, and Task 3 report update; it excludes pre-existing untracked reviewer artifacts and `CURRENT_PROGRESS.md`. No push or external Graph connection was performed. Next: hand off for review.
- 2026-07-27 11:30: Task 3 reviewer-fix final diff review passed: `git diff --check` exited successfully. Commit scope will include only the mail core/route, their tests, rendered HTML coverage, and Task 3 report; pre-existing untracked reviewer artifacts and the pre-existing `CURRENT_PROGRESS.md` modification will remain unstaged. Next: create the requested local fix commit.
- 2026-07-27 11:25: Task 3 reviewer-fix full verification passed: `npm.cmd test` built successfully and passed 17/17 tests, including rendered homepage coverage that excludes `/api/internal/mail/send-test`; no Graph request was made. Updated `.superpowers/sdd/task-3-report.md` with the hardening details and RED/GREEN/full results. Next: run final whitespace/range review and commit the Task 3 reviewer fix.
- 2026-07-27 11:20: Task 3 hardening GREEN verified: `node --test tests/mail-core.test.mjs` passes 8/8. The production-like configuration now returns `404` before either token or send stub can run; development sends require the stub `OUTLOOK_MAIL_TEST_ROUTE_TOKEN` and the matching request token. The route rejects production and token-mismatched calls before JSON parsing. Added rendered homepage coverage asserting `/api/internal/mail/send-test` is absent. Next: run full suite and `git diff --check`, then review and commit only Task 3 fix files.
- 2026-07-27 11:15: Task 3 hardening RED verified: `node --test tests/mail-core.test.mjs` failed only the new production-like regression, returning `202` instead of `404` with fully populated mail settings. This confirms the missing non-production gate, not a test setup issue. Next: add the helper and request-header gates before any mail network dependency.
- 2026-07-27 11:10: Task 3 reviewer-fix investigation completed. Root cause: the mail core gate checked only the enable flag and mail credentials, while the route accepted all POST callers and passed no internal credential. Planned fix: enforce `NODE_ENV !== "production"` plus a development-only request token in the core helper before either network dependency is invoked; add a production-like no-network regression test and a rendered homepage assertion that the internal endpoint is absent. Next: add tests first, then implement the smallest matching gate.
- 2026-07-27 11:00: Task 3 specified-diff review completed for `37155f0..defd256`; verdicts are `Spec Compliance: FAIL` and `Code Quality: CHANGES_REQUESTED`, with two Important findings. The route has no production or caller boundary after its flag is enabled, and the required `rendered-html.test.mjs` change is absent. Tests were not rerun per review instruction; implementation-report verification was reviewed. Next: address the review findings and resubmit the Task 3 diff.
- 2026-07-27: Task 3 feature commit created as `197d921` (`feat: add outlook mail test route skeleton`); report written to `.superpowers/sdd/task-3-report.md`. Self-review confirmed the explicit gate, dependency-injected tests, no mail read scopes, and no production secret/deployment change. Next: wait for Task 4 or review.
- 2026-07-27: Task 3 full verification passed with `npm.cmd test`: Vinext build succeeded, the internal mail test route was discovered, and all 16 tests passed. No Microsoft Graph request was made during tests; no production secret or deployment configuration changed. Next: commit the Task 3 implementation and write its report.
- 2026-07-27: Task 3 core helper GREEN verified: `node --test tests/mail-core.test.mjs` passes 7/7. Added the internal `POST /api/internal/mail/send-test` shell; it delegates JSON input to the helper and maps only successful token/Graph HTTP responses to opaque values. Next: run `npm.cmd test` for build and full test coverage.
- 2026-07-27: Task 3 TDD RED verified with `node --test tests/mail-core.test.mjs`: expected missing export `buildOutlookMailTestRouteResponse`. Added the minimal core helper, keeping the route disabled unless its explicit flag and all mail env values are present; only its injected dependencies can perform token and Graph calls. Next: run the focused test for GREEN.
- 2026-07-27: Task 3 started; read the task brief and existing mail core/tests. Added the specified core route-response tests before implementation. Next: run the focused test to verify the expected missing-export failure.
- 2026-07-27: Task 2 specified-diff review completed for `9966cd6..37155f0`; verdicts are `Spec Compliance: PASS` and `Code Quality: APPROVED`, with no Critical/Important issues. Verified fixed-template whitelist, HTML escaping, audit-record token/secret exclusion, no Task 3 route, and acceptable Task 2 progress entries. Tests were not rerun per review instruction; implementation report records target tests passing 5/5. Next: wait for the next task or review request.
- 2026-07-27: Task 2 started; read brief and existing mail module/tests. Scope is fixed template rendering and audit records only, with no real Graph connection, production keys, or routes. Next: run the RED test.
- 2026-07-27: TDD RED verified with `node --test tests/mail-core.test.mjs`; failure is the expected missing exports for the new Task 2 APIs. Next: add the minimal implementation.
- 2026-07-27: Task 2 GREEN verified: `node --test tests/mail-core.test.mjs` passes 5/5; `git diff --check` reports no whitespace errors. Implementation uses four fixed templates, HTML-escapes interpolated variables, normalizes audit recipients, and emits no token or secret fields. Next: commit implementation and write the report.
- 2026-07-27: Task 2 implementation committed as `3aeec01` (`feat: add outlook mail templates and audit records`); report written to `.superpowers/sdd/task-2-report.md`. Final verification remains 5/5 target tests passing with no diff whitespace errors; no known concerns beyond minimal template wording pending Task 3 route usage.

日期：2026-07-24

## 当前运行环境

- VS Code 和本项目根目录统一使用：`C:\Users\27793\Documents\Codex\cityu 2.0`
- 本地前端已按项目脚本启动：`http://localhost:5173`
- 本地 API 已按项目脚本启动：`http://localhost:8787`
- API 健康检查此前返回：`{"data":{"status":"ok"}}`

## 进展记录规则

- 每次有新进展时，同步更新本文件。
- 记录范围包括：已完成事项、关键设计决策、验证结果、遗留风险和下一步。
- 所有与本网站有关的前端、后端、配置、脚本、文档和运行资产，默认记录并维护在 `C:\Users\27793\Documents\Codex\cityu 2.0`。

## 最新进展
- 2026-07-27：Task 1 指定 diff 审查完成；结论为 `Spec Compliance: PASS`、`Code Quality: APPROVED`，未发现 Critical/Important 问题。确认 `CURRENT_PROGRESS.md` 的 Task 1 追加符合项目备忘录要求；未重跑测试，采用实施报告记录的验证结果。下一步：等待后续任务或审查请求。
- 2026-07-27：开始对 Task 1 指定 diff（`7da3931..9966cd6`）进行仅审查；将核对任务范围、Microsoft 权限边界、测试隔离及 `CURRENT_PROGRESS.md` 记录是否符合项目备忘录。下一步：读取指定 diff 和关联代码上下文，形成书面审查结论。
- 2026-07-27：已创建本地 commit `5659a9e`（`feat: add outlook mail core builders`）；正在回填报告中的 commit 信息并进行提交后的最终验证。
- 2026-07-27：Task 1 验证完成：目标测试 3/3 通过，`npm.cmd test` 构建成功且全套 12/12 通过，`git diff --check` 无空白错误；已写入 `.superpowers/sdd/task-1-report.md`，下一步仅提交 Task 1 文件并回填 commit。
- 2026-07-27：已完成 Task 1 最小实现 `haoxiaohui-site/app/mail-core.mjs`：客户端凭据 token 请求使用 POST 表单 body，Graph sendMail 请求固定为发信接口，收件人统一小写并校验，拒绝 brief 列出的读取 scope；下一步运行测试并做自审。
- 2026-07-27：开始执行 Outlook/Microsoft Graph 发信骨架 Task 1；已读取任务 brief，保留现有未提交 `.superpowers/` 变更，新增 `haoxiaohui-site/tests/mail-core.test.mjs` 作为 TDD RED 测试；下一步运行指定测试确认缺少 `app/mail-core.mjs`。

- 2026-07-27 10:40：用户已同意 Outlook 邮箱发信设计规格；已按 `superpowers:writing-plans` 写入实施计划 `docs/superpowers/plans/2026-07-27-outlook-mail-send-skeleton.md`，计划范围限定为本地可测试发信骨架、固定模板、收件人校验、审计记录和默认关闭的内部测试路由，不连接真实 Microsoft Graph，不写入生产密钥。
- 2026-07-27 10:35：用户确认接入 Outlook 邮箱，并接受首期只做“Outlook/Microsoft Graph 发网站通知邮件”的低风险方案；已写入设计文档 `docs/superpowers/specs/2026-07-27-outlook-mail-send-design.md`。
- 2026-07-27 10:35：Outlook 邮箱设计明确首期不读取用户收件箱、邮件正文、附件、联系人、日历或 OneDrive；登录仍保持 `openid email profile`，发信能力与登录 token 分离，生产接入 Microsoft Entra、Graph 权限、密钥和真实发信邮箱前必须再次询问用户并说明风险。
- 2026-07-27 10:45：已创建功能分支 `codex/oauth-login-skeleton`，按 `superpowers:writing-plans` 写入 OAuth 登录骨架实施计划 `docs/superpowers/plans/2026-07-27-oauth-login-skeleton.md`。
- 2026-07-27 10:45：已按 TDD 新增 `haoxiaohui-site/app/auth-core.mjs` 和 `haoxiaohui-site/tests/auth-core.test.mjs`，覆盖 Google/Microsoft 授权 URL、强随机 state、return_to 安全清洗、HttpOnly/Secure/SameSite Cookie 和 OAuth start 响应。
- 2026-07-27 10:45：已将首页 Google/Microsoft 登录按钮改为真实本地 start 路由链接：`/api/auth/google/start?return_to=%2Fme` 和 `/api/auth/microsoft/start?return_to=%2Fme`。
- 2026-07-27 10:45：已新增本地 OAuth start 路由骨架 `haoxiaohui-site/app/api/auth/google/start/route.ts` 与 `haoxiaohui-site/app/api/auth/microsoft/start/route.ts`；未写入任何生产密钥，缺少环境变量时返回 503，Microsoft 首期仍只使用 `openid email profile`，不申请 Outlook、日历、联系人、OneDrive 或 Microsoft Graph 读写权限。
- 2026-07-27 10:45：验证结果：`npm.cmd test` 已通过，构建成功并通过 9 个测试；构建输出识别 `/api/auth/google/start` 与 `/api/auth/microsoft/start` 两个 API 路由。
- 2026-07-27 10:19：用户已更新 Cloudflare DNS；本地 DNS 查询确认 `_openai-site-verification.wwwhaoxiaohui.com` TXT 为 `openai-site-verification=L9LKkGwoj4hO9qWb4tZ2K8rH7UetIPDx2sy-OCD4jvU`。
- 2026-07-27 10:19：已刷新新 Sites 项目 `wwwhaoxiaohui.com` 自定义域名验证，Sites 状态为 `active`，SSL 状态为 `active`。
- 2026-07-27 10:20：已验证 `https://wwwhaoxiaohui.com` 匿名访问返回 200，页面包含“准入答题”“发布留言”“待审核”“濠校匯”；默认 Sites 地址 `https://haoxiaohui-2.lirunjin0521.chatgpt.site` 同样返回 200。
- 2026-07-24 16:56：用户要求从 0 开始部署，不沿用上一版；已在 `C:\Users\27793\Documents\Codex\cityu 2.0\haoxiaohui-site` 创建全新 Sites/Vinext 源码。
- 用户确认程序部署在 VS Code 当前项目内；后续以 `C:\Users\27793\Documents\Codex\cityu 2.0\haoxiaohui-site` 作为新站源码、构建、测试和部署目录。
- 新站首版内容覆盖濠校匯首页、答题准入、留言墙预览、个人主页、安全边界、Google/Microsoft 登录方案说明。
- 新站本地验证已通过：`npm.cmd test` 完成构建并通过 2 个 HTML 渲染测试。
- 已创建新的 Sites 项目 `濠校匯 2.0`，不复用旧项目版本；生产域名 `wwwhaoxiaohui.com` 当前仍解析到 Cloudflare，后续需要迁移/绑定到新站。
- 2026-07-24 17:03：新站已部署成功，默认公开地址为 `https://haoxiaohui-2.lirunjin0521.chatgpt.site`，匿名访问返回 200 并包含“从零部署”“留言墙预览”“使用 Microsoft 登录”等新站内容。
- 已将 `wwwhaoxiaohui.com` 从旧 Sites 项目解绑并添加到新 Sites 项目；Sites 侧 Cloudflare 主机和 SSL 已 active，但 OpenAI 站点验证仍 pending。
- 当前 `wwwhaoxiaohui.com` 匿名访问返回 404，待在 Cloudflare DNS 更新 TXT：`_openai-site-verification.wwwhaoxiaohui.com = openai-site-verification=L9LKkGwoj4hO9qWb4tZ2K8rH7UetIPDx2sy-OCD4jvU` 后刷新验证。
- 2026-07-24 17:10：Ubuntu 虚拟机内已安装并启动 VS Code，已将新站源码复制到 `/home/liam0000/haoxiaohui-site-20260724170907` 并用 VS Code 打开。
- 用户确认：后续按照主方案部署网站，路线为新站源码优先，不沿用旧版实现；按阶段接入答题准入、Google/Microsoft 登录、个人主页、留言墙、审核后台、Secure Cookie、CSRF、持久化数据层和上传审核。
- 2026-07-24 18:30：已按 TDD 推进方案第一段功能，新增答题准入核心逻辑、互动答题区、准入后留言发布表单和待审核留言展示。当前仍为公开原型，页面明确提示生产版会把答题判分、资格签发和留言提交迁到服务端执行。
- 新增验证：`npm.cmd test` 已通过，包含 3 个准入/留言核心测试和 2 个服务端 HTML 渲染测试。
- 2026-07-24 18:29：已部署 Sites 版本 2，默认公开地址 `https://haoxiaohui-2.lirunjin0521.chatgpt.site` 匿名访问返回 200，页面包含“准入答题”“发布留言”“待审核”等新增功能文案。
- `wwwhaoxiaohui.com` 仍返回 404，原因是 Cloudflare DNS TXT 仍为旧值 `openai-site-verification=oMNkY46yzwE6jmlvOvqSH4-JkqJP5BUd52fK3unTs00`；需要改为新值 `openai-site-verification=L9LKkGwoj4hO9qWb4tZ2K8rH7UetIPDx2sy-OCD4jvU` 后再刷新 Sites 验证。
- Ubuntu 虚拟机已同步最新源码副本到 `/home/liam0000/haoxiaohui-site-20260724182923`。
- 用户确认接入 `Microsoft 登录`，方案已调整为 Google OAuth + Microsoft 登录双认证入口。
- Microsoft 登录首期仅用于身份认证，不申请 Outlook 邮件、日历、联系人或 OneDrive 权限；生产前需确认 Microsoft 租户范围并配置 Microsoft Entra 应用、回调地址和 `MICROSOFT_CLIENT_SECRET`。
- 已学习 `markodenic/web-development-resources`，并将其资源分类、资源选型、可访问性、性能、SEO、外链安全、Markdown 生成和链接检查流程转化为濠校匯方案中的“资源与质量门禁”。
- 已在主设计文档中新增 `Web Development Resources 启发的资源与质量门禁`，强调不直接复制资源清单、不新增依赖，优先形成项目内检查准则。
- 已将“每次有新进展时同步更新 `CURRENT_PROGRESS.md`”写入 `AGENTS.md` 项目备忘录。
- 已将当前项目根目录记录修正为 `C:\Users\27793\Documents\Codex\cityu 2.0`。

## 已完成分析

- 已审计当前 MVP 的前端、后端和安全设计。
- 当前实现适合本地演示，但还不能直接作为生产级公开部署版本。
- 高优先级问题包括：
  - 管理员仍有共享账号/密码路径，未实现 owner、Passkey、MFA、网络授权和审计日志。
  - Cookie 在代码中仍设置为 `secure: false`，生产需启用 Secure 并补齐 CSRF。
  - Edge 入口使用进程级内存 store，生产需要持久化数据层。
  - 点赞和举报没有主体唯一约束。
  - 图片/GIF 目前只保存附件元数据，尚未完成 R2 隔离上传、真实 MIME 校验和审核公开链路。

## 已学习的安全资料

- `djytmdj/Network-security-study-notes`
- `https://websec.readthedocs.io/zh/latest/basic/history.html`
- 已提炼到项目的优化方向：
  - CSRF 防护
  - Secure Cookie
  - 登录与验证码安全
  - 文件上传安全
  - 业务逻辑越权防护
  - 管理员安全模型
  - 安全响应头与 XSS 面控制

## 新认证方向

- 用户确认：使用 Google OAuth 和 Microsoft 登录替代邮箱验证码登录。
- 设计方向：
  - 前端登录页以“使用 Google 登录”和“使用 Microsoft 登录”为主入口。
  - 后端新增 `GET /api/auth/google/start` 和 `GET /api/auth/google/callback`。
  - 后端新增 `GET /api/auth/microsoft/start` 和 `GET /api/auth/microsoft/callback`。
  - 使用 OAuth Web Server 授权码流程。
  - 服务端生成并校验强随机 `state`，防止 CSRF。
  - 使用最小 scope：`openid email profile`。
  - Google 和 Microsoft token 只在服务端处理；浏览器只接收本站自己的 HttpOnly session Cookie。
  - Microsoft 登录首期不读取 Outlook 邮件或日历。
- 风险：
  - Google 在部分目标网络环境可能不可用。
  - Microsoft 登录生产租户范围尚待确认：个人 Microsoft/Outlook 账号、工作/学校账号，或两者都允许。
  - 生产接入需要 Google Cloud OAuth Client、回调地址和 `GOOGLE_CLIENT_SECRET`。
  - 生产接入 Microsoft 登录需要 Microsoft Entra 应用注册、回调地址和 `MICROSOFT_CLIENT_SECRET`。
  - 正式配置生产密钥、外部服务和公网回调前必须再次询问用户并说明风险。

## 下一步建议

1. 先写 Google OAuth 替代邮箱验证码的正式设计规格。
2. 用户批准后再写实施计划。
3. 第一阶段实现本地 Google OAuth 骨架和登录页调整。
4. 第二阶段再处理 Secure Cookie、CSRF、点赞/举报唯一约束和上传安全骨架。
