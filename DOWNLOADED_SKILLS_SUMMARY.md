# Downloaded Skills Summary

更新时间：2026-07-28

本文档总结当前用户级下载并安装在 `C:\Users\27793\.codex\skills` 下的 Codex skills。范围不包含系统内置 skills、插件自带 skills、`C:\Users\27793\.agents\skills` 下的长期本地 skills，也不包含 `superpowers` 技能本体。

## 当前保留的下载 Skills

| Skill | 来源类型 | 主要用途 | 对本网站的价值 | 使用时机 |
| --- | --- | --- | --- | --- |
| `cloudflare-deploy` | OpenAI curated | Cloudflare Workers、Pages、存储、AI、网络、安全、IaC 的部署入口和产品选择 | 中高。适合 Cloudflare 方向的发布、托管、资源选择和部署前检查 | 用户要求部署、托管、发布、设置 Cloudflare 项目时 |
| `frontend-component-decision-trees` | 第三方 GitHub：`danmestas/agent-skills` | 表单、通知、错误、加载、按钮、截断、onboarding 等 UI 组件决策树 | 高。补足“应该用哪个组件/交互模式”的决策依据 | 选择 UI 控件、设计组件规则、处理表单/提示/错误/加载/溢出时 |
| `playwright` | OpenAI curated | 通过终端 CLI 驱动真实浏览器，做导航、点击、表单、截图、UI 流程调试 | 高。适合本地页面验证、流程检查和截图证据 | 需要浏览器自动化、页面截图、UI 流程调试时 |
| `playwright-interactive` | OpenAI curated | 通过持久 Playwright 会话做快速迭代式 UI 调试和视觉 QA | 中高。适合长时间页面调试，但依赖 `js_repl` 能力 | 需要持续调试本地 Web/Electron、反复检查交互和视觉状态时 |
| `screenshot` | OpenAI curated | 操作系统级截图，支持全屏、窗口、区域截图 | 中。浏览器专用截图不可用时可兜底；也适合桌面 App 截图 | 用户明确要求系统截图，或工具专用截图能力不可用时 |
| `security-best-practices` | OpenAI curated | JavaScript/TypeScript、Python、Go 等项目安全最佳实践审查和建议 | 高。适合 OAuth、API、Cookie、输入校验、上传等安全工作 | 用户明确要求安全最佳实践、安全审查、安全报告或安全默认实现时 |
| `security-threat-model` | OpenAI curated | 基于仓库证据做威胁建模，枚举信任边界、资产、攻击路径和缓解措施 | 高。适合网站进入生产化前做 AppSec 级风险梳理 | 用户明确要求 threat model、威胁建模、攻击路径或 AppSec 分析时 |
| `sentry` | OpenAI curated | 通过 Sentry CLI 只读查询生产问题、事件、错误健康状态 | 中。只有接入 Sentry 后价值高；当前更偏未来生产监控 | 用户要求查看 Sentry issues/events、生产错误或 Sentry 健康数据时 |
| `visual-verdict` | 第三方 GitHub：`vibeeval/vibecosystem` | 基于截图的前端视觉验收，按布局、字体、颜色、响应式、交互、内容打分 | 高。适合 `/wall`、`/messages`、`/me` 等页面视觉打磨 | UI 实现后、CSS 改动后、对照设计稿/截图做视觉 QA 时 |

## 推荐使用分组

### 网站构建与发布

- `cloudflare-deploy`
- 已预置但不在本文下载列表中的相关 skills：`sites:sites-building`、`sites:sites-hosting`、`cloudflare`、`wrangler`、`workers-best-practices`

用途：搭建、构建、部署、选择 Cloudflare 产品、检查 Worker/Pages 配置。

注意：根据项目备忘录，正式部署、公开链接、生产密钥、生产外部服务连接、推送代码等操作必须先询问用户并说明风险。

### UI 设计与视觉验收

- `frontend-component-decision-trees`
- `visual-verdict`
- `playwright`
- `playwright-interactive`
- `screenshot`
- 已预置但不在本文下载列表中的相关 skill：`frontend-design`

用途：组件选型、页面交互选择、视觉验收、截图对比、本地页面检查、响应式检查。

推荐组合：

1. 做新 UI 或改视觉方向：先用 `frontend-design`。
2. 需要决定组件/交互模式：用 `frontend-component-decision-trees`。
3. 实现后需要浏览器验证：用 `playwright` 或 `playwright-interactive`。
4. 需要给出视觉质量判定：用 `visual-verdict`。
5. 浏览器工具截图不可用或用户要系统截图：用 `screenshot`。

### 安全与生产化

- `security-best-practices`
- `security-threat-model`
- `sentry`
- 已预置但不在本文下载列表中的相关 skills：`workers-best-practices`、`turnstile-spin`、`cloudflare-email-service`

用途：安全默认实现、安全审查、生产前威胁建模、生产错误观测。

推荐组合：

1. 写认证、API、Cookie、上传、表单等敏感功能：按 `security-best-practices` 的框架检查。
2. 上线前做整体风险梳理：用 `security-threat-model`。
3. 接入 Sentry 后排查生产错误：用 `sentry`。

## 已移除的历史下载 Skill

| Skill | 状态 | 移除原因 |
| --- | --- | --- |
| `using-tuist-generated-projects` | 已移除 | 面向 Tuist 生成的 Xcode/iOS/macOS 工程，不适合当前 Vinext/Sites 网站项目。 |

## 当前不建议再额外安装的候选

| 候选 | 原因 |
| --- | --- |
| `better-auth` | 只有当项目明确改用 Better Auth 替换当前 OAuth skeleton 时才有价值；现在会干扰现有路线。 |
| `web-performance-optimization` | 与已可用的 `web-perf` 重叠；性能实施阶段可再评估。 |
| `api-security-hardening` | 与 `security-best-practices`、`workers-best-practices` 重叠。 |
| `software-frontend` / `senior-frontend` / `frontend-design-principles` | 与现有 `frontend-design` 和本项目设计规则重叠，且部分带固定框架假设。 |

## 后续使用原则

1. 每次在本项目工作前，先读取 `AGENTS.md` 和适用的 `superpowers` skill。
2. 只有任务触发某个 skill 时才加载它，不把所有 skills 一次性塞进上下文。
3. 涉及 UI 组件决策时，优先用 `frontend-component-decision-trees` 的对应 reference 文件。
4. 涉及视觉验收时，优先用 `visual-verdict` 的评分结构，并结合浏览器截图证据。
5. 涉及安全、生产化、部署或公网影响时，严格遵守项目备忘录：先询问用户并说明风险。
6. 保持 skills 精简：不安装与当前网站方向明显无关、重复或会改变技术路线的第三方 skill。
