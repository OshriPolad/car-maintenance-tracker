import { Injectable } from "@nestjs/common";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const REQUEST_TIMEOUT_MS = 10_000;
/** Resend's shared test sender. It delivers only to the Resend account's own address. */
export const DEFAULT_FROM = "Car Maintenance Tracker <onboarding@resend.dev>";

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type SendResult =
  | { ok: true }
  /** `reason` is a short machine-readable code. It never holds an address or the email body. */
  | { ok: false; retryable: boolean; reason: string };

/**
 * Sends one email through Resend's HTTP API (no SDK, one dependency less).
 *
 * Configuration (production values live only in Render, never in Git):
 * - RESEND_API_KEY: required. Without it nothing is sent.
 * - REMINDER_FROM_EMAIL: optional sender, for example "Car Maintenance Tracker <reminders@your-domain>".
 *   Resend delivers to other people only from a verified domain.
 *
 * PRIVACY: this class never logs. The caller logs counts and reason codes only.
 */
@Injectable()
export class EmailService {
  isConfigured(): boolean {
    return Boolean(process.env.RESEND_API_KEY);
  }

  async send(email: OutgoingEmail): Promise<SendResult> {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return { ok: false, retryable: false, reason: "not_configured" };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(RESEND_ENDPOINT, {
        method: "POST",
        signal: controller.signal,
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.REMINDER_FROM_EMAIL || DEFAULT_FROM,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
        }),
      });

      if (response.ok) {
        return { ok: true };
      }
      // 429 (rate limit) and 5xx are worth another try. Other 4xx will fail again the same way.
      const retryable = response.status === 429 || response.status >= 500;
      return { ok: false, retryable, reason: `http_${response.status}` };
    } catch {
      // Network error or timeout.
      return { ok: false, retryable: true, reason: "network_error" };
    } finally {
      clearTimeout(timer);
    }
  }
}
