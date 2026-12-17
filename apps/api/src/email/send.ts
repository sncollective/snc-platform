import { randomUUID } from "node:crypto";

import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

import { AppError } from "@snc/shared";

import { config } from "../config.js";
import { rootLogger } from "../logging/logger.js";

// ── Private Helpers ──

let transporter: Transporter | null = null;

const getTransporter = (): Transporter => {
  if (transporter === null) {
    transporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: config.SMTP_PORT === 465,
      auth: {
        user: config.SMTP_USER,
        pass: config.SMTP_PASS,
      },
      pool: true,
      maxConnections: 3,
      maxMessages: 50,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 30_000,
    });
  }
  return transporter;
};

// ── Public API ──

interface SendEmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

const errorMetadata = (error: unknown): Readonly<Record<string, unknown>> => {
  if (typeof error !== "object" || error === null) return {};
  const candidate = error as Record<string, unknown>;
  const errorCode =
    typeof candidate.code === "string"
      ? candidate.code
      : typeof candidate.errorCode === "string"
        ? candidate.errorCode
        : undefined;
  const meta: Record<string, unknown> = {};
  if (errorCode !== undefined) meta.errorCode = errorCode;
  if (typeof candidate.responseCode === "number") meta.responseCode = candidate.responseCode;
  if (typeof candidate.command === "string") meta.command = candidate.command;
  return meta;
};

/**
 * Returns whether email sending is configured.
 */
export function isEmailConfigured(): boolean {
  return config.SMTP_HOST !== undefined;
}

/**
 * Sends an email via the configured SMTP transport.
 *
 * @throws {AppError} `EMAIL_NOT_CONFIGURED` (503) when no SMTP host is configured.
 * @throws {AppError} `EMAIL_SEND_FAILED` (502) when the transport fails. Only non-PII
 *   error metadata (`errorCode`, `responseCode`, `command`) is logged server-side;
 *   transport messages are never logged or thrown because SMTP errors quote recipient
 *   addresses and host details.
 */
export async function sendEmail(opts: SendEmailOptions): Promise<void> {
  if (!isEmailConfigured()) {
    throw new AppError("EMAIL_NOT_CONFIGURED", "Email sending is not configured", 503);
  }

  // Never send to reserved test TLDs (RFC 2606)
  const recipientDomain = opts.to.split("@")[1];
  if (recipientDomain?.endsWith(".test")) {
    rootLogger.info({ event: "email_skipped_reserved_domain" });
    return;
  }

  const domain = config.SMTP_USER?.split("@")[1] ?? "s-nc.org";

  try {
    await getTransporter().sendMail({
      from: config.EMAIL_FROM,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
      ...(opts.replyTo !== undefined && { replyTo: opts.replyTo }),
      messageId: `<${randomUUID()}@${domain}>`,
    });
  } catch (error) {
    rootLogger.error(errorMetadata(error), "Email send failed");
    throw new AppError("EMAIL_SEND_FAILED", "Failed to send email", 502);
  }
}
