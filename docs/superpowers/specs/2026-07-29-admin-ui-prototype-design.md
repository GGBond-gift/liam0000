# P3-B 管理员 UI 原型设计 Spec

日期：2026-07-29

状态：待用户审阅

## 目标

P3-B 只做本地管理员后台 UI 原型，为已经完成的 P3-A 管理员权限和 audit skeleton 提供前端承载面。第一版原型必须保持本地优先，不连接生产 D1，不配置生产密钥，不部署，不 push，不开放公网后台。

本阶段交付两个独立页面：

- `/admin`：管理员概览页。
- `/admin/content`：内容审核队列原型页。

页面可以使用静态原型数据展示后台结构，但不能让前端承担真实权限判断。真实权限边界仍以后端 `/api/admin/*` gate 为准。

## 非目标

- 不做生产部署。
- 不 push。
- 不连接生产 D1。
- 不配置生产 secret。
- 不调用真实 OAuth provider。
- 不开放公网后台。
- 不创建真实管理员角色分配流程。
- 不做管理员 UI 的完整 CRUD。
- 不做真实图片审核或 R2 上传。
- 不做发布、删除、封禁用户、撤销准入资格的真实前端操作。
- 不把后台入口加入普通用户底部导航。
- 不在页面中渲染 email、provider identity、session hash、token、secret。

## 推荐方案

采用“静态管理台原型 + 后端契约提示 + 敏感字段不泄露测试”的方案。

理由：

- 风险最低，不会误把本地后台做成可操作生产后台。
- 可以先统一管理员后台的视觉语言、信息密度和页面结构。
- 可以提前固定页面分离、返回社区、危险动作确认区、空状态和错误状态。
- 不依赖生产 D1 或真实管理员账户，也不会扩大当前 P3-A 后端暴露面。

暂不采用的方案：

- 直接调用 P3-A 写接口：更接近真实流程，但会把前端交互复杂度提前引入 P3-B。
- 先补齐更多管理员 API 再做 UI：后端更完整，但会推迟后台原型验证。
- 在普通页面里嵌入管理员按钮：入口边界容易分散，不符合 P2 的后台集中管理方向。

## 页面结构

### `/admin`

管理员概览页使用工具型布局，不做营销 hero。

页面组成：

- 顶部栏：标题“管理后台”、状态标签“本地原型”、返回 `/wall`。
- 状态条：展示“后台 gate 已由服务端控制”“生产后台未开放”“危险操作需要 reason 和 nonce”。
- 待处理摘要：待审核帖子、最近审计、失败动作、系统检查四个紧凑指标。
- 主要操作入口：进入 `/admin/content`，查看内容审核队列。
- 最近审计预览：展示本地原型 audit 行，字段只含 action、target、reason 摘要、时间。
- 安全边界提示：说明 UI 不替代后端权限检查。

### `/admin/content`

内容审核队列原型页用于承载 P3-A 的 `post.hide` 流程，但 P3-B 不执行真实写操作。

页面组成：

- 顶部栏：标题“内容审核”、返回 `/admin`、返回 `/wall`。
- 筛选条：全部、待审核、已发布、已隐藏。第一版为 UI 状态展示，不做真实查询。
- 审核队列：展示帖子标题、摘要、作者最小展示名、图片数量、状态、创建时间。
- 详情面板：展示选中帖子摘要、图片元数据、状态流转说明。
- 危险操作确认区：展示“隐藏帖子”按钮、reason 输入框、nonce 需求说明。第一版按钮可保持禁用或原型状态，避免误导为真实生产操作。
- 空状态：当无待审内容时显示“暂无待处理内容”，保持页面高度稳定。

## 视觉原则

- 延续当前社区 UI 的色彩 token：`--app-bg`、`--app-surface`、`--app-line`、`--app-primary`、`--app-accent`。
- 管理后台信息密度高于留言墙，但不使用大 hero、不使用装饰图、不使用嵌套卡片。
- 管理后台采用清晰工具布局：顶部栏、指标区、列表区、详情区、操作区。
- 卡片圆角保持 8px 或更小，与当前项目约束一致。
- 桌面端使用两列或三列工作区；移动端折叠为单列并保留顶部导航。
- 普通底部导航不出现在 admin 页面，避免把后台当作社区主流程的一部分。

## 数据与状态

P3-B UI 原型使用本地静态展示数据，字段必须贴近后端最小安全契约：

```ts
type AdminUiPost = {
  id: string
  title: string
  summary: string
  authorDisplayName: string
  imageCount: number
  status: "pending_review" | "published" | "hidden"
  createdAtLabel: string
}

type AdminUiAudit = {
  action: "post.hide"
  targetType: "post"
  targetLabel: string
  reasonSummary: string
  createdAtLabel: string
}
```

禁止出现：

- `providerIdentityHash`
- `provider_identity_hash`
- `sessionIdHash`
- `session_id_hash`
- `accessToken`
- `refreshToken`
- `secret`
- raw session id
- raw provider identity

## 后端连接边界

P3-B 只设计 UI 原型，不新增后端接口。

后续实现真实连接时，仅允许使用 P3-A 已有契约：

- `GET /api/admin/status`
- `POST /api/admin/actions/nonce`
- `POST /api/admin/content/:postId/hide`

后续连接顺序必须是：

1. 页面加载后读取 `/api/admin/status`。
2. `401 login_required` 显示登录要求，不展示后台数据。
3. `403 admin_required` 显示无管理员权限，不展示后台数据。
4. `200` 才展示后台工作区。
5. 危险操作先请求 nonce。
6. 用户填写 reason。
7. 提交危险操作。
8. 后端成功后刷新队列和 audit。

P3-B 第一版不执行第 5-8 步，只把 UI 区域和契约提示固定。

## 错误与空状态

管理员页面必须准备以下前端状态：

- 未登录：显示“需要登录”，提供返回首页或登录入口。
- 非管理员：显示“没有管理员权限”，提供返回留言墙。
- 后台存储不可用：显示“后台存储未就绪”，不暴露内部配置名。
- 无待审核内容：显示空状态。
- 危险操作未满足条件：按钮禁用并提示需要管理员权限、reason 和 nonce。

错误文案不能包含生产密钥名、token、完整 session hash、provider identity 或 D1 连接细节。

## 测试计划

P3-B 实现时需要先写 RED 测试，再写 UI：

- `rendered-html.test.mjs` 增加 `/admin` 渲染测试。
- `rendered-html.test.mjs` 增加 `/admin/content` 渲染测试。
- 验证 `/admin` 包含“管理后台”“本地原型”“内容审核”“最近审计”“返回留言墙”。
- 验证 `/admin/content` 包含“内容审核”“待审核”“隐藏帖子”“reason”“nonce”“返回管理后台”。
- 验证 admin 页面不包含普通 `bottomNav`。
- 验证 admin 页面不泄露 provider identity、session hash、token、secret。
- 验证普通社区页面不新增可见 admin 入口。
- 完成后运行 `npm.cmd test`、`npm.cmd run lint`、`git diff --check`。

## 回滚边界

P3-B 只改本地前端页面、样式、测试、进度记录和 review package。若原型方向不合适，可以直接删除 `/admin`、`/admin/content` 页面和对应 CSS/test，不影响 P3-A 后端权限与 audit skeleton。

生产上线前仍需单独设计：

- 管理员入口可见性。
- 真实审核列表读取接口。
- 真实危险操作确认流程。
- CSRF 和限流。
- 生产 D1 binding。
- 生产后台访问控制和审计保留策略。

## 自审

- 范围只包含本地 admin UI 原型。
- 文档没有引入部署、push、生产 D1、生产 secret 或公网后台。
- 前端不承担真实权限判断。
- 页面结构与 P2 后台设计和 P3-A 后端契约一致。
- 测试计划覆盖页面分离、敏感字段不泄露、普通用户入口不暴露和本地验证。
