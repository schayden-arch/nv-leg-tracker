// The Apps platform includes no email service, and no free mailer is wired in.
// A daily digest would need an outside provider (for example the account's own
// SMTP credentials in a secret) plus a scheduler calling POST /api/jobs/fetch-news's
// sibling. Nothing here sends mail.
export function dailyDigest(): { enabled: false; reason: string } {
  return {
    enabled: false,
    reason: "No email provider is included with the app platform. A digest needs an SMTP or mail API secret, which is not configured, and an outside scheduler.",
  };
}
