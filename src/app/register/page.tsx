"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mail, ShieldCheck, UserPlus } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser, pushToast } = useApp();

  const [fullName, setFullName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [acceptPrivacyPolicy, setAcceptPrivacyPolicy] = useState(false);
  const [devBanner, setDevBanner] = useState<{ notice: string; code?: string } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const requestOtp = async () => {
    setLoading(true);
    setDevBanner(null);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, channel: "EMAIL", purpose: "REGISTER" }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json.error ?? "Failed to send OTP";
        setErrorBanner(msg);
        pushToast(msg, "error");
        if (json.details?.retryAfterSeconds) {
          setCooldown(Number(json.details.retryAfterSeconds));
        }
        return;
      }
      setOtpSent(true);
      setCooldown(json.data?.cooldownSeconds ?? 60);
      if (json.data?.provider === "LOCAL_DEV_MODE") {
        setDevBanner({ notice: json.data.notice, code: json.data.devCode });
      } else {
        pushToast(json.data.notice, "success");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          identifier,
          channel: "EMAIL",
          otpCode,
          acceptPrivacyPolicy,
          ...(password ? { password } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json.error ?? "Registration failed";
        setErrorBanner(msg);
        pushToast(msg, "error");
        return;
      }
      await refreshUser();
      pushToast("Citizen account created and email verified!", "success");
      router.push("/dashboard");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 shadow-glass dark:shadow-glass-dark">
        <div className="text-center space-y-1">
          <div className="w-11 h-11 rounded-2xl bg-civic-600 text-white flex items-center justify-center mx-auto mb-3 shadow-glow">
            <UserPlus className="w-5 h-5" />
          </div>
          <h1 className="font-display font-bold text-2xl">Citizen Registration</h1>
          <p className="text-xs text-slate-500">
            Verify with Email OTP (valid 5 minutes) to submit and track Bengaluru civic grievances.
          </p>
        </div>

        {devBanner && (
          <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 space-y-1">
            <div className="font-bold">LOCAL DEVELOPMENT OTP MODE</div>
            <p>{devBanner.notice}</p>
            {devBanner.code && (
              <div className="font-mono text-base font-extrabold tracking-widest pt-1">
                DEV OTP: {devBanner.code}
              </div>
            )}
          </div>
        )}

        {errorBanner && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {errorBanner}
          </div>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Priya Sharma"
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-civic-500" /> Email Address (Email OTP Verification)
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                type="button"
                disabled={loading || !identifier || cooldown > 0}
                onClick={requestOtp}
                className="px-4 py-2.5 rounded-xl border border-civic-500 text-civic-600 dark:text-civic-400 text-xs font-semibold shrink-0 hover:bg-civic-500/10 disabled:opacity-50"
              >
                {cooldown > 0 ? `Resend (${cooldown}s)` : otpSent ? "Resend OTP" : "Send OTP"}
              </button>
            </div>
          </div>

          {otpSent && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">
                6-Digit Email OTP (Expires in 5 minutes • max 5 attempts)
              </label>
              <input
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="123456"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-widest"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              Password (optional, min 8 chars)
            </label>
            <input
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Set a password for fast future sign-in"
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              required
              checked={acceptPrivacyPolicy}
              onChange={(e) => setAcceptPrivacyPolicy(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I agree to the{" "}
              <Link href="/privacy" target="_blank" className="text-civic-600 font-semibold hover:underline">
                Civic Voice Privacy Policy
              </Link>{" "}
              and consent to receiving Email OTP and grievance tracking alerts.
            </span>
          </label>

          <button
            type="submit"
            disabled={loading || !otpSent || !acceptPrivacyPolicy}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-civic-600 to-indigo-600 text-white font-semibold text-sm shadow-glow disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {loading ? "Verifying & Creating Account..." : "Verify Email & Register"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          Already registered?{" "}
          <Link href="/login" className="text-civic-600 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
