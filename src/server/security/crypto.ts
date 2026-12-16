import crypto from "node:crypto";
import { getEnv } from "@/lib/env";

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

export function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    const [salt, keyHex] = storedHash.split(":");
    if (!salt || !keyHex) return resolve(false);
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return resolve(false);
      const expected = Buffer.from(keyHex, "hex");
      if (expected.length !== derivedKey.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expected, derivedKey));
    });
  });
}

function requireSigningSecret(secret: string, name: string, devFallback: string): string {
  if (secret && secret.trim().length > 0) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${name} must be configured in production.`);
  }
  return devFallback;
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashToken(token: string): string {
  const { sessionSecret } = getEnv();
  const key = requireSigningSecret(sessionSecret, "SESSION_SECRET", "fallback-dev-secret");
  return crypto.createHmac("sha256", key).update(token).digest("hex");
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(code: string, identifier: string, purpose: string): string {
  const { otpSecret } = getEnv();
  const key = requireSigningSecret(otpSecret, "OTP_SECRET", "fallback-otp-secret");
  return crypto
    .createHmac("sha256", key)
    .update(`${code}:${identifier.toLowerCase()}:${purpose}`)
    .digest("hex");
}

export function safeCompareHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const { sessionSecret } = getEnv();
  const key = requireSigningSecret(sessionSecret, "SESSION_SECRET", "ip-salt");
  return crypto.createHmac("sha256", key).update(ip).digest("hex").slice(0, 24);
}

export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function maskDisplayName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}
