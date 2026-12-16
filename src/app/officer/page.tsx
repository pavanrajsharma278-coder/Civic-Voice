"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, CheckCircle2, ClipboardList, Flame, ShieldCheck, Upload } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { CviBadge, DemoBadge, SlaCountdownBadge, StatusPill } from "@/components/ui/CivicBadges";
import { cn } from "@/lib/utils";

type OfficerComplaint = {
  id: string;
  complaintCode: string;
  title: string;
  areaName: string;
  status: string;
  isOverdue: boolean;
  isDemo?: boolean;
  voiceIndexScore: number;
  escalationLevel: string;
  resolutionDueAt: string | null;
  category: { name: string; slug?: string };
  ward: { name: string; wardNumber: number } | null;
  department: { name: string; code: string } | null;
  assignedOfficer: { id: string; user: { displayName: string } } | null;
  assignedContractor: { id: string; companyName: string } | null;
};

export default function OfficerPortalPage() {
  const { user, authLoading, pushToast } = useApp();
  const [filter, setFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [areaFilter, setAreaFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categories, setCategories] = useState<Array<{ slug: string; name: string }>>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [complaints, setComplaints] = useState<OfficerComplaint[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    assignedToMe: 0,
    newUnacknowledged: 0,
    overdue: 0,
    highPriority: 0,
  });
  const [contractors, setContractors] = useState<Array<{ id: string; companyName: string }>>([]);
  const [officers, setOfficers] = useState<
    Array<{ id: string; designation: string; user: { displayName: string } }>
  >([]);
  const [activeComplaint, setActiveComplaint] = useState<OfficerComplaint | null>(null);
  const [note, setNote] = useState("");
  const [selectedOfficerId, setSelectedOfficerId] = useState("");
  const [selectedContractorId, setSelectedContractorId] = useState("");
  const [uploadedMediaIds, setUploadedMediaIds] = useState<string[]>([]);

  const loadQueue = useCallback(async () => {
    const params = new URLSearchParams({ filter });
    if (categoryFilter !== "ALL") params.set("category", categoryFilter);
    if (areaFilter !== "ALL") params.set("area", areaFilter);
    if (statusFilter !== "ALL") params.set("status", statusFilter);

    const res = await fetch(`/api/v1/officer/queue?${params.toString()}`, { cache: "no-store" });
    if (res.ok) {
      const json = await res.json();
      setComplaints(json.data.complaints ?? []);
      setStats(json.data.stats);
      setContractors(json.data.contractors ?? []);
      setOfficers(json.data.officers ?? []);
      setCategories(json.data.categories ?? []);
      setAreas(json.data.areas ?? []);
    }
  }, [filter, categoryFilter, areaFilter, statusFilter]);

  useEffect(() => {
    if (user && ["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"].includes(user.role)) {
      loadQueue();
    }
  }, [user, loadQueue]);

  const handleUploadActionPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
    const json = await res.json();
    if (res.ok) {
      setUploadedMediaIds((prev) => [...prev, json.data.media.id]);
      pushToast("Field evidence uploaded.", "success");
    } else {
      pushToast(json.error ?? "Upload failed", "error");
    }
  };

  const triggerTransition = async (toStatus: string) => {
    if (!activeComplaint) return;
    const res = await fetch(`/api/v1/complaints/${activeComplaint.id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toStatus,
        note: note || `Officer updated stage to ${toStatus.replaceAll("_", " ")}`,
        assignedOfficerId: selectedOfficerId || undefined,
        assignedContractorId: selectedContractorId || undefined,
        mediaIds: uploadedMediaIds,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      pushToast(json.error ?? "Transition rejected", "error");
      return;
    }
    pushToast(`Updated ${activeComplaint.complaintCode} → ${toStatus}`, "success");
    setNote("");
    setUploadedMediaIds([]);
    setActiveComplaint(null);
    await loadQueue();
  };

  if (!authLoading && (!user || !["OFFICER", "DEPARTMENT_ADMIN", "PLATFORM_ADMIN"].includes(user.role))) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center glass-panel rounded-3xl mt-12 p-8 space-y-4">
        <ShieldCheck className="w-10 h-10 text-civic-600 mx-auto" />
        <h1 className="font-display font-bold text-2xl">Officer Jurisdiction Portal</h1>
        <p className="text-sm text-slate-500">
          Restricted to authorized Municipal Officers, Department Admins, and Platform Admins.
        </p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold">
          Sign In as Officer
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-civic-600 font-semibold flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5" /> Jurisdiction-Scoped Command Center
          </span>
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1 flex items-center gap-2 flex-wrap">
            Officer Grievance Operations
            {user?.isDemo && <DemoBadge isDemo />}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {user?.officerProfile?.designation ?? user?.role} • Acknowledge, inspect, assign
            contractors, and verify field resolutions.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "In Jurisdiction", value: stats.total },
          { label: "Assigned to Me", value: stats.assignedToMe },
          { label: "Needs Acknowledgement", value: stats.newUnacknowledged },
          { label: "High CVI Priority", value: stats.highPriority },
          { label: "Overdue SLAs", value: stats.overdue },
        ].map((s) => (
          <div key={s.label} className="glass-panel rounded-2xl p-4">
            <div className="text-2xl font-display font-extrabold tabular-nums">{s.value}</div>
            <div className="text-xs text-slate-500">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        {[
          { key: "ALL", label: "All Jurisdiction" },
          { key: "NEW", label: "New / Unacknowledged" },
          { key: "ASSIGNED", label: "Assigned to Me" },
          { key: "PRIORITY", label: "High Community Attention" },
          { key: "OVERDUE", label: "Overdue" },
        ].map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "px-4 py-2 rounded-xl text-xs font-semibold border",
              filter === f.key
                ? "bg-civic-600 text-white border-civic-600"
                : "glass-panel text-slate-700 dark:text-slate-200"
            )}
          >
            {f.label}
          </button>
        ))}

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold"
          aria-label="Filter by category"
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={areaFilter}
          onChange={(e) => setAreaFilter(e.target.value)}
          className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold"
          aria-label="Filter by location"
        >
          <option value="ALL">All Locations</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl glass-panel text-xs font-semibold"
          aria-label="Filter by status"
        >
          <option value="ALL">All Statuses</option>
          {[
            "ROUTING_INITIATED",
            "DEPARTMENT_DELIVERY_CONFIRMED",
            "DEPARTMENT_ACKNOWLEDGED",
            "OFFICER_ASSIGNED",
            "INVESTIGATION_STARTED",
            "ACTION_INITIATED",
            "INFO_REQUESTED",
            "RESOLUTION_SUBMITTED",
            "CITIZEN_VERIFICATION",
            "CLOSED",
            "REJECTED",
          ].map((st) => (
            <option key={st} value={st}>
              {st.replaceAll("_", " ")}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          {complaints.map((c) => (
            <div
              key={c.id}
              className={cn(
                "glass-panel rounded-2xl p-4 space-y-2.5 border transition-all cursor-pointer",
                activeComplaint?.id === c.id ? "border-civic-500 ring-2 ring-civic-500/20" : ""
              )}
              onClick={() => setActiveComplaint(c)}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-civic-600">{c.complaintCode}</span>
                  <DemoBadge isDemo={c.isDemo} />
                </div>
                <StatusPill status={c.status} isOverdue={c.isOverdue} />
              </div>
              <div className="font-display font-bold text-sm">{c.title}</div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {c.category.name} • {c.areaName}
                </span>
                <div className="flex items-center gap-2">
                  <CviBadge score={c.voiceIndexScore} escalationLevel={c.escalationLevel} />
                  <SlaCountdownBadge resolutionDueAt={c.resolutionDueAt} status={c.status} />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-5">
          {activeComplaint ? (
            <div className="glass-panel rounded-3xl p-6 space-y-4 sticky top-20">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold text-civic-600">
                  {activeComplaint.complaintCode}
                </span>
                <Link
                  href={`/complaints/${activeComplaint.id}`}
                  className="text-xs font-semibold text-civic-600 hover:underline"
                >
                  Open Full Audit →
                </Link>
              </div>
              <h2 className="font-display font-bold text-lg">{activeComplaint.title}</h2>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Investigation / Action Notes
                </label>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Enter official inspection findings, crew details, or verification remarks..."
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Assign Officer</label>
                  <select
                    value={selectedOfficerId}
                    onChange={(e) => setSelectedOfficerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">Self / Current</option>
                    {officers.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.user.displayName} ({o.designation})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Assign Contractor</label>
                  <select
                    value={selectedContractorId}
                    onChange={(e) => setSelectedContractorId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="">Optional Contractor</option>
                    {contractors.map((ct) => (
                      <option key={ct.id} value={ct.id}>
                        {ct.companyName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs cursor-pointer">
                <Upload className="w-4 h-4 text-civic-500" />
                Attach Action / Resolution Photo ({uploadedMediaIds.length} ready)
                <input type="file" accept="image/*" onChange={handleUploadActionPhoto} className="hidden" />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  onClick={() => triggerTransition("DEPARTMENT_ACKNOWLEDGED")}
                  className="py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25"
                >
                  Acknowledge
                </button>
                <button
                  onClick={() => triggerTransition("OFFICER_ASSIGNED")}
                  className="py-2 rounded-xl bg-civic-500/15 text-civic-700 dark:text-civic-300 text-xs font-semibold hover:bg-civic-500/25"
                >
                  Assign Officer
                </button>
                <button
                  onClick={() => triggerTransition("INVESTIGATION_STARTED")}
                  className="py-2 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/25"
                >
                  Start Investigation
                </button>
                <button
                  onClick={() => triggerTransition("ACTION_INITIATED")}
                  className="py-2 rounded-xl bg-purple-500/15 text-purple-700 dark:text-purple-300 text-xs font-semibold hover:bg-purple-500/25"
                >
                  Initiate Action
                </button>
                <button
                  onClick={() => triggerTransition("RESOLUTION_SUBMITTED")}
                  className="py-2 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/25"
                >
                  Submit Resolution
                </button>
                <button
                  onClick={() => triggerTransition("CITIZEN_VERIFICATION")}
                  className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 inline-flex items-center justify-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Request Citizen Verify
                </button>
                <button
                  onClick={() => triggerTransition("INFO_REQUESTED")}
                  className="py-2 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25"
                >
                  Request Additional Info
                </button>
                <button
                  onClick={() => triggerTransition("REJECTED")}
                  className="py-2 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-500/25"
                >
                  Reject with Reason
                </button>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-3xl p-8 text-center text-sm text-slate-500 space-y-2">
              <ClipboardList className="w-8 h-8 mx-auto text-slate-400" />
              <p>Select a complaint on the left to execute lifecycle updates or assign contractors.</p>
              <p className="text-xs flex items-center justify-center gap-1 text-amber-600">
                <Flame className="w-3.5 h-3.5" /> High-CVI & overdue items appear at the top.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
