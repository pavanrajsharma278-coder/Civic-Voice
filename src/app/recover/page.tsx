"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Mail } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";

export default function RecoverPage() {
  const router = useRouter();
  const { pushToast } = useApp();
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [devBanner, setDevBanner] = useState<{ notice: string; code?: string } | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = async () => {
    setLoading(true);
    setErrorBanner(null);
    setDevBanner(null);
    try {
      const res = await fetch("/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, channel: "EMAIL", purpose: "PASSWORD_RESET" }),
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

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/v1/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, channel: "EMAIL", otpCode, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json.error ?? "Recovery failed";
        setErrorBanner(msg);
        pushToast(msg, "error");
        return;
      }
      pushToast("Password updated and prior sessions revoked. Please sign in.", "success");
      router.push("/login");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-1">
          <KeyRound className="w-8 h-8 text-civic-600 mx-auto" />
          <h1 className="font-display font-bold text-2xl">Account Recovery</h1>
          <p className="text-xs text-slate-500">
            Reset your password via verified Email OTP (valid 5 minutes). All active sessions will be revoked.
          </p>
        </div>

        {devBanner && (
          <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            <strong>LOCAL DEV OTP:</strong> {devBanner.code}
          </div>
        )}

        {errorBanner && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
            {errorBanner}
          </div>
        )}

        <form onSubmit={submitRecovery} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-civic-500" /> Registered Email Address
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
                onClick={sendOtp}
                className="px-4 py-2.5 rounded-xl border border-civic-500 text-civic-600 text-xs font-semibold disabled:opacity-50"
              >
                {cooldown > 0 ? `Resend (${cooldown}s)` : otpSent ? "Resend OTP" : "Send OTP"}
              </button>
            </div>
          </div>

          {otpSent && (
            <>
              <input
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit Email OTP"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-widest"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New strong password (min 8 chars)"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-civic-600 text-white font-semibold text-sm disabled:opacity-50"
              >
                {loading ? "Updating Password..." : "Reset Password"}
              </button>
            </>
          )}
        </form>
        <div className="text-center text-xs">
          <Link href="/login" className="text-civic-600 hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
