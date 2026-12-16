import { describe, expect, it } from "vitest";
import {
  generateNumericOtp,
  hashOtp,
  hashPassword,
  hashToken,
  safeCompareHex,
  verifyPassword,
} from "@/server/security/crypto";
import { detectMagicBytes } from "@/server/security/upload";
import { calculateCommunityVoiceIndex } from "@/server/services/cvi";
import { evaluateOverdue } from "@/server/services/sla";
import { getMarkerColor, haversineDistanceMeters, normalizeIndianPhone } from "@/lib/utils";
import { deliverOtp, ProviderNotConfiguredError } from "@/server/providers/otp-provider";

describe("Civic Voice Core Security & Domain Engines", () => {
  it("hashes and verifies passwords with scrypt safely", async () => {
    const hash = await hashPassword("StrongPass!2026");
    expect(hash).toContain(":");
    expect(await verifyPassword("StrongPass!2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("generates 6-digit OTPs and compares HMAC hashes in constant time", () => {
    const otp = generateNumericOtp();
    expect(otp).toMatch(/^\d{6}$/);
    const h1 = hashOtp(otp, "citizen@civicvoice.local", "LOGIN");
    const h2 = hashOtp(otp, "citizen@civicvoice.local", "LOGIN");
    const wrong = hashOtp("000000", "citizen@civicvoice.local", "LOGIN");
    expect(safeCompareHex(h1, h2)).toBe(true);
    expect(safeCompareHex(h1, wrong)).toBe(false);
  });

  it("refuses fallback secrets when NODE_ENV is production", () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.SESSION_SECRET = "";

    expect(() => hashToken("abc")).toThrow(/SESSION_SECRET/);

    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    process.env.SESSION_SECRET = prevSecret;
  });

  it("validates file magic bytes and rejects spoofed extensions", () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectMagicBytes(pngHeader)?.mimeType).toBe("image/png");

    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(detectMagicBytes(jpegHeader)?.mimeType).toBe("image/jpeg");

    const fakeScript = Buffer.from("#!/bin/sh\nrm -rf /", "utf-8");
    expect(detectMagicBytes(fakeScript)).toBeNull();
  });

  it("refuses to fake OTP delivery when providers and dev mode are disabled", async () => {
    const prevMode = process.env.AUTH_DEV_OTP_MODE;
    const prevResend = process.env.RESEND_API_KEY;
    const prevSmtpHost = process.env.SMTP_HOST;
    process.env.AUTH_DEV_OTP_MODE = "false";
    process.env.RESEND_API_KEY = "";
    process.env.SMTP_HOST = "";

    await expect(
      deliverOtp({
        channel: "EMAIL",
        identifier: "test@example.com",
        code: "123456",
        purpose: "LOGIN",
      })
    ).rejects.toBeInstanceOf(ProviderNotConfiguredError);

    process.env.AUTH_DEV_OTP_MODE = prevMode;
    process.env.RESEND_API_KEY = prevResend;
    process.env.SMTP_HOST = prevSmtpHost;
  });

  it("computes accurate Bengaluru Haversine distance and marker colors", () => {
    // Jayanagar to Koramangala (~4.6 km)
    const meters = haversineDistanceMeters(12.9299, 77.5824, 12.9352, 77.6245);
    expect(meters).toBeGreaterThan(4000);
    expect(meters).toBeLessThan(5500);

    expect(getMarkerColor("SUBMITTED", false)).toBe("RED");
    expect(getMarkerColor("INVESTIGATION_STARTED", true)).toBe("RED");
    expect(getMarkerColor("INVESTIGATION_STARTED", false)).toBe("YELLOW");
    expect(getMarkerColor("CLOSED", false)).toBe("GREEN");
    expect(normalizeIndianPhone("9880000001")).toBe("+919880000001");
  });

  it("computes deterministic Community Voice Index and escalation levels", () => {
    const low = calculateCommunityVoiceIndex({
      supportCount: 1,
      similarCount: 0,
      distinctWardsOrCells: 1,
      ageHours: 2,
      overdueHours: 0,
      severityWeight: 5,
      isAcknowledged: true,
      isClosed: false,
    });
    expect(low.escalationLevel).toBe("NORMAL");

    const high = calculateCommunityVoiceIndex({
      supportCount: 45,
      similarCount: 3,
      distinctWardsOrCells: 3,
      ageHours: 96,
      overdueHours: 72,
      severityWeight: 9,
      isAcknowledged: false,
      isClosed: false,
    });
    expect(high.score).toBeGreaterThanOrEqual(78);
    expect(high.escalationLevel).toBe("ESCALATED");
  });

  it("evaluates SLA overdue conditions accurately", () => {
    const past = new Date(Date.now() - 3600 * 1000);
    const future = new Date(Date.now() + 3600 * 1000);

    expect(
      evaluateOverdue({
        status: "SUBMITTED",
        acknowledgedAt: null,
        acknowledgementDueAt: past,
        resolutionDueAt: future,
        resolvedAt: null,
      })
    ).toBe(true);

    expect(
      evaluateOverdue({
        status: "CLOSED",
        acknowledgedAt: past,
        acknowledgementDueAt: past,
        resolutionDueAt: past,
        resolvedAt: past,
      })
    ).toBe(false);
  });
});
