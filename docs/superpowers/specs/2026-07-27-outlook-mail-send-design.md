# Outlook 邮箱发信接入设计

- 状态：待用户复核
- 日期：2026-07-27
- 适用目录：`C:\Users\27793\Documents\Codex\cityu 2.0`
- 目标：接入 Outlook 邮箱发信能力，用于濠校匯网站通知；首期不读取用户邮箱、不读取日历、不读取联系人、不读取 OneDrive。

## 1. 已确认范围

用户已确认接入 Outlook 邮箱。经风险拆分，本设计首期只做“网站通过 Outlook/Microsoft Graph 发送通知邮件”，不做邮箱读取。

首期用途：

- 审核结果通知。
- 账号安全提醒。
- 留言、举报、资格状态相关通知。
- 管理员触发的少量运营通知。

首期不包含：

- 读取用户收件箱。
- 读取邮件正文、附件、联系人。
- 读取或写入 Outlook 日历。
- 使用用户个人邮箱代发任意内容。
- 批量营销邮件。

## 2. 方案对比

### 方案 A：Microsoft Graph `sendMail` 应用发信

网站注册一个 Microsoft Entra 应用，通过服务端凭据获取应用 token，再调用 Microsoft Graph `sendMail` 从指定站点邮箱发送通知。

优点：

- 不需要每个普通用户授权 Outlook 邮箱权限。
- 权限边界清晰：网站只拥有发信能力，不读用户邮箱。
- 适合审核通知、安全提醒等站点级邮件。

缺点：

- 需要配置 Microsoft Entra 应用、生产密钥和发信邮箱。
- 需要管理员同意 `Mail.Send` 权限。
- 发信滥用风险必须通过模板、限流和审计控制。

结论：推荐首期采用。

### 方案 B：每个用户 delegated Outlook 授权发信

用户登录后授权网站代表自己发邮件。

优点：

- 发件人是用户本人。

缺点：

- 对普通社区网站没有必要。
- 用户会看到敏感的邮箱授权提示。
- 滥用和合规风险更高。

结论：不适合首期。

### 方案 C：第三方邮件服务

使用 SendGrid、Mailgun、Resend 等邮件服务发站点通知。

优点：

- 发信产品能力成熟。
- 模板、退信、投递统计更完整。

缺点：

- 用户明确要求接入 Outlook。
- 会新增第三方供应商、费用和隐私边界。

结论：可作为未来备选，不作为当前方案。

## 3. 推荐设计

首期采用方案 A：Microsoft Graph `sendMail` 应用发信。

关键边界：

- OAuth 登录仍只使用 `openid email profile`。
- Outlook 发信使用独立的服务端 Graph 凭据，不混入普通登录 token。
- Graph 权限首期只申请发信能力，禁止 `Mail.Read`、`Calendars.Read`、`Contacts.Read`、`Files.Read`。
- 所有邮件内容必须来自服务端模板，用户输入只能作为经过清洗的变量进入模板。
- 发信操作必须写审计日志。

## 4. 模块设计

新增 `mail` 模块，职责单一：接收站内事件，渲染白名单模板，调用 Microsoft Graph 发邮件，记录投递结果。

建议结构：

```text
haoxiaohui-site/
  app/
    mail-core.mjs
    api/
      internal/
        mail/
          send-test/route.ts
  tests/
    mail-core.test.mjs
```

首期核心接口：

- `buildOutlookTokenRequest(config)`：生成 client credentials token 请求。
- `buildOutlookSendMailRequest(input)`：生成 Graph `sendMail` 请求。
- `renderMailTemplate(templateId, variables)`：只允许白名单模板。
- `validateMailRecipient(email)`：限制收件人格式和长度。
- `createMailAuditRecord(input)`：生成审计记录。

生产环境变量：

- `MICROSOFT_TENANT_ID`
- `MICROSOFT_MAIL_CLIENT_ID`
- `MICROSOFT_MAIL_CLIENT_SECRET`
- `OUTLOOK_SENDER_USER_ID`
- `OUTLOOK_SENDER_ADDRESS`

这些变量只能进入服务端运行环境或平台密钥，不进入 Git，不进入前端 bundle。

## 5. 数据流

1. 站内事件产生通知请求，例如留言审核通过。
2. 服务端选择固定模板，例如 `message_approved`。
3. 服务端校验收件人邮箱、模板 ID 和变量长度。
4. 服务端用 `MICROSOFT_MAIL_CLIENT_SECRET` 换取 Graph access token。
5. 服务端调用 `/users/{sender}/sendMail`。
6. 成功或失败都写入审计日志。
7. 对用户只展示通用结果，不暴露 Microsoft token、请求细节或内部错误。

## 6. 安全设计

### 6.1 权限最小化

- 登录权限和发信权限分离。
- 普通登录不申请 Outlook 邮箱读取权限。
- 发信应用不读取邮件。
- 不申请 `Mail.Read`、`Mail.ReadWrite`、`Calendars.Read`、`Calendars.ReadWrite`、`Contacts.Read`、`Files.Read`。

### 6.2 模板白名单

首期只允许这些模板：

- `review_result`
- `security_notice`
- `report_result`
- `qualification_notice`

模板必须由代码维护，不能从用户输入直接生成 HTML。

### 6.3 限流与审计

- 单用户通知限流。
- 单模板限流。
- 全站每日发信上限。
- 管理员手动触发邮件必须写入 `admin_audit_logs`。
- 审计记录不保存 access token，不保存 client secret。

### 6.4 错误处理

- Microsoft token 获取失败：记录 `token_request_failed`，返回通用失败。
- Graph 发信失败：记录 `send_mail_failed` 和状态码，不记录敏感响应体。
- 收件人不合法：拒绝请求，不调用 Microsoft。
- 模板不存在：拒绝请求，不调用 Microsoft。
- 限流命中：拒绝请求，写入安全事件。

## 7. 测试策略

首期先做本地骨架，不连接真实 Microsoft Graph。

测试覆盖：

- 生成 token 请求时不会把 secret 放进 URL。
- 生成 `sendMail` 请求时只使用指定 sender。
- 模板 ID 必须来自白名单。
- 邮件正文会转义用户变量。
- 非法邮箱被拒绝。
- 权限清单不包含读取邮箱、日历、联系人、OneDrive 的 scope。
- 审计记录不包含 token 或 secret。

## 8. 验收标准

- 设计文档已保存到项目目录。
- 实现阶段新增测试先失败后通过。
- 本地实现不需要真实 Microsoft secret。
- 生产配置前必须再次询问用户并说明风险。
- 登录仍保持 `openid email profile`。
- Outlook 发信模块只做发送，不读取邮箱。
- `CURRENT_PROGRESS.md` 记录每次新进展。

## 9. 生产接入前必须再次确认

正式配置 Microsoft Entra、Graph 权限、生产密钥和真实发信邮箱前，需要用户再次确认，因为这些操作会引入：

- 生产密钥泄露风险。
- 邮件滥发和账号信誉风险。
- Microsoft 租户权限授权风险。
- 费用、速率限制或账号风控风险。
- 用户通知内容合规风险。

## 10. 官方参考

- Microsoft Graph `user: sendMail`：https://learn.microsoft.com/en-us/graph/api/user-sendmail
- Microsoft Graph permissions reference：https://learn.microsoft.com/en-us/graph/permissions-reference
- Microsoft identity platform permissions and consent：https://learn.microsoft.com/en-us/entra/identity-platform/permissions-consent-overview
- Microsoft identity platform client credentials flow：https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-client-creds-grant-flow
