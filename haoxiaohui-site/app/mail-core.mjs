export const OUTLOOK_MAIL_ALLOWED_SCOPE = "https://graph.microsoft.com/.default";

const FORBIDDEN_MAIL_SCOPES = new Set([
  "Mail.Read",
  "Mail.ReadWrite",
  "Calendars.Read",
  "Contacts.Read",
  "Files.Read",
]);

export function buildOutlookTokenRequest({ tenantId, clientId, clientSecret }) {
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
    scope: OUTLOOK_MAIL_ALLOWED_SCOPE,
  });

  return {
    url: `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body,
  };
}

export function buildOutlookSendMailRequest({
  senderUserId,
  accessToken,
  to,
  subject,
  html,
}) {
  return {
    url: `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(senderUserId)}/sendMail`,
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: {
      message: {
        subject,
        body: {
          contentType: "HTML",
          content: html,
        },
        toRecipients: [
          {
            emailAddress: {
              address: validateMailRecipient(to),
            },
          },
        ],
      },
      saveToSentItems: true,
    },
  };
}

export function validateMailRecipient(email) {
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : "";

  if (normalized.length > 254) {
    throw new Error("邮箱地址过长");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error("邮箱地址不合法");
  }

  return normalized;
}

export function assertAllowedMailScopes(scopes) {
  const requestedScopes = Array.isArray(scopes) ? scopes : [];
  if (requestedScopes.some((scope) => FORBIDDEN_MAIL_SCOPES.has(scope))) {
    throw new Error("禁止申请 Outlook 读取权限");
  }
  return [...requestedScopes];
}

const MAIL_TEMPLATES = {
  review_result: {
    subject: "濠校匯审核结果",
    render: ({ displayName, result }) =>
      `<p>${displayName}，您的审核结果：${result}</p>`,
  },
  security_notice: {
    subject: "濠校匯安全通知",
    render: ({ displayName, notice }) =>
      `<p>${displayName}，安全通知：${notice}</p>`,
  },
  report_result: {
    subject: "濠校匯举报处理结果",
    render: ({ displayName, result }) =>
      `<p>${displayName}，您的举报处理结果：${result}</p>`,
  },
  qualification_notice: {
    subject: "濠校匯资格审核通知",
    render: ({ displayName, result }) =>
      `<p>${displayName}，资格审核通知：${result}</p>`,
  },
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function renderMailTemplate(templateId, variables = {}) {
  if (!Object.hasOwn(MAIL_TEMPLATES, templateId)) {
    throw new Error("邮件模板不允许");
  }
  const template = MAIL_TEMPLATES[templateId];

  const escapedVariables = Object.fromEntries(
    Object.entries(variables).map(([key, value]) => [key, escapeHtml(value)]),
  );

  return {
    subject: template.subject,
    html: template.render(escapedVariables),
  };
}

export function createMailAuditRecord({
  eventType,
  recipient,
  providerMessageId,
  status,
  now = Date.now(),
}) {
  return {
    eventType,
    recipient: validateMailRecipient(recipient),
    provider: "microsoft_graph",
    providerMessageId,
    status,
    createdAt: now,
  };
}

export async function buildOutlookMailTestRouteResponse({
  env = {},
  body = {},
  internalRouteToken,
  fetchToken,
  sendMail,
  now,
}) {
  const requiredEnvValues = [
    env.OUTLOOK_MAIL_TEST_ROUTE_TOKEN,
    env.MICROSOFT_TENANT_ID,
    env.MICROSOFT_MAIL_CLIENT_ID,
    env.MICROSOFT_MAIL_CLIENT_SECRET,
    env.OUTLOOK_SENDER_USER_ID,
  ];

  if (
    env.OUTLOOK_MAIL_TEST_ROUTE_ENV !== "local-development" ||
    env.ENABLE_OUTLOOK_MAIL_TEST_ROUTE !== "true" ||
    internalRouteToken !== env.OUTLOOK_MAIL_TEST_ROUTE_TOKEN ||
    requiredEnvValues.some((value) => typeof value !== "string" || value.length === 0)
  ) {
    return { status: 404, body: "Not found" };
  }

  const rendered = renderMailTemplate(body.templateId, body.variables);
  const accessToken = await fetchToken(
    buildOutlookTokenRequest({
      tenantId: env.MICROSOFT_TENANT_ID,
      clientId: env.MICROSOFT_MAIL_CLIENT_ID,
      clientSecret: env.MICROSOFT_MAIL_CLIENT_SECRET,
    }),
  );
  const providerMessageId = await sendMail(
    buildOutlookSendMailRequest({
      senderUserId: env.OUTLOOK_SENDER_USER_ID,
      accessToken,
      to: body.to,
      subject: rendered.subject,
      html: rendered.html,
    }),
  );

  return {
    status: 202,
    body: {
      audit: createMailAuditRecord({
        eventType: body.templateId,
        recipient: body.to,
        providerMessageId,
        status: "queued",
        now,
      }),
    },
  };
}
