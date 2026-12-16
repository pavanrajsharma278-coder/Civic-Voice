import nodemailer from "nodemailer";
import { getEnv } from "@/lib/env";

export type OtpDeliveryResult = {
  delivered: boolean;
  provider: "SMTP" | "RESEND" | "TWILIO" | "MSG91" | "LOCAL_DEV_MODE" | "MOCK";
  devCode?: string;
  messageId?: string;
  notice: string;
};

export type MessageDeliveryResult = {
  sent: boolean;
  provider: "SMTP" | "RESEND" | "TWILIO" | "MSG91" | "UNCONFIGURED";
  messageId?: string;
  error?: string;
};

export class ProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}

export class EmailDeliveryError extends Error {
  status: number;
  provider: string;
  constructor(message: string, status = 502, provider = "RESEND") {
    super(message);
    this.name = "EmailDeliveryError";
    this.status = status;
    this.provider = provider;
  }
}

export type OtpEmailAdapter = (params: {
  to: string;
  code: string;
  purpose: string;
  expiryMinutes: number;
}) => Promise<{ messageId?: string }>;

function parseProviderErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw) as { message?: string; error?: string };
    return parsed.message || parsed.error || raw;
  } catch {
    return raw;
  }
}

function buildOtpHtml(code: string, purpose: string, expiryMinutes: number): string {
  return `
    <div style="max-width:520px;margin:0 auto;font-family:Inter,Arial,sans-serif;padding:24px;background:#0f172a;color:#f8fafc;border-radius:16px;border:1px solid #1e293b;">
      <div style="font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#60a5fa;font-weight:700;margin-bottom:6px;">
        CIVIC VOICE • BENGALURU
      </div>
      <h2 style="margin:0 0 10px;font-size:20px;color:#ffffff;">Email Verification Code</h2>
      <p style="color:#cbd5e1;margin:0 0 18px;font-size:14px;line-height:1.5;">
        Use the 6-digit verification code below for <strong>${purpose.replaceAll("_", " ")}</strong>:
      </p>
      <div style="font-size:34px;letter-spacing:8px;font-weight:800;color:#60a5fa;padding:16px 22px;background:#1e293b;border-radius:12px;display:inline-block;border:1px solid #334155;">
        ${code}
      </div>
      <p style="color:#94a3b8;margin-top:18px;font-size:13px;line-height:1.5;">
        This code expires in <strong>${expiryMinutes} minutes</strong> and allows up to 5 attempts.
        Never share this code with anyone.
      </p>
    </div>
  `;
}

async function sendViaSmtp(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ messageId?: string }> {
  const env = getEnv();
  const transporter = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

  const fromAddress =
    env.emailFrom &&
    !env.emailFrom.includes("onboarding@resend.dev") &&
    !env.emailFrom.includes(".local")
      ? env.emailFrom
      : `Civic Voice <${env.smtpUser}>`;

  const info = await transporter.sendMail({
    from: fromAddress,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });

  return { messageId: info.messageId };
}

export async function deliverOtp(params: {
  channel: "EMAIL" | "SMS";
  identifier: string;
  code: string;
  purpose: string;
  expiryMinutes?: number;
  emailAdapter?: OtpEmailAdapter;
}): Promise<OtpDeliveryResult> {
  const env = getEnv();
  const expiryMinutes = params.expiryMinutes ?? 5;

  if (params.channel === "EMAIL" && params.emailAdapter) {
    const res = await params.emailAdapter({
      to: params.identifier,
      code: params.code,
      purpose: params.purpose,
      expiryMinutes,
    });
    return {
      delivered: true,
      provider: "MOCK",
      messageId: res.messageId,
      notice: "Verification code dispatched via test email adapter.",
    };
  }

  if (params.channel === "EMAIL" && env.smtpConfigured) {
    try {
      const info = await sendViaSmtp({
        to: params.identifier,
        subject: `Civic Voice OTP Code: ${params.code} (Expires in ${expiryMinutes} min)`,
        html: buildOtpHtml(params.code, params.purpose, expiryMinutes),
      });
      return {
        delivered: true,
        provider: "SMTP",
        messageId: info.messageId,
        notice: `Verification code sent to ${params.identifier}. Valid for ${expiryMinutes} minutes.`,
      };
    } catch (err) {
      throw new EmailDeliveryError(
        `Email delivery failed via SMTP: ${err instanceof Error ? err.message : "Unknown SMTP error"}`,
        502,
        "SMTP"
      );
    }
  }

  if (params.channel === "EMAIL" && env.resendConfigured) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [params.identifier],
        subject: `Civic Voice OTP Code: ${params.code} (Expires in ${expiryMinutes} min)`,
        html: buildOtpHtml(params.code, params.purpose, expiryMinutes),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      const readable = parseProviderErrorMessage(errText);
      const httpStatus = res.status === 429 ? 429 : res.status >= 400 && res.status < 500 ? 400 : 502;
      throw new EmailDeliveryError(
        `Email delivery rejected by Resend (${res.status}): ${readable}`,
        httpStatus,
        "RESEND"
      );
    }

    const json = (await res.json().catch(() => null)) as { id?: string } | null;

    return {
      delivered: true,
      provider: "RESEND",
      messageId: json?.id,
      notice: `Verification code sent to ${params.identifier} via Resend. Valid for ${expiryMinutes} minutes.`,
    };
  }

  if (params.channel === "SMS" && env.msg91Configured) {
    const mobile = params.identifier.replace(/^\+/, "");
    const res = await fetch("https://control.msg91.com/api/v5/flow/", {
      method: "POST",
      headers: {
        authkey: env.msg91AuthKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        template_id: env.msg91TemplateId,
        sender: env.msg91SenderId,
        short_url: "0",
        recipients: [
          {
            mobiles: mobile,
            otp: params.code,
            var1: params.code,
            purpose: params.purpose,
          },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new EmailDeliveryError(
        `SMS delivery failed (${res.status}): ${parseProviderErrorMessage(errText)}`,
        502,
        "MSG91"
      );
    }

    return {
      delivered: true,
      provider: "MSG91",
      notice: "Verification code sent via SMS (MSG91).",
    };
  }

  if (params.channel === "SMS" && env.twilioConfigured) {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${env.twilioSid}/Messages.json`;
    const body = new URLSearchParams({
      To: params.identifier,
      From: env.twilioPhone,
      Body: `Civic Voice (${params.purpose}) OTP: ${params.code}. Valid for ${expiryMinutes} minutes. Do not share.`,
    });
    const authHeader = Buffer.from(`${env.twilioSid}:${env.twilioToken}`).toString("base64");

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new EmailDeliveryError(
        `SMS delivery failed (${res.status}): ${parseProviderErrorMessage(errText)}`,
        502,
        "TWILIO"
      );
    }

    return {
      delivered: true,
      provider: "TWILIO",
      notice: "Verification code sent via SMS (Twilio).",
    };
  }

  if (env.devOtpMode) {
    console.info(
      `\n[CIVIC VOICE LOCAL DEV OTP MODE] Purpose=${params.purpose} Channel=${params.channel} To=${params.identifier} Code=${params.code}\n`
    );
    return {
      delivered: true,
      provider: "LOCAL_DEV_MODE",
      devCode: params.code,
      notice:
        "LOCAL DEVELOPMENT OTP MODE: No external email provider is configured. Use the development OTP shown below.",
    };
  }

  throw new ProviderNotConfiguredError(
    `No ${params.channel} OTP provider is configured and Local Development OTP Mode is disabled. Configure ${
      params.channel === "EMAIL"
        ? "SMTP_HOST/SMTP_USER/SMTP_PASS or RESEND_API_KEY"
        : "MSG91_AUTH_KEY/MSG91_TEMPLATE_ID or TWILIO_ACCOUNT_SID/AUTH_TOKEN/PHONE_NUMBER"
    }.`
  );
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<MessageDeliveryResult> {
  const env = getEnv();

  if (env.smtpConfigured) {
    try {
      const info = await sendViaSmtp(params);
      return { sent: true, provider: "SMTP", messageId: info.messageId };
    } catch (err) {
      return {
        sent: false,
        provider: "SMTP",
        error: err instanceof Error ? err.message : "Unknown SMTP error",
      };
    }
  }

  if (!env.resendConfigured) {
    return { sent: false, provider: "UNCONFIGURED" };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });
    if (!res.ok) {
      return {
        sent: false,
        provider: "RESEND",
        error: parseProviderErrorMessage(await res.text()),
      };
    }
    const json = (await res.json().catch(() => null)) as { id?: string } | null;
    return { sent: true, provider: "RESEND", messageId: json?.id };
  } catch (err) {
    return {
      sent: false,
      provider: "RESEND",
      error: err instanceof Error ? err.message : "Unknown email error",
    };
  }
}

export async function sendTransactionalSms(params: {
  to: string;
  body: string;
}): Promise<MessageDeliveryResult> {
  const env = getEnv();
  if (env.twilioConfigured) {
    try {
      const url = `https://api.twilio.com/2010-04-01/Accounts/${env.twilioSid}/Messages.json`;
      const payload = new URLSearchParams({
        To: params.to,
        From: env.twilioPhone,
        Body: params.body.slice(0, 320),
      });
      const authHeader = Buffer.from(`${env.twilioSid}:${env.twilioToken}`).toString("base64");
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: payload.toString(),
      });
      if (!res.ok) {
        return {
          sent: false,
          provider: "TWILIO",
          error: parseProviderErrorMessage(await res.text()),
        };
      }
      const json = (await res.json().catch(() => null)) as { sid?: string } | null;
      return { sent: true, provider: "TWILIO", messageId: json?.sid };
    } catch (err) {
      return {
        sent: false,
        provider: "TWILIO",
        error: err instanceof Error ? err.message : "Unknown SMS error",
      };
    }
  }

  return { sent: false, provider: "UNCONFIGURED" };
}
