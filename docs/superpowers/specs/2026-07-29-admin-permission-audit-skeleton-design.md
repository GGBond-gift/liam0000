# P3-A 管理员权限与 Audit Skeleton 设计 Spec

日期：2026-07-29

状态：待用户审阅

## 目标

P3-A 只设计并准备实现管理员后端 skeleton，不做 admin UI。目标是在本地 D1 / fake repository 中建立可测试的管理员权限边界、审计记录、危险动作 nonce 和 `/api/admin/*` 路由 gate，为后续 P3-B admin UI 原型提供后端契约。

## 非目标

- 不做 UI 实现。
- 不部署。
- 不连接生产 D1。
- 不配置生产 secret。
- 不 push。
- 不开放公网后台或公网管理接口。
- 不创建真实管理员账号分配流程。
- 不实现完整内容审核后台 CRUD。
- 不实现生产级 CSRF / 限流；这些进入 P4。

## 推荐方案

采用“后端权限 gate + 审计 append-only + 单次危险动作 nonce + 一个保守危险动作 skeleton”的方案。

备选方案：

- 只在前端隐藏 `/admin`：开发快，但任何人仍可能直接请求 API，不采用。
- 先做完整 admin UI：容易在权限、audit、nonce 未稳定前扩大攻击面，不采用。
- P3-A 先做发布动作：可以验证流程，但会把内容公开化，首个危险动作选择 `hide` 更保守。

P3-A 推荐先实现 `POST /api/admin/content/:postId/hide` skeleton。它能覆盖管理员权限、nonce、reason、状态转换和 audit 写入，同时不会新增公开发布风险。

## 数据表

### `admin_audit_logs`

用途：记录管理员可写危险动作。P3-A 不把所有只读查看写入 audit，先保证危险写操作必审计。

字段：

- `id`: text primary key。
- `actor_user_id`: text not null，引用 `users.id`。
- `action`: text not null，例如 `post.hide`。
- `target_type`: text not null，例如 `post`。
- `target_id`: text not null。
- `reason`: text not null，长度 3 到 300。
- `metadata_json`: text not null，最小 JSON 字符串，只放非敏感上下文，例如 `{ "previousStatus": "published", "nextStatus": "hidden" }`。
- `created_at`: integer not null，Unix milliseconds。
- `request_id`: text not null。
- `actor_session_hash_prefix`: text nullable，只允许短前缀，长度最多 12，不能存完整 `session_id_hash`。

索引：

- `admin_audit_actor_created_lookup` on `actor_user_id, created_at`。
- `admin_audit_target_lookup` on `target_type, target_id, created_at`。
- `admin_audit_action_created_lookup` on `action, created_at`。

禁止字段：

- raw session id。
- 完整 `session_id_hash`。
- `provider_identity_hash`。
- raw provider identity。
- access token。
- refresh token。
- ID token。
- secret。
- 生产配置值。

### `admin_action_nonces`

用途：管理员危险动作的一次性提交凭据，防重复提交和重放。

字段：

- `id`: text primary key。
- `nonce_hash`: text not null unique。
- `actor_user_id`: text not null，引用 `users.id`。
- `action`: text not null。
- `target_type`: text not null。
- `target_id`: text not null。
- `created_at`: integer not null。
- `expires_at`: integer not null。
- `used_at`: integer nullable。

规则：

- 只存 `nonce_hash`，不存明文 nonce。
- nonce 使用现有 HMAC helper：`createHmacHex({ secret, value })`。
- nonce 必须绑定 actor、action、target_type、target_id。
- 过期 nonce 返回 `action_nonce_expired`。
- 已使用 nonce 返回 `action_nonce_reused`。
- actor/action/target 不匹配返回 `action_nonce_invalid`。
- 成功危险动作必须在同一业务流程内标记 `used_at` 并写入 audit。

## 权限 Helper

新增纯 helper：`requireAdmin(input)`。

输入：

```ts
type RequireAdminInput = {
  session: SessionRecord | null
  user: UserRecord | null
  now: number
}
```

返回：

```ts
type RequireAdminResult =
  | { ok: true; admin: { userId: string; role: "admin" } }
  | { ok: false; status: 401; error: "login_required" }
  | { ok: false; status: 403; error: "admin_required" }
```

判定：

- session 为空、过期或 revoked：`401 login_required`。
- user 为空或 `disabledAt != null`：`401 login_required`。
- user 已登录但 `role !== "admin"`：`403 admin_required`。
- user role 为 `admin`：allowed。

## `/api/admin/*` Route Gate

所有 admin API 按固定顺序执行：

1. 读取本地/生产 gate：当前 P3-A 只允许 `HXH_OAUTH_CALLBACK_ENV=local-persistence`。
2. 读取 D1/fake binding；缺失返回 `503 admin_storage_unavailable`。
3. 读取 `AUTH_SESSION_HASH_SECRET`；缺失返回 `503 admin_storage_unavailable`。
4. 解析 `hxh_session` cookie；缺失返回 `401 login_required`。
5. HMAC 计算 `session_id_hash`。
6. 查询 session。
7. 检查 session active。
8. 查询 user。
9. 调用 `requireAdmin()`。
10. 对危险动作校验 JSON payload、reason、action nonce。
11. 执行业务状态转换。
12. 写入 `admin_audit_logs`。
13. 返回最小安全响应。

禁止返回：

- email。
- `provider_identity_hash`。
- raw provider identity。
- `session_id_hash`。
- raw session id。
- token。
- secret。
- 完整 audit metadata 中的敏感内部字段。

## API 契约

### `GET /api/admin/status`

成功响应：

```json
{
  "ok": true,
  "admin": {
    "allowed": true,
    "role": "admin"
  },
  "counts": {
    "pendingPosts": 0,
    "recentAudit": 0
  }
}
```

失败：

- `401 login_required`
- `403 admin_required`
- `503 admin_storage_unavailable`

### `POST /api/admin/actions/nonce`

用途：为危险动作签发一次性 nonce。P3-A 只服务本地 skeleton，不开放公网。

请求：

```json
{
  "action": "post.hide",
  "targetType": "post",
  "targetId": "post-1"
}
```

成功响应：

```json
{
  "ok": true,
  "actionNonce": "opaque-client-nonce",
  "expiresAt": 1785320100000
}
```

失败：

- `401 login_required`
- `403 admin_required`
- `400 invalid_payload`
- `503 admin_storage_unavailable`

### `POST /api/admin/content/:postId/hide`

请求：

```json
{
  "reason": "违反社区规则",
  "actionNonce": "opaque-client-nonce"
}
```

成功响应：

```json
{
  "ok": true,
  "post": {
    "id": "post-1",
    "status": "hidden"
  }
}
```

失败：

- `401 login_required`
- `403 admin_required`
- `400 invalid_payload`
- `400 invalid_reason`
- `409 action_nonce_invalid`
- `409 action_nonce_expired`
- `409 action_nonce_reused`
- `409 invalid_state_transition`
- `503 admin_storage_unavailable`

## 状态机

P3-A 只实现隐藏动作需要的转换：

- `pending_review` -> `hidden`
- `published` -> `hidden`

禁止：

- `hidden` -> `hidden` 返回 `invalid_state_transition`。
- `deleted` -> `hidden` 返回 `invalid_state_transition`。
- 普通用户触发任何 admin 状态转换。
- 无 nonce、无 reason 或 audit 写入失败时改变帖子状态。

## Repository Contract

新增 `createAdminD1Repository(db)`，只做 D1 读写，不做权限判断。

函数：

```ts
type AdminRepository = {
  countPendingPosts(): Promise<number>
  countRecentAuditLogs(input: { since: number }): Promise<number>
  insertAuditLog(input: AdminAuditLogRecord): Promise<AdminAuditLogRecord>
  insertActionNonce(input: AdminActionNonceRecord): Promise<AdminActionNonceRecord>
  findActionNonceByHash(input: { nonceHash: string }): Promise<AdminActionNonceRecord | null>
  markActionNonceUsed(input: { nonceHash: string; usedAt: number }): Promise<void>
  findPostForAdmin(input: { id: string }): Promise<AdminPostRecord | null>
  updatePostStatus(input: { id: string; status: "hidden"; hiddenAt: number; updatedAt: number }): Promise<void>
}
```

`createAuthD1Repository(db)` 继续负责 session/user 查询，不在 P3-A 中复制身份逻辑。

## 安全边界

- admin API 不依赖前端是否显示入口。
- disabled admin 被视为未登录，返回 `401 login_required`。
- 非管理员已登录用户返回 `403 admin_required`。
- 危险动作必须先校验 nonce 和 reason，再执行业务写入。
- audit 写入失败时，危险动作整体失败。
- nonce 明文只返回给当前管理员一次，不入库。
- P3-A 不配置生产 D1、生产密钥或公网后台。
- 本地 fake/D1 测试不得调用真实 OAuth provider。

## 测试计划

Schema tests：

- `admin_audit_logs` 表存在。
- `admin_action_nonces` 表存在。
- nonce hash unique。
- audit source 不包含 raw session、完整 session hash、provider identity、token、secret 字段。

Helper tests：

- guest 返回 `401 login_required`。
- session revoked/expired 返回 `401 login_required`。
- disabled admin 返回 `401 login_required`。
- 普通 user 返回 `403 admin_required`。
- admin 返回 allowed。

Nonce tests：

- 签发 nonce 只返回明文一次。
- 数据库只保存 `nonce_hash`。
- 重复使用返回 `action_nonce_reused`。
- 过期返回 `action_nonce_expired`。
- actor/action/target 不匹配返回 `action_nonce_invalid`。

Route tests：

- `/api/admin/status` guest 返回 401。
- `/api/admin/status` 普通登录用户返回 403。
- `/api/admin/status` admin 返回 200，响应不泄露敏感字段。
- `POST /api/admin/content/:postId/hide` 普通用户返回 403。
- admin 缺少 reason 返回 400。
- admin 缺少/错误 nonce 返回 409。
- admin 成功隐藏帖子后写 audit。
- audit 写入失败时不改变帖子状态。

Final verification：

- focused admin tests。
- `npm.cmd test`。
- `npm.cmd run lint`。
- `git diff --check`。

## 回滚边界

P3-A 在本地开发和测试内可通过本地 SQLite/D1 reset 回滚。生产前不允许删除 audit 记录；生产回滚策略必须另写迁移/数据保留方案并经用户批准。若 P3-A 后端 skeleton 有问题，优先关闭 `/api/admin/*` 写路由，只保留 fail-closed status route。

## P3-B 连接点

P3-B admin UI 原型只允许调用 P3-A 已定义的最小 API：`GET /api/admin/status`、`POST /api/admin/actions/nonce`、`POST /api/admin/content/:postId/hide`。UI 不承担权限判断，只展示服务端结果。
