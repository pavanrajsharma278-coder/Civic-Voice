import { z } from "zod";

export const otpPurposeEnum = z.enum([
  "REGISTER",
  "LOGIN",
  "PASSWORD_RESET",
  "PHONE_VERIFY",
  "EMAIL_VERIFY",
]);

export const otpChannelEnum = z.enum(["EMAIL", "SMS"]);

export const otpRequestSchema = z.object({
  identifier: z.string().trim().min(4).max(160),
  channel: otpChannelEnum,
  purpose: otpPurposeEnum,
});

export const otpVerifySchema = z.object({
  identifier: z.string().trim().min(4).max(160),
  channel: otpChannelEnum,
  purpose: otpPurposeEnum,
  code: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(100),
  displayName: z.string().trim().min(2).max(60).optional(),
  identifier: z.string().trim().min(4).max(160),
  channel: otpChannelEnum,
  otpCode: z.string().trim().regex(/^\d{6}$/, "6-digit OTP is required"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128).optional(),
  acceptPrivacyPolicy: z.literal(true, {
    errorMap: () => ({ message: "You must accept the Privacy Policy to register." }),
  }),
});

export const loginPasswordSchema = z.object({
  identifier: z.string().trim().min(4).max(160),
  password: z.string().min(1, "Password is required").max(128),
});

export const loginOtpSchema = z.object({
  identifier: z.string().trim().min(4).max(160),
  channel: otpChannelEnum,
  otpCode: z.string().trim().regex(/^\d{6}$/, "6-digit OTP is required"),
});

export const recoverySchema = z.object({
  identifier: z.string().trim().min(4).max(160),
  channel: otpChannelEnum,
  otpCode: z.string().trim().regex(/^\d{6}$/, "6-digit OTP is required"),
  newPassword: z.string().min(8, "Password must be at least 8 characters").max(128),
});
