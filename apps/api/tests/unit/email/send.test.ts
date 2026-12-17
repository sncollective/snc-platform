import { describe, it, expect, vi, afterEach } from "vitest";

// ── Tests ──

describe("email/send", () => {
  afterEach(() => {
    vi.resetModules();
  });

  const mockLogger = () => {
    vi.doMock("../../../src/logging/logger.js", () => ({
      rootLogger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() },
    }));
  };

  describe("isEmailConfigured", () => {
    it("returns false when SMTP_HOST is not set", async () => {
      vi.doMock("../../../src/config.js", () => ({
        config: { SMTP_HOST: undefined, SMTP_PORT: 587 },
      }));
      mockLogger();

      const { isEmailConfigured } = await import(
        "../../../src/email/send.js"
      );
      expect(isEmailConfigured()).toBe(false);
    });

    it("returns true when SMTP_HOST is set", async () => {
      vi.doMock("../../../src/config.js", () => ({
        config: {
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: 587,
          EMAIL_FROM: "test@example.com",
        },
      }));
      mockLogger();

      const { isEmailConfigured } = await import(
        "../../../src/email/send.js"
      );
      expect(isEmailConfigured()).toBe(true);
    });
  });

  describe("sendEmail", () => {
    it("throws when email is not configured", async () => {
      vi.doMock("../../../src/config.js", () => ({
        config: { SMTP_HOST: undefined, SMTP_PORT: 587 },
      }));
      mockLogger();

      const { sendEmail } = await import("../../../src/email/send.js");

      await expect(
        sendEmail({
          to: "user@example.com",
          subject: "Test",
          html: "<p>Test</p>",
        }),
      ).rejects.toThrow("Email sending is not configured");
    });

    it("skips sending to reserved .test domains", async () => {
      const mockSendMail = vi.fn().mockResolvedValue({ messageId: "abc" });

      vi.doMock("nodemailer", () => ({
        default: {
          createTransport: () => ({ sendMail: mockSendMail }),
        },
      }));

      vi.doMock("../../../src/config.js", () => ({
        config: {
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: 587,
          SMTP_USER: "user",
          SMTP_PASS: "pass",
          EMAIL_FROM: "S/NC <noreply@s-nc.org>",
        },
      }));
      mockLogger();

      const { sendEmail } = await import("../../../src/email/send.js");

      await sendEmail({
        to: "e2e-register-123@snc.test",
        subject: "Verify your S/NC email",
        html: "<p>Click here</p>",
      });

      expect(mockSendMail).not.toHaveBeenCalled();
      const { rootLogger } = await import("../../../src/logging/logger.js");
      expect(rootLogger.info).toHaveBeenCalledWith({ event: "email_skipped_reserved_domain" });
      expect(JSON.stringify(vi.mocked(rootLogger.info).mock.calls)).not.toContain("e2e-register-123");
    });

    it("sends mail via nodemailer when configured", async () => {
      const mockSendMail = vi.fn().mockResolvedValue({ messageId: "abc" });

      vi.doMock("nodemailer", () => ({
        default: {
          createTransport: () => ({ sendMail: mockSendMail }),
        },
      }));

      vi.doMock("../../../src/config.js", () => ({
        config: {
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: 587,
          SMTP_USER: "user",
          SMTP_PASS: "pass",
          EMAIL_FROM: "S/NC <noreply@s-nc.org>",
        },
      }));
      mockLogger();

      const { sendEmail } = await import("../../../src/email/send.js");

      await sendEmail({
        to: "user@example.com",
        subject: "Test Subject",
        html: "<p>Hello</p>",
        text: "Hello",
        replyTo: "artist@example.org",
      });

      expect(mockSendMail).toHaveBeenCalledWith({
        from: "S/NC <noreply@s-nc.org>",
        to: "user@example.com",
        subject: "Test Subject",
        html: "<p>Hello</p>",
        text: "Hello",
        replyTo: "artist@example.org",
        messageId: expect.stringMatching(/^<[0-9a-f-]+@s-nc\.org>$/),
      });
    });

    it("throws a typed error without the transport message when the send fails", async () => {
      const transportMessage = "535-5.7.8 Username and Password not accepted";
      const mockSendMail = vi.fn().mockRejectedValue(new Error(transportMessage));

      vi.doMock("nodemailer", () => ({
        default: {
          createTransport: () => ({ sendMail: mockSendMail }),
        },
      }));

      vi.doMock("../../../src/config.js", () => ({
        config: {
          SMTP_HOST: "smtp.example.com",
          SMTP_PORT: 587,
          SMTP_USER: "user",
          SMTP_PASS: "pass",
          EMAIL_FROM: "S/NC <noreply@s-nc.org>",
        },
      }));
      mockLogger();

      const { sendEmail } = await import("../../../src/email/send.js");

      const rejection = await sendEmail({
        to: "user@example.com",
        subject: "Test",
        html: "<p>Test</p>",
      }).then(
        () => undefined,
        (error: unknown) => error,
      );

      // Same module registry as the module under test, so instanceof holds.
      const { AppError } = await import("@snc/shared");
      expect(rejection).toBeInstanceOf(AppError);
      expect(rejection).toMatchObject({
        code: "EMAIL_SEND_FAILED",
        message: "Failed to send email",
        statusCode: 502,
      });

      const { rootLogger } = await import("../../../src/logging/logger.js");
      expect(vi.mocked(rootLogger.error).mock.calls).toEqual([
        [{}, "Email send failed"],
      ]);
      expect(JSON.stringify(vi.mocked(rootLogger.error).mock.calls)).not.toContain(transportMessage);
    });

    it("logs only non-PII transport metadata when an error quotes the recipient", async () => {
      const transportError = Object.assign(
        new Error("550 rejected user@example.com"),
        { code: "EENVELOPE", responseCode: 550, command: "RCPT TO" },
      );
      vi.doMock("nodemailer", () => ({
        default: { createTransport: () => ({ sendMail: vi.fn().mockRejectedValue(transportError) }) },
      }));
      vi.doMock("../../../src/config.js", () => ({
        config: {
          SMTP_HOST: "smtp.example.com", SMTP_PORT: 587, SMTP_USER: "user",
          SMTP_PASS: "pass", EMAIL_FROM: "S/NC <noreply@s-nc.org>",
        },
      }));
      mockLogger();
      const { sendEmail } = await import("../../../src/email/send.js");

      await expect(sendEmail({ to: "user@example.com", subject: "Test", html: "<p>Test</p>" })).rejects.toThrow();

      const { rootLogger } = await import("../../../src/logging/logger.js");
      expect(rootLogger.error).toHaveBeenCalledWith(
        { errorCode: "EENVELOPE", responseCode: 550, command: "RCPT TO" },
        "Email send failed",
      );
      expect(JSON.stringify(vi.mocked(rootLogger.error).mock.calls)).not.toContain("user@example.com");
    });
  });
});
