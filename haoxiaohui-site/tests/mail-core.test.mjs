import assert from "node:assert/strict";
import test from "node:test";
import {
  OUTLOOK_MAIL_ALLOWED_SCOPE,
  assertAllowedMailScopes,
  buildOutlookSendMailRequest,
  buildOutlookTokenRequest,
  createMailAuditRecord,
  renderMailTemplate,
  validateMailRecipient,
} from "../app/mail-core.mjs";

test("renders only whitelisted templates and escapes variables", () => {
  const rendered = renderMailTemplate("review_result", {
    displayName: "<Liam>",
    result: "审核通过",
  });

  assert.equal(rendered.subject, "濠校匯审核结果");
  assert.match(rendered.html, /&lt;Liam&gt;/);
  assert.match(rendered.html, /审核通过/);
  assert.doesNotMatch(rendered.html, /<Liam>/);
  assert.throws(
    () => renderMailTemplate("custom_html", { html: "<script>alert(1)</script>" }),
    /邮件模板不允许/,
  );
});

test("creates audit records without token or secret fields", () => {
  const audit = createMailAuditRecord({
    eventType: "review_result",
    recipient: "Student@Example.COM",
    providerMessageId: "graph-message-id",
    status: "queued",
    now: 12345,
  });

  assert.deepEqual(audit, {
    eventType: "review_result",
    recipient: "student@example.com",
    provider: "microsoft_graph",
    providerMessageId: "graph-message-id",
    status: "queued",
    createdAt: 12345,
  });
  assert.equal("accessToken" in audit, false);
  assert.equal("clientSecret" in audit, false);
});

test("builds a client credentials token request without putting secrets in the URL", () => {
  const request = buildOutlookTokenRequest({
    tenantId: "tenant-123",
    clientId: "client-123",
    clientSecret: "secret-123",
  });

  assert.equal(
    request.url,
    "https://login.microsoftonline.com/tenant-123/oauth2/v2.0/token",
  );
  assert.equal(request.method, "POST");
  assert.equal(request.headers["content-type"], "application/x-www-form-urlencoded");
  assert.equal(request.body.get("grant_type"), "client_credentials");
  assert.equal(request.body.get("client_id"), "client-123");
  assert.equal(request.body.get("client_secret"), "secret-123");
  assert.equal(request.body.get("scope"), OUTLOOK_MAIL_ALLOWED_SCOPE);
  assert.equal(request.url.includes("secret-123"), false);
});

test("builds a Graph sendMail request for a fixed sender and recipient", () => {
  const request = buildOutlookSendMailRequest({
    senderUserId: "sender-user-id",
    accessToken: "access-token",
    to: "student@example.com",
    subject: "审核结果",
    html: "<p>通过</p>",
  });

  assert.equal(
    request.url,
    "https://graph.microsoft.com/v1.0/users/sender-user-id/sendMail",
  );
  assert.equal(request.method, "POST");
  assert.equal(request.headers.authorization, "Bearer access-token");
  assert.equal(request.body.saveToSentItems, true);
  assert.deepEqual(request.body.message.toRecipients, [
    { emailAddress: { address: "student@example.com" } },
  ]);
  assert.equal(request.body.message.subject, "审核结果");
  assert.equal(request.body.message.body.contentType, "HTML");
  assert.equal(request.body.message.body.content, "<p>通过</p>");
});

test("validates recipients and rejects read scopes", () => {
  assert.equal(validateMailRecipient("  Student@Example.COM  "), "student@example.com");
  assert.throws(() => validateMailRecipient("bad-address"), /邮箱地址不合法/);
  assert.throws(() => validateMailRecipient("a".repeat(260) + "@example.com"), /邮箱地址过长/);

  assert.deepEqual(assertAllowedMailScopes(["Mail.Send"]), ["Mail.Send"]);
  assert.throws(() => assertAllowedMailScopes(["Mail.Send", "Mail.Read"]), /禁止申请 Outlook 读取权限/);
  assert.throws(() => assertAllowedMailScopes(["Calendars.Read"]), /禁止申请 Outlook 读取权限/);
});
