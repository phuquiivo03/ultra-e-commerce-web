import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { Resend } from "resend";
import type { SendEmailInput } from "./types";

export class EmailDeliveryError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number | null = null,
  ) {
    // Provider messages can contain recipient details. Keep errors safe to log.
    super(`Email delivery failed: ${code}`);
    this.name = "EmailDeliveryError";
  }
}

/** Server-only transport, independent of checkout and email templates. */
export async function sendEmail(
  input: SendEmailInput,
  options: { attempts?: number; useConfiguredReplyTo?: boolean } = {},
): Promise<{ id: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) throw new EmailDeliveryError("missing_api_key");

  const from = input.from?.trim() || process.env.RESEND_FROM_EMAIL?.trim();
  const production =
    process.env.MACHMO_ENV === "production" ||
    process.env.NODE_ENV === "production";
  if (!from && production) throw new EmailDeliveryError("missing_from_address");

  const recipients = Array.isArray(input.to) ? input.to : [input.to];
  if (
    !recipients.length ||
    recipients.some(
      (email) =>
        email.length > 254 ||
        !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email),
    )
  )
    throw new EmailDeliveryError("invalid_recipient");

  const { idempotencyKey, ...message } = input;
  const payload = {
    ...message,
    from: from || "Ultra Store <noreply@devqsaur.click>",
    replyTo:
      input.replyTo ??
      (options.useConfiguredReplyTo === false
        ? undefined
        : process.env.RESEND_REPLY_TO?.trim() || undefined),
  };
  const resend = new Resend(apiKey);

  for (let attempt = 0; ; attempt++) {
    let failure: EmailDeliveryError;
    try {
      const { data, error } = await resend.emails.send(payload, {
        idempotencyKey,
        signal: AbortSignal.timeout(5_000),
      });
      if (!error && data?.id) return { id: data.id };
      failure = new EmailDeliveryError(
        error?.name ?? "invalid_response",
        error?.statusCode ?? null,
      );
    } catch {
      failure = new EmailDeliveryError("network_error");
    }

    const retryable =
      failure.statusCode === 429 ||
      (failure.statusCode !== null && failure.statusCode >= 500) ||
      failure.code === "network_error" ||
      failure.code === "application_error" ||
      failure.code === "concurrent_idempotent_requests";
    // A stable key makes retries safe if the provider accepted a timed-out send.
    if (!idempotencyKey || !retryable || attempt >= (options.attempts ?? 3) - 1)
      throw failure;
    await delay(1_000 * 2 ** attempt);
  }
}
