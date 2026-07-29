# P2 管理员后台设计 Spec

日期：2026-07-29

状态：待用户审阅

## 目标

P2 只设计管理员后台，不写实现代码。

管理员后台用于让 `admin` 角色在不离开普通社区体验的前提下，处理内容审核、用户治理、准入资格、系统风险和审计记录。P2 的产物是后续 P3 “管理员权限/audit skeleton + admin UI 原型”的正式输入。

## 当前基础

- `users.role` 已有 `user` 和 `admin`。
- 登录/session 已本地持久化，session 只存 hash，不存明文 session id。
- 准入答题已经有 `admission_attempts` 和 `admission_grants`。
- P1 已完成本地发帖持久化：`posts`、`post_images`、`POST /api/posts`、默认 `pending_review`。
- `posts.status` 已包含 `pending_review`、`published`、`hidden`、`deleted`，但管理员审核发布尚未实现。
- 当前没有管理员路由、管理员权限 helper、管理员 audit 表、管理员 UI。

## 非目标

- 不部署。
- 不 push。
- 不连接生产 D1。
- 不配置生产密钥。
- 不调用真实 OAuth provider。
- 不接 R2 上传。
- 不做真实图片处理或真实图片审核。
- 不实现管理员页面代码。
- 不实现管理员 API 代码。
- 不开放公网接口。
- 不做普通用户举报、点赞、收藏、评论、私信、浏览历史。
- 不做生产运营权限分配。

## 推荐方案

推荐采用“单一管理员后台 + 强审计 + 分阶段权限”的方案。

理由：

- 管理员仍然从普通登录进入，减少额外登录面。
- 所有管理员动作统一进入 `/admin`，避免散落在普通页面里。
- 高风险动作先设计确认和审计，不在 P2 直接实现。
- P3 可以只做 skeleton，P4 再补 CSRF、限流和 drift checks。

备选方案：

- 在普通页面内嵌审核按钮：开发快，但权限边界容易分散，不推荐。
- 单独管理员登录系统：隔离强，但现在会引入额外认证复杂度，不适合本阶段。
- 先做完整后台 CRUD：范围过大，容易混入生产权限和审核发布，不适合 P2。

## 管理员入口和页面地图

管理员入口只对 `users.role === "admin"` 的登录用户可见。

普通用户：

- 不显示 `/admin` 入口。
- 直接访问 `/admin` 返回 `404` 或 `403`，P3 实现时二选一并保持一致。

管理员：

- 保留完整普通社区访问能力。
- 在个人主页设置或底部导航的“我的”区域显示小型“管理”入口。
- 管理后台必须提供返回 `/wall` 的入口。

页面地图：

- `/admin`：概览，显示待审核内容、近期风险、系统状态、最近 audit。
- `/admin/content`：帖子审核队列，处理 `pending_review`、`published`、`hidden`、`deleted`。
- `/admin/users`：用户查询、禁用用户、查看用户状态。
- `/admin/admission`：查看和撤销准入资格。
- `/admin/reports`：预留举报队列，P2 只设计，不实现。
- `/admin/audit`：管理员操作日志。
- `/admin/system`：环境和安全状态，只读，生产操作需单独审批。

## 权限模型

角色：

- `user`：普通注册用户。
- `admin`：管理员。

P2 不新增 `owner` 表字段，但设计中保留未来 owner 能力。生产敏感操作不因 `admin` 自动放开。

权限分层：

- 只读权限：
  - 查看待审核帖子。
  - 查看用户最小资料。
  - 查看准入资格状态。
  - 查看 audit。
  - 查看系统只读状态。
- 需要确认的写操作：
  - 发布帖子。
  - 隐藏帖子。
  - 软删除帖子。
  - 禁用用户。
  - 撤销准入资格。
- 生产门控操作：
  - 修改管理员角色。
  - 操作生产 D1。
  - 修改生产 OAuth secret。
  - 部署。
  - 公网接口开放。

生产门控操作必须继续要求用户明确授权，并说明风险。

## 数据表设计

### `admin_audit_logs`

记录所有管理员可见或可写操作。

字段：

- `id`：text primary key。
- `actor_user_id`：管理员用户 id，引用 `users.id`。
- `action`：动作名。
- `target_type`：目标类型，例如 `post`、`user`、`admission_grant`、`system`。
- `target_id`：目标 id。
- `reason`：管理员填写的理由，必填，限制长度。
- `metadata_json`：最小 JSON 字符串，只存非敏感上下文。
- `created_at`：Unix milliseconds。
- `request_id`：本地请求追踪 id。
- `actor_session_hash_prefix`：可选，只存短 hash 前缀用于排查，不存完整 session hash。

禁止字段：

- 不存 raw session id。
- 不存完整 `session_id_hash`。
- 不存 `provider_identity_hash`。
- 不存 OAuth token。
- 不存 secret。
- 不存生产密钥或配置值。

索引：

- `admin_audit_actor_created_lookup` on `actor_user_id, created_at`。
- `admin_audit_target_lookup` on `target_type, target_id, created_at`。
- `admin_audit_action_created_lookup` on `action, created_at`。

### `admin_action_nonces`

用于高风险动作的幂等和防重复提交。

字段：

- `id`：text primary key。
- `nonce_hash`：text unique。
- `actor_user_id`：管理员用户 id。
- `action`：动作名。
- `target_type`：目标类型。
- `target_id`：目标 id。
- `created_at`：Unix milliseconds。
- `expires_at`：Unix milliseconds。
- `used_at`：Unix milliseconds nullable。

规则：

- 同一个 nonce 只能成功使用一次。
- nonce 过期后不能执行动作。
- nonce hash 使用本地 HMAC helper，不存明文 nonce。

## 状态机

### 帖子审核状态

现有 `posts.status`：

- `pending_review`
- `published`
- `hidden`
- `deleted`

允许的管理员转换：

- `pending_review` -> `published`
- `pending_review` -> `hidden`
- `published` -> `hidden`
- `hidden` -> `published`
- `published` -> `deleted`
- `hidden` -> `deleted`

禁止的转换：

- 普通用户不能把帖子变成 `published`。
- `deleted` 不能直接恢复，除非未来单独设计恢复流程。
- 任何状态转换都必须写 audit。

### 用户治理状态

当前使用 `users.disabled_at`。

允许动作：

- active -> disabled：设置 `disabled_at`。
- disabled -> active：P2 只设计，不建议 P3 首批实现。

规则：

- 禁用用户应撤销其当前 active sessions。
- 禁用用户不能创建帖子、不能通过准入、不能互动。
- 禁用动作必须有 reason 和 audit。

### 准入资格状态

现有 `admission_grants.status`：

- `active`
- `revoked`
- `expired`
- `superseded_by_rule_change`

允许动作：

- `active` -> `revoked`

规则：

- 撤销准入必须设置 `revoked_at` 和 `revoked_reason`。
- 撤销准入必须写 audit。
- 撤销准入不删除历史 attempts。
- 用户可重新答题获取新资格，除非用户被禁用。

## API 契约

所有管理员 API 必须经过：

1. session cookie 解析。
2. session hash 查询。
3. session active 检查。
4. user 查询。
5. `user.role === "admin"` 检查。
6. route-specific permission 检查。
7. 写操作的 nonce / confirmation / reason 检查。
8. 业务操作。
9. audit 写入。

### `GET /api/admin/status`

返回管理员最小状态。

成功响应：

```json
{
  "ok": true,
  "admin": {
    "allowed": true,
    "role": "admin"
  },
  "counts": {
    "pendingPosts": 12,
    "recentAudit": 5
  }
}
```

失败：

- `401 login_required`
- `403 admin_required`

禁止返回：

- 邮箱。
- provider identity hash。
- session hash。
- token。
- secret。

### `GET /api/admin/content/pending`

读取待审核帖子。

查询参数：

- `limit`：默认 20，最大 50。
- `cursor`：分页游标。

返回字段：

- post id。
- title。
- body 摘要。
- author display name。
- image count。
- created at。
- status。

禁止返回：

- provider identity hash。
- session hash。
- OAuth 信息。
- 用户邮箱。

### `POST /api/admin/content/:postId/publish`

发布帖子。

请求：

```json
{
  "reason": "符合社区规则",
  "actionNonce": "opaque-client-nonce"
}
```

成功：

```json
{
  "ok": true,
  "post": {
    "id": "post-1",
    "status": "published"
  }
}
```

失败：

- `401 login_required`
- `403 admin_required`
- `400 invalid_payload`
- `409 invalid_state_transition`
- `409 action_nonce_reused`
- `503 admin_storage_unavailable`

同类写操作：

- `POST /api/admin/content/:postId/hide`
- `POST /api/admin/content/:postId/delete`
- `POST /api/admin/users/:userId/disable`
- `POST /api/admin/admission/:grantId/revoke`

## UI 设计原则

管理员后台是操作工具，不做营销式页面。

视觉方向：

- 与当前网站整体风格一致。
- 信息密度比普通社区页更高。
- 避免大 hero、装饰图、过多卡片嵌套。
- 操作按钮必须有明确状态。
- 高风险动作使用确认弹窗或确认面板。

布局：

- 左侧或顶部管理导航。
- 主区域显示列表和详情。
- 右侧可选显示 audit / 操作历史。
- 移动端用顶部 tab + 底部操作区。

关键交互：

- 审核列表支持状态筛选。
- 每个待审核帖子可查看详情、图片元数据、作者最小信息。
- 发布、隐藏、删除必须填写 reason。
- 禁用用户、撤销准入必须二次确认。

## 安全边界

- 管理员 API 不能只依赖前端隐藏入口。
- 每个管理员 API 都必须服务端检查 `users.role`。
- 写操作必须有 audit。
- 写操作必须有 reason。
- 高风险写操作必须有幂等 nonce。
- 管理员响应必须最小化，不泄露认证和 provider 内部字段。
- 生产门控操作继续需要用户显式批准。
- P2 不增加生产开关。
- P2 不接真实生产数据。

## 测试计划

P3 实现时至少需要：

### Schema Tests

- `admin_audit_logs` 表存在。
- `admin_action_nonces` 表存在。
- audit 表没有 token、secret、raw session、provider identity 字段。
- nonce hash unique。

### Permission Helper Tests

- guest 不能访问 admin。
- 普通登录用户不能访问 admin。
- admin 可以访问 admin。
- disabled admin 不能访问 admin。

### State Transition Tests

- `pending_review` 可以发布。
- `published` 可以隐藏。
- `deleted` 不能直接恢复。
- 非法转换返回 `invalid_state_transition`。

### Route Tests

- 管理员 status 最小响应不泄露敏感字段。
- 发布帖子需要 admin。
- 发布帖子需要 reason。
- 发布帖子写 audit。
- 重复 nonce 不能重复执行。
- 禁用用户会撤销 active sessions。
- 撤销准入会写 `revoked_at` 和 `revoked_reason`。

### Full Verification

- focused admin tests。
- `npm.cmd test`。
- `npm.cmd run lint`。
- `git diff --check`。

## 回滚边界

P2 是设计文档，无运行时回滚。

P3/P4 实现后：

- 本地 schema 可以 reset。
- 生产前不允许删除 audit 记录。
- 如果管理员写 API 有问题，优先关闭管理员写 route，保留只读 audit。
- 不回滚用户数据，除非有明确备份和用户批准。

## P3 建议任务切片

1. 管理员 schema 和 migration tests：`admin_audit_logs`、`admin_action_nonces`。
2. 管理员权限 helper：session -> user -> role -> allowed/denied。
3. audit repository：写 audit、查 audit、敏感字段测试。
4. 内容审核 helper：帖子状态转换和 reason 校验。
5. 本地 admin route skeleton：`GET /api/admin/status` 和一个发布/隐藏 route。
6. 最小 admin UI 原型：`/admin`、`/admin/content`、返回 `/wall`。

## 审批门

实现 P3 前需要用户确认：

- 是否先做后端 skeleton，还是先做 admin UI 原型。
- `403` 还是 `404` 用于隐藏非管理员访问。
- P3 是否允许实现发布帖子，还是只做隐藏/撤销等保守动作。

未确认前，不进入实现。
