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
