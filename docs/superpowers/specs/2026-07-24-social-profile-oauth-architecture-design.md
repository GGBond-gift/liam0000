# 濠校匯社交主页与认证架构设计

- 状态：待用户复核
- 日期：2026-07-24
- 适用目录：`C:\Users\27793\Documents\Codex\cityu 2.0`
- 目标：在现有留言墙目标上，吸收 `socialuni` 的模块化社交产品思路，加入 Google OAuth 和 Microsoft 登录、社交主页型个人主页，并明确前后端、安全和分阶段实现边界。

## 1. 背景

濠校匯当前目标是一个答题准入后的公开留言墙。后续需要从演示型 MVP 演进为更完整的社区产品，但仍保持首期范围可控。参考 `socialuni` 的社交软件框架思路，濠校匯应采用模块化领域设计，而不是继续把登录、答题、留言、后台、审核等能力集中在单一页面或单一路由文件中。

本设计不迁移到 `socialuni` 的 Java/Spring Boot/uniapp 技术栈，也不接入它的中心化开放数据接口。濠校匯继续使用 TypeScript、React、Hono、Cloudflare/Sites 方向；借鉴的是领域拆分、用户主页、社区互动、内容治理和后台配置方法。

## 2. 产品范围

### 2.1 首期包含

- Google OAuth 和 Microsoft 登录替代邮箱验证码登录。
- 答题准入保持服务端强制执行。
- 留言墙继续支持文字、Emoji、图片/GIF 元数据预览、点赞、一级回复和举报。
- 新增社交主页型个人主页。
- 新增关注/取消关注、关注数、粉丝数。
- 个人主页展示用户公开资料和公开内容流。
- 资料编辑支持头像、昵称、简介、背景图。
- 管理后台逐步覆盖用户、内容、举报、审核和审计。

### 2.2 首期不包含

- 私信、IM、群聊、实时语音视频。
- 充值、广告、商业化结算。
- 复杂推荐算法。
- 多级嵌套回复。
- 访客记录。
- 拉黑和隐藏功能，放入第二阶段。

## 3. 模块化领域

### 3.1 `auth`

负责 Google OAuth、Microsoft 登录、本站会话、退出、当前用户状态。

核心接口：

- `GET /api/auth/google/start`
- `GET /api/auth/google/callback`
- `GET /api/auth/microsoft/start`
- `GET /api/auth/microsoft/callback`
- `POST /api/auth/logout`
- `GET /api/auth/status`

设计要求：

- 使用 OAuth Web Server 授权码流程。
- `state` 必须由服务端生成，强随机、短有效期、一次性使用。
- Google 和 Microsoft token 只在服务端处理。
- 浏览器只保存本站自己的 HttpOnly session Cookie。
- scope 使用最小权限：`openid email profile`。
- `GOOGLE_CLIENT_SECRET` 只能放服务端环境变量或平台密钥，不进前端、不进 Git。
- `MICROSOFT_CLIENT_SECRET` 只能放服务端环境变量或平台密钥，不进前端、不进 Git。
- Microsoft 登录只用于身份认证，不申请 Outlook 邮件、日历、联系人或 OneDrive 读写权限。
- Microsoft 租户范围生产前必须确认：`consumers` 仅个人 Microsoft/Outlook 账号，`organizations` 仅工作或学校账号，`common` 同时允许个人和组织账号。

### 3.2 `access`

负责答题准入、资格签发、资格查询、资格撤销。

要求：

- 前端永远不能签发资格。
- 答题判分只在服务端完成。
- 游客资格与登录用户资格分开建模。
- 后续支持管理员撤销资格。

### 3.3 `community`

负责留言、一级回复、点赞、最新/热门排序和内容流。

要求：

- 点赞按主体唯一约束：`subject_id + message_id + reaction_type`。
- 回复只能一级。
- 内容状态至少支持：`pending`、`published`、`review`、`rejected`、`hidden`、`deleted`。
- 列表使用游标分页。

### 3.4 `profile`

负责社交主页资料。

字段：

- `profile_id`
- `profile_slug`
- `display_name`
- `bio`
- `avatar_asset_id`
- `cover_asset_id`
- `created_at`
- `updated_at`
- `status`

公开主页路由：

- `/me`
- `/u/:profileSlug`
- `/settings/profile`

主页展示：

- 头像
- 昵称
- 简介
- 背景图
- 发帖数
- 获赞数
- 被回复数
- 关注数
- 粉丝数
- 用户公开内容流

隐私要求：

- Google 邮箱不公开。
- 内部认证 ID 不公开。
- 公开链接使用 `profile_slug` 或短公开 ID。
- 被封禁用户主页降级展示或隐藏。

### 3.5 `follow`

负责关注、取消关注、粉丝列表、关注列表。

核心约束：

- `follower_profile_id + following_profile_id` 唯一。
- 用户不能关注自己。
- 关注/取消关注需要登录。
- 关注操作需要速率限制。

接口：

- `POST /api/profiles/:profileSlug/follow`
- `DELETE /api/profiles/:profileSlug/follow`
- `GET /api/profiles/:profileSlug/followers`
- `GET /api/profiles/:profileSlug/following`

### 3.6 `media`

负责头像、背景图、留言图片/GIF。

要求：

- 前端只做体验校验。
- 后端重新校验真实 MIME、大小、扩展名、像素数量。
- 文件名不可信，服务端生成对象 key。
- 审核通过前不公开读取。
- 头像和背景图也必须走审核链路。

### 3.7 `moderation`

负责文本、图片、资料和媒体审核。

覆盖：

- 留言正文。
- 回复正文。
- 昵称。
- 简介。
- 头像。
- 背景图。
- 留言附件。

规则：

- 命中严重违规直接拒绝。
- 不确定内容进入人工复核。
- 审核服务异常时不自动放行。

### 3.8 `report`

负责举报、处理、申诉。

要求：

- 同一主体对同一目标不能重复刷举报。
- 举报原因使用固定枚举，支持补充说明。
- 管理员处理记录进入审计日志。

### 3.9 `admin`

负责题库、内容审核、用户资料、举报处理、资格撤销、配置和审计日志。

管理员安全模型：

- 首期仍可保留本地开发管理员入口，但不得作为生产方案。
- 正式方案使用 owner、Passkey、MFA、管理员网络授权和审计日志。
- 高风险操作要求近期再验证。

### 3.10 `settings`

负责站点配置。

可配置项：

- 首页 tabs。
- 是否禁止联系方式。
- 是否禁止二维码。
- 是否启用个人主页背景图。
- 是否启用关注。
- 审核阈值。
- 上传限制。

## 4. 前端架构

前端目录建议：

```text
src/
  app/
    routes.ts
    AppShell.tsx
  features/
    auth/
    quiz/
    wall/
    profile/
    follow/
    admin/
  shared/
    api/
    ui/
    hooks/
    types/
```

原则：

- 页面组件只负责流程和布局。
- API 调用集中在 `shared/api`。
- 用户资料、关注、留言墙不共享内部状态结构，通过清晰接口通信。
- 避免继续扩大单个 `App.tsx`。

## 4.1 Foundation 启发的界面与文案准则

参考 Foundation for Sites 的定位，濠校匯前端应支持从快速原型平滑进入生产，并在不同设备上保持可用。Foundation 强调响应式网格、可定制组件、常用 JavaScript 插件和可访问性支持；濠校匯不直接引入 Foundation 作为依赖，但吸收其设计原则。

### 响应式布局文案

页面文案必须适合小屏幕阅读，避免依赖桌面宽度才能理解。导航、登录、答题、个人主页和留言墙都应使用短标签：

- `登录`
- `答题`
- `留言墙`
- `我的主页`
- `关注`
- `粉丝`
- `设置`
- `后台`

桌面端可以使用双栏或三栏信息结构，移动端必须退化为单列。文案不能写成“右侧查看规则”或“点击左边按钮”这类方向依赖表达；应改为“查看社区规则”“发布留言”“编辑资料”。

### 表单文案

Foundation 的表单思想是标准控件加清晰网格。濠校匯所有表单文案遵循：

- 每个输入都有明确标签，不能只依赖 placeholder。
- 按钮使用动作动词，例如 `使用 Google 登录`、`保存资料`、`发布留言`、`关注`、`取消关注`。
- 错误提示说明原因和下一步，例如 `登录已过期，请重新使用 Google 登录。`
- 审核状态用用户能理解的短语，例如 `资料审核中`、`头像未通过审核`、`留言已隐藏`。

### 可访问性文案

Foundation 文档强调正确 HTML 结构、标签、图片 `alt`、不要只依赖颜色、键盘可用性和足够对比度。濠校匯文案和组件必须满足：

- 图标按钮必须有可读名称。
- 头像、背景图、留言图片必须有合适 `alt` 或标记为装饰图。
- 状态不能只靠颜色表达，必须有文字，例如 `已关注`、`待审核`、`未准入`。
- 表单错误与成功状态必须出现在控件附近。
- 键盘焦点文案和顺序应支持不使用鼠标完成登录、答题、发帖、关注和举报。

### 组件命名文案

文案和组件名称保持一致，减少用户学习成本：

- 内容项统一叫 `留言`，不混用“帖子”“动态”。
- 一级回复统一叫 `回复`，不叫“评论”。
- 用户主页统一叫 `主页`，自己的页面叫 `我的主页`。
- 管理端操作统一叫 `审核通过`、`隐藏`、`恢复`、`删除`、`撤销资格`。

### 引用来源

- Foundation Sites 仓库：https://github.com/foundation/foundation-sites
- Foundation 文档首页：https://get.foundation/sites/docs/
- Foundation Accessibility：https://get.foundation/sites/docs/accessibility.html
- Foundation XY Grid：https://get.foundation/sites/docs/xy-grid.html
- Foundation Forms：https://get.foundation/sites/docs/forms.html

## 4.2 Web Development Resources 启发的资源与质量门禁

参考 `markodenic/web-development-resources`，濠校匯不把外部资源清单当作依赖清单，而是把它转化为前端、内容、安全和上线前的检查框架。该仓库覆盖托管、学习平台、图片、视频、插画、图标、字体、配色、UI 灵感、可访问性工具、文档、动画、图表、浏览器扩展、网站优化工具、模板、组件库和可持续性等类别；濠校匯应把这些类别映射成项目内可执行的工程准则。

### 资源选型原则

- 只引入能直接服务首期目标的资源，避免为了“资源丰富”增加依赖面。
- 图片、图标、字体、插画和动效资源必须确认授权、体积、可替代方案和本地降级策略。
- UI 组件库只作为参考，不在首期同时混用多个组件体系。
- 在线工具产出的 CSS、图标、模板或配置必须经过代码审查后再进入仓库。
- 第三方脚本默认不直接嵌入页面；确需使用时必须评估隐私、性能、CSP 和供应链风险。

### 前端质量门禁

每个主要页面在进入实现验收前，应按以下维度检查：

- 响应式：移动端、平板和桌面均能完成登录、答题、发帖、查看主页、关注和举报。
- 可访问性：表单标签、按钮可读名称、键盘焦点、图片 `alt`、颜色对比和错误提示完整。
- 性能：首屏资源体积可控，头像和背景图使用压缩与尺寸限制，非关键动效延迟加载。
- SEO 和分享：公开主页应有稳定标题、描述和规范链接；私密信息不得进入 meta。
- 浏览器兼容：至少覆盖 Chromium 系浏览器和移动端 WebView 的核心流程。
- 文案一致：遵循本设计的 `留言`、`回复`、`主页`、`关注` 等统一命名。

### 后端与安全质量门禁

资源清单类项目容易引入大量外链和内容输入，濠校匯必须反向收紧服务端边界：

- 所有外部 URL 只作为文本数据保存，不自动抓取、不自动嵌入、不绕过审核。
- 用户提交的链接、图片、昵称、简介和留言必须进入统一校验与审核流程。
- 管理端添加资源、审核内容或修改配置必须写入审计日志。
- 外链展示必须加 `rel="noopener noreferrer"`，新窗口打开不允许获得 opener。
- Markdown 或富文本若后续启用，必须服务端白名单清洗；不能信任前端预览结果。
- 资源健康检查、链接探测或截图服务如需上线，必须先询问用户，因为它可能产生网络请求、费用、隐私和滥用风险。

### 工程流程借鉴

该仓库使用脚本从 Markdown 生成页面，并用链接检查脚本识别跳转和失效链接。濠校匯可借鉴流程，不照搬实现：

- 文案和资源清单优先写成结构化 Markdown 或配置，再由前端渲染。
- 对公开链接建立定期人工或脚本检查流程，但生产网络探测需用户批准。
- 对用户可见资源建立“来源、用途、授权、体积、审核状态”记录。
- 对外部资源新增采用单项变更、短说明、人工复核，避免批量低质量导入。

### 引用来源

- Web Development Resources 仓库：https://github.com/markodenic/web-development-resources
- 资源清单：https://github.com/markodenic/web-development-resources/blob/main/list/README.md
- 构建脚本：https://github.com/markodenic/web-development-resources/blob/main/scripts/build-list.js
- 链接检查脚本：https://github.com/markodenic/web-development-resources/blob/main/scripts/check-redirects.js
- 贡献准则：https://github.com/markodenic/web-development-resources/blob/main/CONTRIBUTING.md

## 5. 后端架构

后端目录建议：

```text
src/
  app.ts
  modules/
    auth/
    access/
    community/
    profile/
    follow/
    media/
    moderation/
    report/
    admin/
    settings/
  shared/
    http/
    security/
    repositories/
    errors/
```

原则：

- 路由层只做输入输出。
- 业务规则进入 service。
- 数据访问走 repository interface。
- 本地开发可使用 `LocalRepository`。
- 生产部署使用 `ProductionRepository`，对接持久化数据库。

## 6. 安全设计

### 6.1 Google OAuth 和 Microsoft 登录

- 使用授权码流程。
- `state` 绑定登录意图、会话和随机数。
- callback 校验 `state` 后再换 token。
- 只请求 `openid email profile`。
- 不把 access token、refresh token、id token 暴露给前端。
- Microsoft 登录走 Microsoft identity platform v2.0 授权码流程。
- Microsoft 授权请求建议使用 PKCE；如果后端作为 confidential web app 使用 client secret，secret 只能保存在服务端。
- Microsoft `email` claim 可能不存在，服务端必须支持用稳定 provider subject 建立账号，邮箱只作为可选资料。
- `users` 必须记录 `provider`、`provider_identity_hash`、`display_name`、`avatar_url`、`role`、`created_at`、`updated_at`，并设置 `provider + provider_identity_hash` 唯一约束；不保存 raw provider identity。
- 同一用户后续绑定 Google 和 Microsoft 时，必须走已登录状态下的账号绑定流程，不能只靠邮箱自动合并。
- Microsoft Graph 邮件、日历、联系人、文件权限不进入首期登录范围；若后续需要 Outlook 邮箱或日历功能，必须单独设计、单独授权、单独询问用户风险。

官方参考：

- Microsoft identity platform authorization code flow：https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow
- Microsoft identity platform OpenID Connect scopes：https://learn.microsoft.com/en-us/entra/identity-platform/scopes-oidc
- Microsoft Graph user resource：https://learn.microsoft.com/en-us/graph/api/resources/user?view=graph-rest-1.0

### 6.2 Cookie 和 CSRF

- 本地开发可使用非 Secure Cookie。
- 生产环境必须启用 `HttpOnly`、`Secure`、`SameSite=Lax` 或更严格策略。
- 所有写请求加入 CSRF token 或 Origin/Referer 校验。
- 管理员写操作加入幂等键。

### 6.3 业务防刷

- 登录、关注、点赞、举报、发帖、回复、上传均需要限流。
- 点赞、举报、关注使用数据库唯一约束，不能只依赖前端状态。

### 6.4 内容安全

- 用户输入禁止直接渲染 HTML。
- 昵称、简介、正文长度限制。
- 联系方式、二维码、敏感词进入审核或拒绝。
- 头像和背景图必须审核。

## 7. 数据模型草案

核心表：

- `users`
- `profiles`
- `auth_accounts`
- `access_qualifications`
- `quiz_attempts`
- `quiz_instances`
- `messages`
- `replies`
- `reactions`
- `follows`
- `media_assets`
- `moderation_jobs`
- `moderation_decisions`
- `reports`
- `admin_audit_logs`
- `site_settings`

关键约束：

- `profiles.profile_slug` 唯一。
- `follows(follower_profile_id, following_profile_id)` 唯一。
- `reactions(subject_id, message_id, reaction_type)` 唯一。
- `reports(subject_id, target_type, target_id)` 可按策略限制唯一或限频。

## 8. 分阶段实施

### 第一阶段

- 设计文档和实施计划。
- 新项目代码统一写入 `C:\Users\27793\Documents\Codex\cityu 2.0`。
- 建立模块化目录。
- Google OAuth 本地骨架。
- Microsoft 登录本地骨架。
- 登录页替换为 `使用 Google 登录` 和 `使用 Microsoft 登录` 双入口。
- 个人主页基础页：资料、数据、用户内容流。
- 关注/取消关注和计数。

### 第二阶段

- 头像和背景图上传审核。
- 粉丝/关注列表页。
- Secure Cookie、CSRF、幂等键。
- 点赞/举报/关注唯一约束。
- 管理后台用户页和举报页。

### 第三阶段

- 拉黑、隐藏、隐私设置。
- 主页动态聚合。
- 更完整的审核后台。
- owner、Passkey、MFA、管理员网络授权。

## 9. 验收标准

- Google OAuth 本地流程可以完成登录并创建本站 session。
- Microsoft 登录本地流程可以完成登录并创建本站 session。
- 邮箱验证码入口不再作为主登录入口。
- 未登录用户不能关注、编辑资料或发布内容。
- `/me` 显示当前用户主页。
- `/u/:profileSlug` 显示公开主页。
- 关注关系防重复。
- 用户邮箱不在公开 API 响应中出现。
- 头像、背景图、简介和昵称有审核入口或审核状态。
- 所有新增代码和文档都位于 `C:\Users\27793\Documents\Codex\cityu 2.0`。

## 10. 待用户确认

- 是否完全删除邮箱验证码代码，还是先隐藏入口并保留回滚备用。
- Google 在部分网络不可用的风险是否接受。
- Microsoft 登录生产租户范围：只允许个人 Outlook/Microsoft 账号、只允许工作/学校账号，还是两者都允许。
- 个人主页是否允许公开展示关注/粉丝列表。
- 头像和背景图是否第一阶段就启用，还是第二阶段启用。
