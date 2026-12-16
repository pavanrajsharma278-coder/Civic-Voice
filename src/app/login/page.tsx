"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound, Mail, Phone, ShieldCheck, Sparkles } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { cn } from "@/lib/utils";

const SHOW_DEMO_LOGIN =
  process.env.NODE_ENV !== "production" ||
  process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === "true";

const DEMO_ACCOUNTS = [
  { label: "Citizen (Ananya)", email: "citizen@civicvoice.local", role: "CITIZEN" },
  { label: "Officer (South Zone)", email: "officer.south@civicvoice.local", role: "OFFICER" },
  { label: "Dept Admin (Roads)", email: "dept.roads@civicvoice.local", role: "DEPARTMENT_ADMIN" },
  { label: "Contractor (Infra)", email: "contractor.infra@civicvoice.local", role: "CONTRACTOR" },
  { label: "Platform Admin", email: "admin@civicvoice.local", role: "PLATFORM_ADMIN" },
];

export default function LoginPage() {
  const router = useRouter();
  const { refreshUser, pushToast } = useApp();

  const [mode, setMode] = useState<"password" | "otp">("password");
  const [channel, setChannel] = useState<"EMAIL" | "SMS">("EMAIL");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [devBanner, setDevBanner] = useState<{ notice: string; code?: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const redirectByRole = (role?: string) => {
    if (role === "PLATFORM_ADMIN") router.push("/admin");
    else if (role === "OFFICER" || role === "DEPARTMENT_ADMIN") router.push("/officer");
    else if (role === "CONTRACTOR") router.push("/contractor");
    else router.push("/dashboard");
  };

  const handleRequestOtp = async () => {
    setLoading(true);
    setDevBanner(null);
    try {
      const res = await fetch("/api/v1/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, channel, purpose: "LOGIN" }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error ?? "Failed to request OTP", "error");
        return;
      }
      setOtpRequested(true);
      if (json.data?.provider === "LOCAL_DEV_MODE") {
        setDevBanner({ notice: json.data.notice, code: json.data.devCode });
      } else {
        pushToast(json.data.notice, "success");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload =
        mode === "otp"
          ? { identifier, channel, otpCode }
          : { identifier, password };
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error ?? "Login failed.", "error");
        return;
      }
      await refreshUser();
      pushToast(`Welcome back, ${json.data.user.displayName}`, "success");
      redirectByRole(json.data.user.role);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (email: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: email, password: "CivicVoice@2026!" }),
      });
      const json = await res.json();
      if (res.ok) {
        await refreshUser();
        pushToast(`Signed in as ${json.data.user.displayName}`, "success");
        redirectByRole(json.data.user.role);
      } else {
        pushToast(json.error ?? "Demo login failed.", "error");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 space-y-6">
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6 shadow-glass dark:shadow-glass-dark">
        <div className="space-y-1 text-center">
          <div className="w-11 h-11 rounded-2xl bg-civic-600 text-white flex items-center justify-center mx-auto mb-3 shadow-glow">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            Sign In to Civic Voice
          </h1>
          <p className="text-xs text-slate-500">
            Access your citizen dashboard, officer queue, contractor portal, or admin console.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode("password")}
            className={cn(
              "py-2 rounded-xl text-xs font-semibold transition-colors",
              mode === "password"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500"
            )}
          >
            Password Login
          </button>
          <button
            type="button"
            onClick={() => setMode("otp")}
            className={cn(
              "py-2 rounded-xl text-xs font-semibold transition-colors",
              mode === "otp"
                ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500"
            )}
          >
            OTP Login
          </button>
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "otp" && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setChannel("EMAIL")}
                className={cn(
                  "flex-1 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5",
                  channel === "EMAIL"
                    ? "bg-civic-600 text-white border-civic-600"
                    : "border-slate-200 dark:border-slate-700"
                )}
              >
                <Mail className="w-3.5 h-3.5" /> Email
              </button>
              <button
                type="button"
                onClick={() => setChannel("SMS")}
                className={cn(
                  "flex-1 py-2 rounded-xl text-xs font-semibold border inline-flex items-center justify-center gap-1.5",
                  channel === "SMS"
                    ? "bg-civic-600 text-white border-civic-600"
                    : "border-slate-200 dark:border-slate-700"
                )}
              >
                <Phone className="w-3.5 h-3.5" /> Mobile SMS
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1.5">
              {mode === "otp" && channel === "SMS"
                ? "Mobile Number (e.g. 9880000001 or +919880000001)"
                : "Email Address or Mobile Number"}
            </label>
            <input
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={
                mode === "otp" && channel === "SMS"
                  ? "+919880000001"
                  : "citizen@civicvoice.local"
              }
              className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          {mode === "password" ? (
            <div>
              <div className="flex justify-between mb-1.5">
                <label className="text-xs font-semibold">Password</label>
                <Link href="/recover" className="text-xs text-civic-600 hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={loading || !identifier}
                onClick={handleRequestOtp}
                className="w-full py-2.5 rounded-xl border border-civic-500 text-civic-600 dark:text-civic-400 text-xs font-semibold hover:bg-civic-500/10 disabled:opacity-50"
              >
                {otpRequested ? "Resend OTP" : "Send Verification OTP"}
              </button>
              {otpRequested && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">6-Digit OTP</label>
                  <input
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono tracking-widest"
                  />
                </div>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (mode === "otp" && !otpRequested)}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-civic-600 to-indigo-600 text-white font-semibold text-sm shadow-glow disabled:opacity-50 inline-flex items-center justify-center gap-2"
          >
            <KeyRound className="w-4 h-4" />
            {loading ? "Authenticating..." : "Sign In"}
          </button>
        </form>

        <p className="text-center text-xs text-slate-500">
          New citizen?{" "}
          <Link href="/register" className="text-civic-600 font-semibold hover:underline">
            Register with OTP
          </Link>
        </p>
      </div>

      {/* Quick Demo Persona Switcher (disabled in production unless explicitly enabled) */}
      {SHOW_DEMO_LOGIN && (
        <div className="glass-panel rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
            <Sparkles className="w-3.5 h-3.5" /> Demonstration Environment Quick Access
          </div>
          <p className="text-[11px] text-slate-500">
            One-click sign-in for seeded demo personas (Password:{" "}
            <code className="font-mono">CivicVoice@2026!</code>).
          </p>
          <div className="flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => handleDemoLogin(acc.email)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-civic-600 hover:text-white text-xs font-medium transition-colors"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
