"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { DemoBadge, StatusPill } from "@/components/ui/CivicBadges";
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
  departments: Array<{
    id: string;
    code: string;
    name: string;
    officialEmail: string | null;
    officialPhone: string | null;
    webhookUrl: string | null;
    verificationStatus: string;
    isDemo: boolean;
  }>;
  categories: Array<{
    id: string;
    slug: string;
    name: string;
    severityWeight: number;
    defaultDepartmentCode: string;
  }>;
  complaints: Array<{
    id: string;
    complaintCode: string;
    title: string;
    areaName: string;
    status: string;
    isOverdue: boolean;
    isHidden: boolean;
    isDemo: boolean;
    departmentId: string | null;
    category: { name: string };
    department: { name: string; code: string } | null;
  }>;
  notificationLogs: Array<{
    id: string;
    channel: string;
    deliveryStatus: string;
    providerMessageId: string | null;
    errorMessage: string | null;
    title: string;
    createdAt: string;
  }>;
  analyticsSummary: {
    totalComplaints: number;
    resolvedComplaints: number;
    pendingComplaints: number;
    overdueComplaints: number;
    emailSentCount: number;
    emailFailedCount: number;
  };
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
    forwardingMethod?: string;
    status: string;
    attemptCount: number;
    providerResponse: string | null;
    externalReferenceId?: string | null;
    preparedPayloadText?: string | null;
    acknowledgementNote?: string | null;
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
    msg91Configured?: boolean;
    devOtpMode: boolean;
    storageDriver: string;
  };
};

export default function AdminConsolePage() {
  const { user, authLoading, pushToast } = useApp();
  const [tab, setTab] = useState<
    "complaints" | "departments" | "sla" | "users" | "dispatch" | "notifications" | "moderation" | "audit"
  >("complaints");
  const [data, setData] = useState<AdminOverview | null>(null);
  const [expandedPacketId, setExpandedPacketId] = useState<string | null>(null);
  const [refMap, setRefMap] = useState<Record<string, string>>({});
  const [portalMap, setPortalMap] = useState<Record<string, string>>({});
  const [ackNoteMap, setAckNoteMap] = useState<Record<string, string>>({});
  const [deptEmailMap, setDeptEmailMap] = useState<Record<string, string>>({});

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

  const toggleUserActive = async (userId: string, isActive: boolean) => {
    const res = await fetch("/api/v1/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, isActive }),
    });
    if (res.ok) {
      pushToast(`User ${isActive ? "activated" : "suspended"}.`, "success");
      loadOverview();
    }
  };

  const updateComplaintAdmin = async (
    complaintId: string,
    patch: { departmentId?: string; isHidden?: boolean }
  ) => {
    const res = await fetch("/api/v1/admin/complaints", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ complaintId, ...patch }),
    });
    if (res.ok) {
      pushToast("Complaint record updated.", "success");
      loadOverview();
    } else {
      const j = await res.json().catch(() => null);
      pushToast(j?.error ?? "Could not update complaint.", "error");
    }
  };

  const saveDepartmentEmail = async (departmentId: string, currentEmail: string | null) => {
    const officialEmail = (deptEmailMap[departmentId] ?? currentEmail ?? "").trim();
    const res = await fetch("/api/v1/admin/departments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ departmentId, officialEmail }),
    });
    if (res.ok) {
      pushToast("Department contact updated.", "success");
      loadOverview();
    } else {
      const j = await res.json().catch(() => null);
      pushToast(j?.error ?? "Failed to update department.", "error");
    }
  };

  const retryDispatch = async (dispatchId?: string) => {
    const res = await fetch("/api/v1/admin/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dispatchId ? { action: "RETRY", dispatchId } : { action: "RETRY" }),
    });
    if (res.ok) {
      pushToast("Dispatch queue processed.", "success");
      loadOverview();
    }
  };

  const recordManualForward = async (dispatchId: string) => {
    const externalReferenceId = (refMap[dispatchId] ?? "").trim();
    const targetPortal = (portalMap[dispatchId] ?? "Namma Bengaluru (Sahaaya 2.0)").trim();
    if (!externalReferenceId) {
      pushToast("Enter the official government docket/reference ID first.", "error");
      return;
    }
    const res = await fetch("/api/v1/admin/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "MANUAL_FORWARD",
        dispatchId,
        targetPortal,
        externalReferenceId,
      }),
    });
    const j = await res.json().catch(() => null);
    if (res.ok) {
      pushToast("Manual government forwarding recorded.", "success");
      loadOverview();
    } else {
      pushToast(j?.error ?? "Failed to record forwarding.", "error");
    }
  };

  const recordGovtAck = async (dispatchId: string) => {
    const acknowledgementNote =
      (ackNoteMap[dispatchId] ?? "").trim() ||
      "Official department acknowledgement confirmed.";
    const res = await fetch("/api/v1/admin/dispatch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_ACKNOWLEDGEMENT",
        dispatchId,
        acknowledgementNote,
        externalReferenceId: (refMap[dispatchId] ?? "").trim() || undefined,
      }),
    });
    const j = await res.json().catch(() => null);
    if (res.ok) {
      pushToast("Department acknowledgement recorded.", "success");
      loadOverview();
    } else {
      pushToast(j?.error ?? "Failed to record acknowledgement.", "error");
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
        <p className="text-sm text-slate-500">Restricted to Platform &amp; Department Administrators.</p>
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
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1 flex items-center gap-2 flex-wrap">
            Master Administration Console
            {user?.isDemo && <DemoBadge isDemo />}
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
        <>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            {[
              { label: "Total Complaints", value: data.analyticsSummary.totalComplaints },
              { label: "Pending", value: data.analyticsSummary.pendingComplaints },
              { label: "Resolved", value: data.analyticsSummary.resolvedComplaints },
              { label: "Overdue", value: data.analyticsSummary.overdueComplaints },
              { label: "Emails Sent", value: data.analyticsSummary.emailSentCount },
              { label: "Emails Failed", value: data.analyticsSummary.emailFailedCount },
            ].map((k) => (
              <div key={k.label} className="glass-panel rounded-2xl p-3.5">
                <div className="text-xl font-display font-extrabold tabular-nums">{k.value}</div>
                <div className="text-[11px] text-slate-500">{k.label}</div>
              </div>
            ))}
          </div>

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
              MSG91 India SMS:{" "}
              <strong>{data.integrations.msg91Configured ? "Configured" : "Not Configured"}</strong>
            </span>
            <span>
              Local Dev OTP Mode:{" "}
              <strong>{data.integrations.devOtpMode ? "Active (Non-Prod)" : "Off"}</strong>
            </span>
            <span>
              Storage: <strong className="uppercase">{data.integrations.storageDriver}</strong>
            </span>
          </div>
        </>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { key: "complaints", label: "Complaints" },
          { key: "departments", label: "Departments & Categories" },
          { key: "users", label: "Users & RBAC" },
          { key: "dispatch", label: "Govt Dispatch Outbox" },
          { key: "notifications", label: "Email / SMS Delivery" },
          { key: "sla", label: "SLA Targets" },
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

      {data && tab === "complaints" && (
        <div className="glass-panel rounded-3xl p-6 space-y-3 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left border-b border-slate-200 dark:border-slate-800">
                <th className="py-2">ID</th>
                <th className="py-2">Issue &amp; Area</th>
                <th className="py-2">Status</th>
                <th className="py-2">Department</th>
                <th className="py-2 text-right">Visibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {data.complaints.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 font-mono font-bold text-civic-600">
                    <Link href={`/complaints/${c.id}`} className="hover:underline">
                      {c.complaintCode}
                    </Link>
                    <div className="mt-0.5">
                      <DemoBadge isDemo={c.isDemo} />
                    </div>
                  </td>
                  <td className="py-2.5 max-w-xs">
                    <div className="font-semibold truncate">{c.title}</div>
                    <div className="text-slate-500">
                      {c.category.name} • {c.areaName}
                    </div>
                  </td>
                  <td className="py-2.5">
                    <StatusPill status={c.status} isOverdue={c.isOverdue} />
                  </td>
                  <td className="py-2.5">
                    <select
                      value={c.departmentId ?? ""}
                      onChange={(e) =>
                        updateComplaintAdmin(c.id, { departmentId: e.target.value })
                      }
                      className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <option value="" disabled>
                        Select Dept
                      </option>
                      {data.departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.code} — {d.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => updateComplaintAdmin(c.id, { isHidden: !c.isHidden })}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      {c.isHidden ? "Unhide" : "Hide"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === "departments" && (
        <div className="space-y-6">
          <div className="glass-panel rounded-3xl p-6 space-y-3">
            <h2 className="font-display font-bold text-lg">Municipal Departments</h2>
            <div className="space-y-3">
              {data.departments.map((d) => (
                <div
                  key={d.id}
                  className="p-3.5 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      {d.code} — {d.name}
                      <DemoBadge isDemo={d.isDemo} />
                    </div>
                    <div className="text-slate-500">
                      Verification: {d.verificationStatus}
                      {d.webhookUrl ? ` • Webhook: ${d.webhookUrl}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={deptEmailMap[d.id] ?? d.officialEmail ?? ""}
                      onChange={(e) =>
                        setDeptEmailMap((m) => ({ ...m, [d.id]: e.target.value }))
                      }
                      placeholder="Official dispatch email"
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                    />
                    <button
                      type="button"
                      onClick={() => saveDepartmentEmail(d.id, d.officialEmail)}
                      className="px-3 py-1.5 rounded-xl bg-civic-600 text-white font-semibold"
                    >
                      Save Email
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-3xl p-6 space-y-3">
            <h2 className="font-display font-bold text-lg">Civic Categories ({data.categories.length})</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {data.categories.map((cat) => (
                <div
                  key={cat.id}
                  className="p-3 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 flex items-center justify-between"
                >
                  <div>
                    <div className="font-semibold">{cat.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Default Dept: {cat.defaultDepartmentCode}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-civic-500/10 text-civic-600">
                    Severity {cat.severityWeight}/10
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 font-semibold">
                    {u.fullName} {u.isDemo && <DemoBadge isDemo />}
                  </td>
                  <td className="py-2.5 font-mono">{u.email ?? "Hidden / None"}</td>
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
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleUserActive(u.id, !u.isActive)}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      {u.isActive ? "Suspend" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && tab === "dispatch" && (
        <div className="glass-panel rounded-3xl p-6 space-y-4">
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs space-y-1.5">
            <div className="font-bold text-amber-800 dark:text-amber-300">
              Official Bengaluru &amp; Karnataka Grievance Channel Governance
            </div>
            <p className="text-slate-700 dark:text-slate-300">
              Automated API forwarding to <strong>BBMP Citizen Services / Sahaaya 2.0</strong> (1533),{" "}
              <strong>Karnataka Janaspandana / iPGRS</strong> (1902), <strong>BWSSB CMS</strong> (1916),
              or <strong>BESCOM</strong> (1912) requires formal institutional API credentials from the{" "}
              <strong>Karnataka Centre for e-Governance (CeG)</strong> or agency IT division. Until
              configured, copy the formatted grievance packet below, submit via the official portal,
              and record the official docket reference ID.
            </p>
          </div>

          {data.dispatchRecords.map((d) => (
            <div
              key={d.id}
              className="p-4 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono font-bold text-civic-600">
                    {d.complaint.complaintCode} → {d.department.code} ({d.forwardingMethod ?? d.channel})
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Status: <strong>{d.status}</strong> • Attempts: {d.attemptCount}
                    {d.externalReferenceId ? ` • Govt Ref: ${d.externalReferenceId}` : ""}
                  </div>
                  {d.providerResponse && (
                    <div className="text-slate-500 mt-0.5">{d.providerResponse}</div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {d.preparedPayloadText && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPacketId(expandedPacketId === d.id ? null : d.id)
                      }
                      className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      {expandedPacketId === d.id ? "Hide Packet" : "View Official Packet"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => retryDispatch(d.id)}
                    className="px-3 py-1.5 rounded-xl border border-civic-500 text-civic-600 font-semibold"
                  >
                    Retry Auto-Dispatch
                  </button>
                </div>
              </div>

              {expandedPacketId === d.id && d.preparedPayloadText && (
                <div className="space-y-2">
                  <pre className="p-3 rounded-xl bg-slate-950 text-slate-100 text-[11px] overflow-x-auto whitespace-pre-wrap">
                    {d.preparedPayloadText}
                  </pre>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(d.preparedPayloadText!);
                      pushToast("Official grievance packet copied.", "success");
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-800 text-white text-[11px] font-semibold"
                  >
                    Copy Packet to Clipboard
                  </button>
                </div>
              )}

              {d.status !== "ACKNOWLEDGED" && (
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                  <select
                    value={portalMap[d.id] ?? "Namma Bengaluru (Sahaaya 2.0)"}
                    onChange={(e) =>
                      setPortalMap((m) => ({ ...m, [d.id]: e.target.value }))
                    }
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="Namma Bengaluru (Sahaaya 2.0)">BBMP Sahaaya 2.0</option>
                    <option value="Karnataka Janaspandana (iPGRS)">Karnataka iPGRS (1902)</option>
                    <option value="BWSSB CMS">BWSSB CMS (1916)</option>
                    <option value="BESCOM Mithra">BESCOM (1912)</option>
                  </select>
                  <input
                    value={refMap[d.id] ?? d.externalReferenceId ?? ""}
                    onChange={(e) =>
                      setRefMap((m) => ({ ...m, [d.id]: e.target.value }))
                    }
                    placeholder="Govt Docket / Ref ID"
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    value={ackNoteMap[d.id] ?? ""}
                    onChange={(e) =>
                      setAckNoteMap((m) => ({ ...m, [d.id]: e.target.value }))
                    }
                    placeholder="Acknowledgement / forwarding note"
                    className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => recordManualForward(d.id)}
                      className="flex-1 px-2.5 py-1.5 rounded-xl bg-civic-600 text-white font-semibold"
                    >
                      Mark Forwarded
                    </button>
                    <button
                      type="button"
                      onClick={() => recordGovtAck(d.id)}
                      className="flex-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-semibold"
                    >
                      Acknowledge
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {data && tab === "notifications" && (
        <div className="glass-panel rounded-3xl p-6 space-y-2 text-xs">
          {data.notificationLogs.length === 0 ? (
            <p className="text-slate-500">No external Email or SMS deliveries logged yet.</p>
          ) : (
            data.notificationLogs.map((n) => (
              <div
                key={n.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-100/70 dark:bg-slate-900/60"
              >
                <div>
                  <span className="font-mono font-bold mr-2">[{n.channel}]</span>
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded font-mono font-bold text-[10px] mr-2",
                      n.deliveryStatus === "SENT"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                    )}
                  >
                    {n.deliveryStatus}
                  </span>
                  <strong>{n.title}</strong>
                  {n.errorMessage && (
                    <div className="text-rose-600 dark:text-rose-400 mt-0.5">{n.errorMessage}</div>
                  )}
                </div>
                <div className="font-mono text-slate-500 text-[11px]">
                  {n.providerMessageId ? `ID: ${n.providerMessageId} • ` : ""}
                  {new Date(n.createdAt).toLocaleString("en-IN")}
                </div>
              </div>
            ))
          )}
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
