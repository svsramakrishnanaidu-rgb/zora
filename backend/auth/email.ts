import "server-only";
import { log, logError } from "@/backend/platform/log";

export type SendEmailInput = { to: string; subject: string; text: string; html?: string };
export type SendEmailResult = { ok: boolean; skipped?: boolean; error?: string };

/** True when an email provider key and sender address are configured on the server. */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

/** Public site origin for links in emails. Falls back to the request origin. */
export function appOrigin(request?: Request): string {
  const configured = process.env.APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  if (request) return new URL(request.url).origin;
  return "http://127.0.0.1:3000";
}

/**
 * Sends one plain email through an HTTP email API (Resend by default).
 * No email is sent when the provider is not configured, so local development
 * keeps its dev links and production reports the real delivery state.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { ok: false, skipped: true, error: "not_configured" };

  const base = (process.env.EMAIL_API_URL || "https://api.resend.com").replace(/\/$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${base}/emails`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        text: input.text,
        ...(input.html ? { html: input.html } : {}),
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      log("warn", "email_send_failed", { status: response.status, detail: detail.slice(0, 200) });
      return { ok: false, error: `http_${response.status}` };
    }
    log("info", "email_sent", { kind: input.subject.slice(0, 80) });
    return { ok: true };
  } catch (error) {
    logError(error, { area: "email" });
    return { ok: false, error: "network" };
  } finally {
    clearTimeout(timer);
  }
}
