"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, MapPin, Upload, Wrench } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { SlaCountdownBadge, StatusPill } from "@/components/ui/CivicBadges";

type WorkOrder = {
  id: string;
  instructions: string;
  progressNotes: string | null;
  deadlineAt: string;
  status: string;
  project: { title: string; budgetLabel: string | null } | null;
  complaint: {
    id: string;
    complaintCode: string;
    title: string;
    areaName: string;
    latitude: number;
    longitude: number;
    status: string;
    isOverdue: boolean;
    category: { name: string };
    media: Array<{ id: string; stage: string; url: string; originalFilename: string }>;
  };
};

export default function ContractorPortalPage() {
  const { user, authLoading, pushToast } = useApp();
  const [orders, setOrders] = useState<WorkOrder[]>([]);
  const [analytics, setAnalytics] = useState({
    totalAssigned: 0,
    inProgress: 0,
    completedCount: 0,
    verifiedCount: 0,
    onTimeRate: 100,
  });
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [beforeMap, setBeforeMap] = useState<Record<string, string[]>>({});
  const [afterMap, setAfterMap] = useState<Record<string, string[]>>({});

  const loadOrders = useCallback(async () => {
    const res = await fetch("/api/v1/contractor/work-orders", { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setOrders(json.data.workOrders ?? []);
      setAnalytics(json.data.analytics);
    }
  }, []);

  useEffect(() => {
    if (user && ["CONTRACTOR", "PLATFORM_ADMIN"].includes(user.role)) {
      loadOrders();
    }
  }, [user, loadOrders]);

  const uploadEvidence = async (
    workId: string,
    kind: "before" | "after",
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok) {
      pushToast(json.error ?? "Upload failed", "error");
      return;
    }
    if (kind === "before") {
      setBeforeMap((m) => ({ ...m, [workId]: [...(m[workId] ?? []), json.data.media.id] }));
    } else {
      setAfterMap((m) => ({ ...m, [workId]: [...(m[workId] ?? []), json.data.media.id] }));
    }
    pushToast(`Uploaded ${kind} site photo.`, "success");
  };

  const submitUpdate = async (
    workAssignmentId: string,
    action: "START_WORK" | "UPDATE_PROGRESS" | "SUBMIT_COMPLETION"
  ) => {
    const progressNotes = notesMap[workAssignmentId] || "Site update recorded by contractor.";
    const res = await fetch("/api/v1/contractor/work-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workAssignmentId,
        action,
        progressNotes,
        beforeMediaIds: beforeMap[workAssignmentId] ?? [],
        afterMediaIds: afterMap[workAssignmentId] ?? [],
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      pushToast(json.error ?? "Update failed", "error");
      return;
    }
    pushToast("Work order progress updated!", "success");
    await loadOrders();
  };

  if (!authLoading && (!user || !["CONTRACTOR", "PLATFORM_ADMIN"].includes(user.role))) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center glass-panel rounded-3xl mt-12 p-8 space-y-4">
        <Wrench className="w-10 h-10 text-civic-600 mx-auto" />
        <h1 className="font-display font-bold text-2xl">Contractor Work Portal</h1>
        <p className="text-sm text-slate-500">Sign in with an authorized Contractor account.</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <span className="text-xs font-mono uppercase tracking-wider text-civic-600 font-semibold flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5" /> Field Execution & Before/After Verification
        </span>
        <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1">
          Contractor Work Orders
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {user?.contractorProfile?.companyName ?? "Authorized Contractor"}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Total Work Orders", value: analytics.totalAssigned },
          { label: "Active / In Progress", value: analytics.inProgress },
          { label: "Completed", value: analytics.completedCount },
          { label: "Officer Verified", value: analytics.verifiedCount },
          { label: "On-Time Rate", value: `${analytics.onTimeRate}%` },
        ].map((k) => (
          <div key={k.label} className="glass-panel rounded-2xl p-4">
            <div className="text-2xl font-display font-extrabold tabular-nums">{k.value}</div>
            <div className="text-xs text-slate-500">{k.label}</div>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {orders.map((w) => (
          <div key={w.id} className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs font-bold text-civic-600">
                  {w.complaint.complaintCode}
                </span>
                <StatusPill status={w.complaint.status} isOverdue={w.complaint.isOverdue} />
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                  Work: {w.status}
                </span>
              </div>
              <SlaCountdownBadge resolutionDueAt={w.deadlineAt} status={w.complaint.status} />
            </div>

            <div>
              <Link
                href={`/complaints/${w.complaint.id}`}
                className="font-display font-bold text-lg hover:text-civic-600"
              >
                {w.complaint.title}
              </Link>
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                <MapPin className="w-3.5 h-3.5" /> {w.complaint.areaName} ({w.complaint.latitude},{" "}
                {w.complaint.longitude})
                {w.project ? ` • Project: ${w.project.title}` : ""}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                <strong>Instructions:</strong> {w.instructions}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
              <input
                value={notesMap[w.id] ?? w.progressNotes ?? ""}
                onChange={(e) => setNotesMap((m) => ({ ...m, [w.id]: e.target.value }))}
                placeholder="Work progress & completion remarks..."
                className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />

              <div className="flex gap-2">
                <label className="flex-1 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-center cursor-pointer">
                  <Upload className="w-3.5 h-3.5 inline mr-1" />
                  Before ({(beforeMap[w.id] ?? []).length})
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => uploadEvidence(w.id, "before", e)}
                    className="hidden"
                  />
                </label>
                <label className="flex-1 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-center cursor-pointer">
                  <Upload className="w-3.5 h-3.5 inline mr-1" />
                  After ({(afterMap[w.id] ?? []).length})
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => uploadEvidence(w.id, "after", e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => submitUpdate(w.id, "START_WORK")}
                  className="px-3 py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold"
                >
                  Start / Log Progress
                </button>
                <button
                  onClick={() => submitUpdate(w.id, "SUBMIT_COMPLETION")}
                  className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Submit Completion
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
