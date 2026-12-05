import "server-only";
import { setTimeout as delay } from "node:timers/promises";
import { createPrivilegedSupabase } from "@/lib/supabase/server";
import { sendEmail, EmailDeliveryError } from "@/lib/email/send-email";
import {
  orderStatusEmail,
  type OrderStatusEmailData,
} from "@/lib/email/templates/order-status";
import type { EmailContent } from "@/lib/email/types";
import type { Json } from "@/lib/supabase/database.types";

export function classifyEmailFailure(error: unknown) {
  if (!(error instanceof EmailDeliveryError))
    return { code: "unexpected_error", retryable: false };
  const retryable =
    error.statusCode === 429 ||
    (error.statusCode !== null && error.statusCode >= 500) ||
    [
      "network_error",
      "application_error",
      "concurrent_idempotent_requests",
    ].includes(error.code);
  // Error names are a fixed allowlist; no raw provider messages or recipient PII.
  const codes = [
    "network_error",
    "application_error",
    "concurrent_idempotent_requests",
    "validation_error",
    "invalid_recipient",
    "missing_api_key",
    "missing_from_address",
    "rate_limit_exceeded",
    "restricted_api_key",
    "invalid_api_key",
    "invalid_response",
  ];
  return {
    code: codes.includes(error.code)
      ? error.code
      : error.statusCode === 429
        ? "rate_limit_exceeded"
        : retryable
          ? "provider_temporary"
          : "provider_rejected",
    retryable,
  };
}
export async function processOrderEmails() {
  if (
    !process.env.RESEND_API_KEY?.trim() ||
    !process.env.RESEND_FROM_EMAIL?.trim()
  )
    throw new Error("Email configuration missing");
  const client = createPrivilegedSupabase();
  const maxAttempts = Math.min(
    10,
    Math.max(1, Number(process.env.MACHMO_EMAIL_MAX_ATTEMPTS) || 5),
  );
  const { data, error } = await client.rpc("claim_order_email_jobs", {
    p_limit: 3,
    p_max_attempts: maxAttempts,
  });
  if (error) throw new Error("Cannot claim notification jobs");
  const jobs = data as unknown as {
    id: string;
    email_type: string;
    recipient: string;
    template_payload: OrderStatusEmailData;
    processing_token: string;
  }[];
  const summary = { claimed: jobs.length, sent: 0, failed: 0, unconfirmed: 0 };
  for (const job of jobs) {
    let providerId: string | undefined;
    let failure = { code: "unexpected_error", retryable: false };
    try {
      const content = {
        ...orderStatusEmail(
          job.email_type,
          job.template_payload,
          process.env.MACHMO_SITE_ORIGIN,
        ),
        from: process.env.RESEND_FROM_EMAIL!.trim(),
        ...(process.env.RESEND_REPLY_TO?.trim()
          ? { replyTo: process.env.RESEND_REPLY_TO.trim() }
          : {}),
      };
      // Persist the first rendered message. Later attempts use identical content
      // even if a deployment changes templates or application configuration.
      const prepared = await client.rpc("prepare_order_email_job", {
        p_id: job.id,
        p_token: job.processing_token,
        p_content: content as unknown as Json,
      });
      if (prepared.error || !prepared.data)
        throw new EmailDeliveryError("network_error");
      const result = await sendEmail(
        {
          ...(prepared.data as unknown as EmailContent),
          to: job.recipient,
          idempotencyKey: `order-status/${job.id}`,
          tags: [{ name: "category", value: `order_${job.email_type}` }],
        },
        { attempts: 1, useConfiguredReplyTo: false },
      );
      providerId = result.id;
    } catch (error) {
      failure = classifyEmailFailure(error);
    }
    const completed = await client.rpc("complete_order_email_job", {
      p_id: job.id,
      p_token: job.processing_token,
      p_provider_id: providerId ?? (null as unknown as string),
      p_error: providerId ? (null as unknown as string) : failure.code,
      p_retryable: failure.retryable,
      p_max_attempts: maxAttempts,
    });
    if (completed.error || !completed.data) summary.unconfirmed++;
    else if (providerId) summary.sent++;
    else summary.failed++;
    // Below the provider's default two requests/second per worker.
    if (job !== jobs.at(-1)) await delay(600);
  }
  await client.rpc("prune_order_email_jobs");
  return summary;
}
