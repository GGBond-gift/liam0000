# OAuth Callback 与本站 Session 设计

- 状态：待用户复核
- 日期：2026-07-27
- 适用目录：`C:\Users\27793\Documents\Codex\cityu 2.0`
- 目标：在现有 Google/Microsoft OAuth start 骨架基础上，补齐 callback、state 校验、本站 session、登录状态查询和退出；本阶段不连接真实 Google/Microsoft token endpoint，不写入生产密钥。

## 1. 已确认范围

用户已确认采用“stubbed token exchange 骨架”。

本阶段包含：

- `GET /api/auth/google/callback`
- `GET /api/auth/microsoft/callback`
- `GET /api/auth/status`
- `POST /api/auth/logout`
- 解析并校验 `hxh_oauth_state` Cookie。
- 校验 callback `state`、`code`、provider。
- 通过依赖注入的 stub token exchange 生成本地认证结果。
- 签发本站自己的 `hxh_session` HttpOnly Cookie。
- session 状态查询返回最小用户资料。
- logout 清理 session Cookie。

本阶段不包含：

- 真实 Google token endpoint 请求。
- 真实 Microsoft token endpoint 请求。
- 生产 `GOOGLE_CLIENT_SECRET` 或 `MICROSOFT_CLIENT_SECRET` 配置。
- refresh token 保存。
- 账号合并和多 provider 绑定。
- 数据库持久化 session。
- 管理员登录/MFA/Passkey。
- 连接 Outlook 邮箱权限。

## 2. 方案对比

### 方案 A：stubbed token exchange 骨架

callback 和 session 完整实现，但 token exchange 作为可注入函数，本地测试使用 stub。

优点：

- 不需要生产密钥。
- 不连接外部认证服务。
- 可以先验证安全边界、Cookie、state、status/logout 流程。
- 后续接真实 token exchange 时改动集中。

缺点：

- 不能完成真实 Google/Microsoft 登录。
- 需要后续再接 provider token 校验。

结论：当前采用。

### 方案 B：直接接真实 token exchange

callback 直接向 Google/Microsoft token endpoint 换 token 并解析 id token。

优点：

- 更快接近生产登录闭环。

缺点：

- 需要生产或准生产密钥、回调地址和外部服务。
- 密钥、回调、租户配置风险更高。
- 当前还没有持久化用户/账号表，容易把真实 token 处理和临时 session 混在一起。

结论：暂不采用。

### 方案 C：只保留 start，不做 callback

继续停留在授权跳转层。

优点：

- 风险最低。

缺点：

- 无法验证 session、logout、status、state 消费这些关键链路。

结论：不再停留。

## 3. 推荐架构

新增 callback/session 相关纯函数到 `auth-core.mjs`，保持 route handler 很薄。

建议文件：

```text
haoxiaohui-site/
  app/
    auth-core.mjs
    api/
      auth/
        google/
          callback/route.ts
        microsoft/
          callback/route.ts
        status/route.ts
        logout/route.ts
  tests/
    auth-core.test.mjs
    rendered-html.test.mjs
```

核心职责：

- `parseOAuthStateCookie(cookieHeader)`：从 Cookie 读取并解析 `hxh_oauth_state`。
- `buildOAuthCallbackResponse(input)`：校验 callback query、state、过期时间，调用注入的 `exchangeCode`，签发 session Cookie。
- `serializeOAuthStateClearCookie()`：callback 后清理一次性 state Cookie。
- `createSessionRecord(profile)`：把 provider 用户资料转换成本站最小 session。
- `parseSessionCookie(cookieHeader)`：读取 `hxh_session`。
- `buildAuthStatusResponse(input)`：返回登录/未登录状态。
- `buildLogoutResponse(input)`：清除 session Cookie。

## 4. 数据流

### 4.1 登录开始

现有 start 路由保持不变：

1. 服务端生成 `hxh_oauth_state`。
2. 写入 HttpOnly `hxh_oauth_state` Cookie。
3. 跳转 Google/Microsoft 授权页。

### 4.2 Callback

1. provider 回跳 `/api/auth/:provider/callback?code=...&state=...`。
2. 服务端读取 `hxh_oauth_state` Cookie。
3. 校验 state 一致且未过期。
4. 校验 `code` 存在。
5. 调用注入的 `exchangeCode`。
6. 本地 stub 返回 `{ provider, providerIdentity, email, displayName }`，后续持久化时只写入 provider identity hash。
7. 服务端签发 `hxh_session` Cookie。
8. 服务端清理 `hxh_oauth_state` Cookie。
9. 跳回 state 中保存的 `returnTo`。

### 4.3 Status

1. `GET /api/auth/status` 读取 `hxh_session`。
2. 无 session 返回 `{ authenticated: false }`。
3. 有 session 返回 `{ authenticated: true, user: { displayName, provider } }`。
4. 不返回邮箱、provider subject、access token、id token。

### 4.4 Logout

1. `POST /api/auth/logout` 清理 `hxh_session`。
2. 返回 `{ ok: true }` 或跳回 `/`。
3. 后续可加 CSRF，本阶段先保持可测试骨架并在计划中留出安全扩展点。

## 5. 安全边界

- `state` 必须一次性、短有效期、HttpOnly Cookie 保存。
- callback 成功或失败后都应清理 OAuth state Cookie。
- `returnTo` 继续使用 `safeReturnTo`，禁止开放跳转。
- session Cookie 使用 `HttpOnly`、`SameSite=Lax`，生产 HTTPS 下使用 `Secure`。
- 浏览器永远不接收 Google/Microsoft access token、refresh token、id token。
- `GET /api/auth/status` 不返回邮箱和 provider subject。
- stub token exchange 只能在本地测试中使用，真实 token exchange 需要单独生产配置确认。
- Microsoft 登录仍只用于身份认证，不申请 Outlook、日历、联系人、OneDrive 或 Graph 读写权限。
- Outlook 发信模块继续与登录 token 分离。

## 6. 错误处理

- 缺少 `code`：返回 400，并清理 state Cookie。
- 缺少 state Cookie：返回 400，并不签发 session。
- state 不匹配：返回 400，并清理 state Cookie。
- state 过期：返回 400，并清理 state Cookie。
- provider 不支持：返回 400。
- stub exchange 失败：返回 502，并清理 state Cookie。
- status 无 session：返回 200 `{ authenticated: false }`，不抛异常。
- logout 无 session：仍返回成功，保证幂等。

## 7. 测试策略

使用 Node test runner，不连接真实 OAuth provider。

测试覆盖：

- callback 成功时校验 state、调用 stub exchange、设置 session Cookie、清理 state Cookie、跳转安全 returnTo。
- callback 缺 code/state mismatch/state expired 时不签发 session。
- callback 失败不会泄露 provider token。
- status 登录/未登录分支。
- logout 清理 session Cookie 且幂等。
- Microsoft callback 不申请 Outlook 相关 scope。
- 渲染 HTML 仍包含 Google/Microsoft 登录入口。

## 8. 验收标准

- `npm.cmd test` 通过。
- `npm.cmd run lint` 通过。
- 新增代码和文档均在 `C:\Users\27793\Documents\Codex\cityu 2.0`。
- 不写生产密钥。
- 不连接真实 Google/Microsoft。
- 不连接 Outlook 邮箱权限。
- `CURRENT_PROGRESS.md` 记录新进展。

## 9. 生产接入前必须再次确认

真实 token exchange 前必须再次询问用户并说明风险，因为它会引入：

- Google/Microsoft Client Secret 管理。
- 生产 callback URL 配置。
- Microsoft tenant 范围选择。
- id token 校验和 JWKS 缓存。
- 用户账号持久化和账号绑定策略。
- session 存储、撤销、过期和审计策略。

## 10. 官方参考

- Google OAuth 2.0 Web Server Applications：https://developers.google.com/identity/protocols/oauth2/web-server
- Microsoft identity platform authorization code flow：https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow
- Microsoft identity platform OpenID Connect scopes：https://learn.microsoft.com/en-us/entra/identity-platform/scopes-oidc
