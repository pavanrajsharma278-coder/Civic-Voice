import { getEnv } from "@/lib/env";

export type OtpDeliveryResult = {
  delivered: boolean;
  provider: "RESEND" | "TWILIO" | "MSG91" | "LOCAL_DEV_MODE";
  devCode?: string;
  notice: string;
};

export type MessageDeliveryResult = {
  sent: boolean;
  provider: "RESEND" | "TWILIO" | "MSG91" | "UNCONFIGURED";
  messageId?: string;
  error?: string;
};

export class ProviderNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderNotConfiguredError";
  }
}

export async function deliverOtp(params: {
  channel: "EMAIL" | "SMS";
  identifier: string;
  code: string;
  purpose: string;
}): Promise<OtpDeliveryResult> {
  const env = getEnv();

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
        subject: `Civic Voice Verification Code (${params.purpose})`,
        html: `
          <div style="font-family:Inter,Arial,sans-serif;padding:24px;background:#0f172a;color:#f8fafc;border-radius:12px;">
            <h2 style="margin:0 0 8px;">Civic Voice Security Verification</h2>
            <p style="color:#94a3b8;margin:0 0 16px;">Your one-time verification code for <strong>${params.purpose}</strong> is:</p>
            <div style="font-size:32px;letter-spacing:6px;font-weight:700;color:#60a5fa;padding:14px 20px;background:#1e293b;border-radius:8px;display:inline-block;">${params.code}</div>
            <p style="color:#94a3b8;margin-top:16px;font-size:13px;">Expires in 10 minutes. Never share this code with anyone.</p>
          </div>
        `,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Resend email delivery failed (${res.status}): ${errText}`);
    }

    return {
      delivered: true,
      provider: "RESEND",
      notice: "Verification code sent to your email address via Resend.",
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
      throw new Error(`MSG91 SMS delivery failed (${res.status}): ${errText}`);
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
      Body: `Civic Voice (${params.purpose}) OTP: ${params.code}. Valid for 10 minutes. Do not share.`,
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
      throw new Error(`Twilio SMS delivery failed (${res.status}): ${errText}`);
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
        "LOCAL DEVELOPMENT OTP MODE: No external SMS or email provider is configured. Use the development OTP shown below.",
    };
  }

  throw new ProviderNotConfiguredError(
    `No ${params.channel} OTP provider is configured and Local Development OTP Mode is disabled. Configure ${
      params.channel === "EMAIL"
        ? "RESEND_API_KEY"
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
      return { sent: false, provider: "RESEND", error: await res.text() };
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
        return { sent: false, provider: "TWILIO", error: await res.text() };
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
