"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { cn } from "@/lib/utils";

type AdminOverview = {
  users: Array<{
    id: string;
    fullName: string;
    email: string | null;
    role: string;
    isActive: boolean;
    isDemo: boolean;
  }>;
  slaPolicies: Array<{
    id: string;
    categoryId: string;
    acknowledgementHours: number;
    inspectionHours: number;
    resolutionHours: number;
    category: { name: string };
  }>;
  moderationReports: Array<{
    id: string;
    reason: string;
    details: string | null;
    status: string;
    reporter: { displayName: string };
    complaint: { complaintCode: string; title: string } | null;
    comment: { body: string } | null;
  }>;
  dispatchRecords: Array<{
    id: string;
    channel: string;
    status: string;
    attemptCount: number;
    providerResponse: string | null;
    complaint: { complaintCode: string; title: string };
    department: { name: string; code: string };
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    actorRole: string | null;
    createdAt: string;
    actor: { displayName: string } | null;
  }>;
  integrations: {
    resendConfigured: boolean;
    twilioConfigured: boolean;
    devOtpMode: boolean;
    storageDriver: string;
  };
};

export default function AdminConsolePage() {
  const { user, authLoading, pushToast } = useApp();
  const [tab, setTab] = useState<"sla" | "users" | "dispatch" | "moderation" | "audit">("sla");
  const [data, setData] = useState<AdminOverview | null>(null);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/v1/admin/overview", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setData(json.data);
    }
  }, []);

  useEffect(() => {
    if (user && ["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"].includes(user.role)) {
      loadOverview();
    }
  }, [user, loadOverview]);

  const updateSla = async (
    categoryId: string,
    acknowledgementHours: number,
    inspectionHours: number,
    resolutionHours: number
  ) => {
    const res = await fetch("/api/v1/admin/sla", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        categoryId,
        acknowledgementHours,
        inspectionHours,
        resolutionHours,
      }),
    });
    if (res.ok) {
      pushToast("SLA Policy updated.", "success");
      loadOverview();
    } else {
      const j = await res.json();
      pushToast(j.error ?? "Failed to update SLA", "error");
    }
  };

  const updateUserRole = async (userId: string, role: string) => {
    const res = await fetch("/api/v1/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, role }),
    });
    if (res.ok) {
      pushToast("User role updated.", "success");
      loadOverview();
    }
  };

  const retryDispatch = async (dispatchId?: string) => {
    const res = await fetch("/api/v1/admin/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dispatchId ? { dispatchId } : {}),
    });
    if (res.ok) {
      pushToast("Dispatch queue processed.", "success");
      loadOverview();
    }
  };

  const runCronSweep = async () => {
    const res = await fetch("/api/v1/internal/cron/sweep", { method: "POST" });
    if (res.ok) {
      const json = await res.json();
      pushToast(
        `SLA Sweep complete: ${json.data.slaSweep.newlyFlagged} newly overdue flagged.`,
        "success"
      );
      loadOverview();
    }
  };

  const reviewModeration = async (reportId: string, action: "HIDE_TARGET" | "DISMISS") => {
    const res = await fetch("/api/v1/admin/moderation", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, action }),
    });
    if (res.ok) {
      pushToast("Moderation decision recorded.", "success");
      loadOverview();
    }
  };

  if (!authLoading && (!user || !["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"].includes(user.role))) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center glass-panel rounded-3xl mt-12 p-8 space-y-4">
        <ShieldCheck className="w-10 h-10 text-civic-600 mx-auto" />
        <h1 className="font-display font-bold text-2xl">Master Administration Console</h1>
        <p className="text-sm text-slate-500">Restricted to Platform & Department Administrators.</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold">
          Sign In as Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-civic-600 font-semibold">
            Central Governance Control
          </span>
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1">
            Master Administration Console
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={runCronSweep}
            className="px-3.5 py-2 rounded-xl glass-panel text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Run SLA Overdue Sweep
          </button>
          <a
            href="/api/v1/admin/export?format=csv"
            className="px-3.5 py-2 rounded-xl bg-civic-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </a>
          <a
            href="/api/v1/admin/export?format=json"
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </a>
        </div>
      </div>

      {data && (
        <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-4 text-xs">
          <span>
            Resend Email:{" "}
            <strong>{data.integrations.resendConfigured ? "Configured" : "Not Configured"}</strong>
          </span>
          <span>
            Twilio SMS:{" "}
            <strong>{data.integrations.twilioConfigured ? "Configured" : "Not Configured"}</strong>
          </span>
          <span>
            Local Dev OTP Mode:{" "}
            <strong>{data.integrations.devOtpMode ? "Active (Non-Prod)" : "Off"}</strong>
          </span>
          <span>
            Storage: <strong className="uppercase">{data.integrations.storageDriver}</strong>
          </span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { key: "sla", label: "SLA Targets" },
          { key: "users", label: "Users & RBAC" },
          { key: "dispatch", label: "Dispatch Outbox" },
          { key: "moderation", label: "Moderation Queue" },
          { key: "audit", label: "Audit Logs" },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as typeof tab)}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-semibold border",
              tab === t.key
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "glass-panel"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {data && tab === "sla" && (
        <div className="glass-panel rounded-3xl p-6 space-y-3 overflow-x-auto">
          <p className="text-xs text-slate-500">
            Configure indicative platform SLA targets (hours) per category.
          </p>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b border-slate-200 dark:border-slate-800">
                <th className="py-2">Category</th>
                <th className="py-2">Ack (h)</th>
                <th className="py-2">Inspect (h)</th>
                <th className="py-2">Resolve (h)</th>
                <th className="py-2 text-right">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {data.slaPolicies.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 font-semibold">{p.category.name}</td>
                  <td className="py-2.5 font-mono">{p.acknowledgementHours}h</td>
                  <td className="py-2.5 font-mono">{p.inspectionHours}h</td>
                  <td className="py-2.5 font-mono">{p.resolutionHours}h</td>
                  <td className="py-2.5 text-right">
                    <button
                      onClick={() =>
                        updateSla(
                          p.categoryId,
                          p.acknowledgementHours,
                          p.inspectionHours,
                          Math.max(12, p.resolutionHours - 12)
                        )
                      }
                      className="text-civic-600 hover:underline font-semibold"
                    >
                      Tighten (-12h)
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === "users" && (
        <div className="glass-panel rounded-3xl p-6 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b border-slate-200 dark:border-slate-800">
                <th className="py-2">Name</th>
                <th className="py-2">Email</th>
                <th className="py-2">Role</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 font-semibold">{u.fullName}</td>
                  <td className="py-2.5 font-mono">{u.email ?? "Phone Only"}</td>
                  <td className="py-2.5">
                    <select
                      value={u.role}
                      onChange={(e) => updateUserRole(u.id, e.target.value)}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      {["CITIZEN", "OFFICER", "DEPARTMENT_ADMIN", "CONTRACTOR", "PLATFORM_ADMIN"].map(
                        (r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        )
                      )}
                    </select>
                  </td>
                  <td className="py-2.5">{u.isActive ? "Active" : "Suspended"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === "dispatch" && (
        <div className="glass-panel rounded-3xl p-6 space-y-3">
          {data.dispatchRecords.map((d) => (
            <div
              key={d.id}
              className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <div className="font-mono font-bold text-civic-600">
                  {d.complaint.complaintCode} → {d.department.code} ({d.channel})
                </div>
                <div className="text-slate-600 dark:text-slate-400">
                  Status: <strong>{d.status}</strong> • Attempts: {d.attemptCount} •{" "}
                  {d.providerResponse}
                </div>
              </div>
              <button
                onClick={() => retryDispatch(d.id)}
                className="px-3 py-1.5 rounded-xl border border-civic-500 text-civic-600 font-semibold"
              >
                Retry Dispatch
              </button>
            </div>
          ))}
        </div>
      )}

      {data && tab === "moderation" && (
        <div className="glass-panel rounded-3xl p-6 space-y-3">
          {data.moderationReports.length === 0 ? (
            <p className="text-xs text-slate-500">No moderation reports in queue.</p>
          ) : (
            data.moderationReports.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-bold">
                    {m.reason} ({m.status})
                  </div>
                  <div className="text-slate-500">
                    Reported by {m.reporter.displayName} • Target:{" "}
                    {m.complaint?.complaintCode ?? m.comment?.body}
                  </div>
                </div>
                {m.status === "OPEN" && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => reviewModeration(m.id, "HIDE_TARGET")}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-semibold"
                    >
                      Hide Content
                    </button>
                    <button
                      onClick={() => reviewModeration(m.id, "DISMISS")}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {data && tab === "audit" && (
        <div className="glass-panel rounded-3xl p-6 space-y-2 text-xs">
          {data.auditLogs.map((a) => (
            <div
              key={a.id}
              className="flex justify-between gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/60"
            >
              <span>
                <strong className="font-mono">{a.action}</strong> ({a.entityType}) by{" "}
                {a.actor?.displayName ?? "System"} [{a.actorRole ?? "SYSTEM"}]
              </span>
              <span className="font-mono text-slate-500">
                {new Date(a.createdAt).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
