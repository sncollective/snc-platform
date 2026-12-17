import { describe, it, expect, vi, afterEach } from "vitest";
import type { SendMailOptions } from "nodemailer";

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

  describe("List-Unsubscribe headers", () => {
    const SMTP_CONFIG = {
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: 587,
      SMTP_USER: "user",
      SMTP_PASS: "pass",
      EMAIL_FROM: "S/NC <noreply@s-nc.org>",
    };
    const ONE_CLICK_URL =
      "https://snc.test/api/email/unsubscribe?token=eyJ2IjoxfQ.sig-nature_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx";

    const setupTransport = async () => {
      const mockSendMail = vi.fn().mockResolvedValue({ messageId: "abc" });
      vi.doMock("nodemailer", () => ({
        default: { createTransport: () => ({ sendMail: mockSendMail }) },
      }));
      vi.doMock("../../../src/config.js", () => ({ config: SMTP_CONFIG }));
      mockLogger();
      const { sendEmail } = await import("../../../src/email/send.js");
      return { sendEmail, mockSendMail };
    };

    it("emits List-Unsubscribe and List-Unsubscribe-Post for an email that opts in", async () => {
      const { sendEmail, mockSendMail } = await setupTransport();

      await sendEmail({
        to: "user@example.com",
        subject: "Test Subject",
        html: "<p>Hello</p>",
        unsubscribeUrl: ONE_CLICK_URL,
      });

      expect(mockSendMail).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: {
            "List-Unsubscribe": `<${ONE_CLICK_URL}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }),
      );
    });

    it("leaves both headers off a transactional email", async () => {
      const { sendEmail, mockSendMail } = await setupTransport();

      await sendEmail({
        to: "user@example.com",
        subject: "Your S/NC sign-in code",
        html: "<p>123456</p>",
        text: "123456",
      });

      const [mail] = mockSendMail.mock.calls[0] ?? [];
      expect(mail).not.toHaveProperty("headers");
      expect(JSON.stringify(mail)).not.toContain("List-Unsubscribe");
    });

    it("refuses an unsubscribe URL that is not absolute http(s) before anything is sent", async () => {
      const { sendEmail, mockSendMail } = await setupTransport();
      const { AppError } = await import("@snc/shared");

      for (const unsubscribeUrl of [
        "/api/email/unsubscribe?token=abc",
        "javascript:alert(1)",
        "data:text/html,hello",
        "https://snc.test/unsubscribe?token=abc\r\nBcc: victim@example.com",
        "https://snc.test/unsubscribe?token=abc Bcc",
        "https://snc.test/unsubscribe?token=abc\t",
        "",
      ]) {
        const rejection = await sendEmail({
          to: "user@example.com",
          subject: "Test Subject",
          html: "<p>Hello</p>",
          unsubscribeUrl,
        }).then(
          () => undefined,
          (error: unknown) => error,
        );

        expect(rejection).toBeInstanceOf(AppError);
        expect(rejection).toMatchObject({
          code: "EMAIL_INVALID_UNSUBSCRIBE_URL",
          statusCode: 500,
        });
        // A refused value is never echoed: the header it was destined for could carry anything.
        expect(String((rejection as Error).message)).not.toContain("victim");
      }

      expect(mockSendMail).not.toHaveBeenCalled();
    });

    it("gets both headers onto the wire intact through Nodemailer's own MIME assembly", async () => {
      // Real Nodemailer, but a stream transport: the message is rendered to a buffer instead of
      // an SMTP connection, so the test reads exactly the bytes a mail server would receive.
      const rendered: string[] = [];
      vi.doMock("nodemailer", async (importOriginal) => {
        const actual = await importOriginal<typeof import("nodemailer")>();
        return {
          default: {
            createTransport: () => ({
              sendMail: async (mail: SendMailOptions) => {
                const info = await actual
                  .createTransport({ streamTransport: true, buffer: true })
                  .sendMail(mail);
                rendered.push(info.message.toString());
                return info;
              },
            }),
          },
        };
      });
      vi.doMock("../../../src/config.js", () => ({ config: SMTP_CONFIG }));
      mockLogger();
      const { sendEmail } = await import("../../../src/email/send.js");

      await sendEmail({
        to: "user@example.com",
        subject: "Creator is live!",
        html: "<p>Live!</p>",
        unsubscribeUrl: ONE_CLICK_URL,
      });

      expect(rendered).toHaveLength(1);
      // Unfold the way a receiver does (CRLF followed by whitespace is removed) and read the
      // headers: RFC 5322 folds a long header after the colon; the address itself is unbroken.
      const unfolded = (rendered[0] ?? "").replace(/\r?\n(?=[ \t])/g, "");
      expect(unfolded).toContain(`List-Unsubscribe: <${ONE_CLICK_URL}>`);
      expect(unfolded).toMatch(/^List-Unsubscribe-Post: List-Unsubscribe=One-Click$/m);
    });
  });
});
