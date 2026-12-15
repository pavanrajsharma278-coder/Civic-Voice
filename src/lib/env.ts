export function getEnv() {
  const nodeEnv = process.env.NODE_ENV ?? "development";
  const isProd = nodeEnv === "production";
  const devOtpMode = !isProd && process.env.AUTH_DEV_OTP_MODE === "true";

  const resendConfigured = Boolean(process.env.RESEND_API_KEY?.trim());
  const twilioConfigured = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_PHONE_NUMBER?.trim()
  );

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim() ?? "";
  const isVercel = process.env.VERCEL === "1";
  const storageDriver = (
    process.env.STORAGE_DRIVER ?? (blobToken ? "vercel-blob" : "local")
  ) as "local" | "vercel-blob" | "s3";

  return {
    nodeEnv,
    isProd,
    isVercel,
    appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    defaultCity: process.env.NEXT_PUBLIC_DEFAULT_CITY ?? "bengaluru",
    sessionSecret:
      process.env.SESSION_SECRET ??
      (isProd ? "" : "civic-voice-local-dev-session-secret-do-not-use-in-prod"),
    otpSecret:
      process.env.OTP_SECRET ??
      (isProd ? "" : "civic-voice-local-dev-otp-secret-do-not-use-in-prod"),
    cronSecret: process.env.CRON_SECRET ?? "",
    devOtpMode,
    resendConfigured,
    resendApiKey: process.env.RESEND_API_KEY?.trim() ?? "",
    emailFrom: process.env.EMAIL_FROM ?? "Civic Voice <no-reply@civicvoice.local>",
    twilioConfigured,
    twilioSid: process.env.TWILIO_ACCOUNT_SID?.trim() ?? "",
    twilioToken: process.env.TWILIO_AUTH_TOKEN?.trim() ?? "",
    twilioPhone: process.env.TWILIO_PHONE_NUMBER?.trim() ?? "",
    storageDriver,
    blobToken,
    localUploadDir: process.env.LOCAL_UPLOAD_DIR ?? "./storage/uploads",
    maxImageSizeBytes: Number(process.env.MAX_IMAGE_SIZE_MB ?? "10") * 1024 * 1024,
    maxVideoSizeBytes: Number(process.env.MAX_VIDEO_SIZE_MB ?? "25") * 1024 * 1024,
    nominatimUserAgent: process.env.NOMINATIM_USER_AGENT ?? "CivicVoiceBengaluru/1.0",
    defaultWebhookTimeoutMs: Number(process.env.DEFAULT_WEBHOOK_TIMEOUT_MS ?? "5000"),
  };
}
