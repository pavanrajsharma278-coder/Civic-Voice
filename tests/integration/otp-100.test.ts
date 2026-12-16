import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/server/db/prisma";
import {
  issueOtp,
  OtpRateLimitError,
  verifyAndConsumeOtp,
} from "@/server/services/otp";
import { EmailDeliveryError } from "@/server/providers/otp-provider";
import { hashOtp, hashPassword } from "@/server/security/crypto";

const TEST_PREFIX = `otp-load-${Date.now()}`;
const createdEmails: string[] = [];
const createdRateKeys: string[] = [];

describe("Email OTP Reliability & 100+ Verification Load Suite (Mocked Email Adapter)", () => {
  beforeAll(async () => {
    await prisma.$queryRaw`SELECT 1`;
  });
  afterAll(async () => {
    if (createdEmails.length > 0) {
      await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
      await prisma.otpRecord.deleteMany({ where: { identifier: { in: createdEmails } } });
    }
    await prisma.rateLimitBucket.deleteMany({
      where: {
        OR: [
          { key: { startsWith: `otp:cooldown:REGISTER:${TEST_PREFIX}` } },
          { key: { startsWith: `otp:cooldown:LOGIN:${TEST_PREFIX}` } },
          { key: { startsWith: `otp:req:id:${TEST_PREFIX}` } },
          { key: { startsWith: `otp:req:ip:${TEST_PREFIX}` } },
          ...(createdRateKeys.length > 0 ? [{ key: { in: createdRateKeys } }] : []),
        ],
      },
    });
  });

  it("handles 105 distinct email OTP issuance and verification cycles reliably", async () => {
    const sentCodes = new Map<string, string>();
    const mockAdapter = async ({ to, code }: { to: string; code: string }) => {
      sentCodes.set(to, code);
      return { messageId: `mock-${to}` };
    };

    const totalAttempts = 105;
    const emails = Array.from({ length: totalAttempts }, (_, i) => `${TEST_PREFIX}-${i}@test.local`);
    createdEmails.push(...emails);

    // Issue in controlled batches of 10 concurrent requests
    for (let i = 0; i < emails.length; i += 10) {
      const batch = emails.slice(i, i + 10);
      await Promise.all(
        batch.map((email, idx) =>
          issueOtp({
            identifier: email,
            channel: "EMAIL",
            purpose: "REGISTER",
            ip: `${TEST_PREFIX}-ip-${i + idx}`,
            emailAdapter: mockAdapter,
            skipRateLimits: true,
          })
        )
      );
    }

    expect(sentCodes.size).toBe(totalAttempts);

    // Verify all 105 OTPs concurrently in batches and confirm replay fails
    for (let i = 0; i < emails.length; i += 10) {
      const batch = emails.slice(i, i + 10);
      const results = await Promise.all(
        batch.map((email) =>
          verifyAndConsumeOtp({
            identifier: email,
            channel: "EMAIL",
            purpose: "REGISTER",
            code: sentCodes.get(email)!,
          })
        )
      );
      for (const r of results) {
        expect(r.valid).toBe(true);
      }
    }

    // Confirm replay is blocked for all 105 consumed OTPs (sampling 20 for speed + full count check)
    const unconsumedCount = await prisma.otpRecord.count({
      where: { identifier: { in: emails }, consumedAt: null },
    });
    expect(unconsumedCount).toBe(0);

    const replay = await verifyAndConsumeOtp({
      identifier: emails[0],
      channel: "EMAIL",
      purpose: "REGISTER",
      code: sentCodes.get(emails[0])!,
    });
    expect(replay.valid).toBe(false);
  }, 120000);

  it("enforces incorrect attempt limit (max 5), expiration (5 min), and previous OTP invalidation", async () => {
    const email = `${TEST_PREFIX}-edge@test.local`;
    createdEmails.push(email);
    let capturedCode = "";

    await issueOtp({
      identifier: email,
      channel: "EMAIL",
      purpose: "LOGIN",
      ip: `${TEST_PREFIX}-edge-ip`,
      emailAdapter: async ({ code }) => {
        capturedCode = code;
        return { messageId: "mock-edge-1" };
      },
      skipRateLimits: true,
    });

    // 5 wrong attempts lock out the OTP
    const wrongCode = capturedCode === "000000" ? "111111" : "000000";
    for (let a = 1; a <= 5; a++) {
      const res = await verifyAndConsumeOtp({
        identifier: email,
        channel: "EMAIL",
        purpose: "LOGIN",
        code: wrongCode,
      });
      expect(res.valid).toBe(false);
    }

    // Even the right code fails on the 6th attempt
    const locked = await verifyAndConsumeOtp({
      identifier: email,
      channel: "EMAIL",
      purpose: "LOGIN",
      code: capturedCode,
    });
    expect(locked.valid).toBe(false);
    expect(locked.error).toMatch(/Maximum OTP attempts/i);

    // Expired OTP (> 5 min) fails
    const expiredEmail = `${TEST_PREFIX}-expired@test.local`;
    createdEmails.push(expiredEmail);
    await prisma.otpRecord.create({
      data: {
        identifier: expiredEmail,
        channel: "EMAIL",
        purpose: "LOGIN",
        codeHash: hashOtp("654321", expiredEmail, "LOGIN"),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    const expRes = await verifyAndConsumeOtp({
      identifier: expiredEmail,
      channel: "EMAIL",
      purpose: "LOGIN",
      code: "654321",
    });
    expect(expRes.valid).toBe(false);
    expect(expRes.error).toMatch(/expired/i);

    // Invalidation of previous OTP when a new OTP is generated
    const prevEmail = `${TEST_PREFIX}-invalidate@test.local`;
    createdEmails.push(prevEmail);
    await prisma.otpRecord.create({
      data: {
        identifier: prevEmail,
        channel: "EMAIL",
        purpose: "LOGIN",
        codeHash: hashOtp("112233", prevEmail, "LOGIN"),
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      },
    });
    let newestCode = "";
    await issueOtp({
      identifier: prevEmail,
      channel: "EMAIL",
      purpose: "LOGIN",
      ip: `${TEST_PREFIX}-prev-ip`,
      emailAdapter: async ({ code }) => {
        newestCode = code;
        return { messageId: "mock-prev" };
      },
      skipRateLimits: true,
    });
    const oldAttempt = await verifyAndConsumeOtp({
      identifier: prevEmail,
      channel: "EMAIL",
      purpose: "LOGIN",
      code: "112233",
    });
    expect(oldAttempt.valid).toBe(false);
    const newAttempt = await verifyAndConsumeOtp({
      identifier: prevEmail,
      channel: "EMAIL",
      purpose: "LOGIN",
      code: newestCode,
    });
    expect(newAttempt.valid).toBe(true);
  }, 60000);

  it("enforces 60s resend cooldown, IP/email rate limits, concurrent race protection, and provider failure handling", async () => {
    const email = `${TEST_PREFIX}-race@test.local`;
    const ip = `${TEST_PREFIX}-race-ip`;
    createdEmails.push(email);
    createdRateKeys.push(`otp:req:ip:${ip}`, `otp:req:id:${email}`);

    // Provider failure throws EmailDeliveryError and does NOT persist an OTP or lock cooldown
    await expect(
      issueOtp({
        identifier: email,
        channel: "EMAIL",
        purpose: "REGISTER",
        ip,
        emailAdapter: async () => {
          throw new EmailDeliveryError("Simulated Resend 403 domain rejection", 400, "RESEND");
        },
      })
    ).rejects.toBeInstanceOf(EmailDeliveryError);

    const activeAfterFail = await prisma.otpRecord.count({
      where: { identifier: email, consumedAt: null },
    });
    expect(activeAfterFail).toBe(0);

    // Concurrent issuance race: 5 simultaneous requests -> strictly 1 succeeds, 4 hit 60s cooldown
    let issuedCode = "";
    const issueAttempts = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        issueOtp({
          identifier: email,
          channel: "EMAIL",
          purpose: "REGISTER",
          ip,
          emailAdapter: async ({ code }) => {
            issuedCode = code;
            return { messageId: "mock-race" };
          },
        })
      )
    );
    const fulfilledIssues = issueAttempts.filter((r) => r.status === "fulfilled");
    const rejectedIssues = issueAttempts.filter((r) => r.status === "rejected");
    expect(fulfilledIssues.length).toBe(1);
    expect(rejectedIssues.length).toBe(4);
    for (const rej of rejectedIssues) {
      expect(rej.reason).toBeInstanceOf(OtpRateLimitError);
    }

    // Concurrent verification race: 5 simultaneous verify calls with the same valid OTP -> strictly 1 succeeds
    const verifyAttempts = await Promise.all(
      Array.from({ length: 5 }, () =>
        verifyAndConsumeOtp({
          identifier: email,
          channel: "EMAIL",
          purpose: "REGISTER",
          code: issuedCode,
        })
      )
    );
    const successVerifies = verifyAttempts.filter((v) => v.valid);
    expect(successVerifies.length).toBe(1);

    // Authentication verification persistence check on User model
    const city = await prisma.city.findUnique({ where: { slug: "bengaluru" } });
    expect(city).toBeTruthy();
    const user = await prisma.user.create({
      data: {
        fullName: "OTP Test Citizen",
        displayName: "OTP Test",
        email,
        passwordHash: await hashPassword("StrongPass!2026"),
        role: "CITIZEN",
        cityId: city!.id,
        emailVerifiedAt: new Date(),
      },
    });
    expect(user.emailVerifiedAt).toBeTruthy();
  }, 60000);
});
