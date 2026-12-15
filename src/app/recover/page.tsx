"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";

export default function RecoverPage() {
  const router = useRouter();
  const { pushToast } = useApp();
  const [channel, setChannel] = useState<"EMAIL" | "SMS">("EMAIL");
  const [identifier, setIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devBanner, setDevBanner] = useState<{ notice: string; code?: string } | null>(null);

  const sendOtp = async () => {
    const res = await fetch("/api/v1/auth/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, channel, purpose: "PASSWORD_RESET" }),
    });
    const json = await res.json();
    if (!res.ok) {
      pushToast(json.error ?? "Failed to send OTP", "error");
      return;
    }
    setOtpSent(true);
    if (json.data?.provider === "LOCAL_DEV_MODE") {
      setDevBanner({ notice: json.data.notice, code: json.data.devCode });
    } else {
      pushToast(json.data.notice, "success");
    }
  };

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/auth/recover", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ identifier, channel, otpCode, newPassword }),
    });
    const json = await res.json();
    if (!res.ok) {
      pushToast(json.error ?? "Recovery failed", "error");
      return;
    }
    pushToast("Password updated and prior sessions revoked. Please sign in.", "success");
    router.push("/login");
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-1">
          <KeyRound className="w-8 h-8 text-civic-600 mx-auto" />
          <h1 className="font-display font-bold text-2xl">Account Recovery</h1>
          <p className="text-xs text-slate-500">
            Reset your password via verified OTP. All active sessions will be revoked.
          </p>
        </div>

        {devBanner && (
          <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300">
            <strong>LOCAL DEV OTP:</strong> {devBanner.code}
          </div>
        )}

        <form onSubmit={submitRecovery} className="space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setChannel("EMAIL")}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                channel === "EMAIL" ? "bg-civic-600 text-white border-civic-600" : ""
              }`}
            >
              Email
            </button>
            <button
              type="button"
              onClick={() => setChannel("SMS")}
              className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                channel === "SMS" ? "bg-civic-600 text-white border-civic-600" : ""
              }`}
            >
              Mobile SMS
            </button>
          </div>

          <div className="flex gap-2">
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={channel === "EMAIL" ? "Email address" : "+919880000001"}
              className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
            <button
              type="button"
              onClick={sendOtp}
              className="px-4 py-2.5 rounded-xl border border-civic-500 text-civic-600 text-xs font-semibold"
            >
              Send OTP
            </button>
          </div>

          {otpSent && (
            <>
              <input
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit OTP"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono"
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
                className="w-full py-3 rounded-xl bg-civic-600 text-white font-semibold text-sm"
              >
                Reset Password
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
