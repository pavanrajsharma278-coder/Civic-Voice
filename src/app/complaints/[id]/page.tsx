"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Flag,
  Flame,
  MapPin,
  MessageSquare,
  Send,
  ShieldAlert,
  ThumbsUp,
  UserCheck,
  X,
} from "lucide-react";
import { getOfficialChannelForDepartment } from "@/lib/bengaluru-channels";
import { downloadComplaintPdf } from "@/lib/pdf-export";
import {
  CategoryIcon,
  CviBadge,
  DemoBadge,
  SlaCountdownBadge,
  StatusPill,
} from "@/components/ui/CivicBadges";
import { StatusTimeline } from "@/components/complaints/StatusTimeline";
import { useApp } from "@/components/providers/AppProviders";
import { cn, formatDistance } from "@/lib/utils";

type ComplaintDetailPayload = {
  complaint: {
    id: string;
    complaintCode: string;
    title: string;
    description: string;
    subcategory: string | null;
    latitude: number;
    longitude: number;
    addressText: string | null;
    areaName: string;
    landmark: string | null;
    status: string;
    supportCount: number;
    commentCount: number;
    similarCount: number;
    voiceIndexScore: number;
    escalationLevel: string;
    acknowledgementDueAt: string | null;
    inspectionDueAt: string | null;
    resolutionDueAt: string | null;
    acknowledgedAt: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
    isOverdue: boolean;
    isDemo: boolean;
    createdAt: string;
    viewerSupported: boolean;
    isViewerReporter: boolean;
    reporter: { displayName: string };
    category: { slug: string; name: string; iconName: string };
    ward: {
      wardNumber: number;
      name: string;
      zone: string;
      mlaName: string | null;
      mlaParty: string | null;
      mlaContact: string | null;
      verificationStatus: string;
    } | null;
    department: {
      code: string;
      name: string;
      officialEmail: string | null;
      officialPhone: string | null;
      verificationStatus: string;
    } | null;
    assignedOfficer: {
      designation: string;
      officialEmail: string | null;
      verificationStatus: string;
      user: { displayName: string; fullName: string };
    } | null;
    assignedContractor: {
      companyName: string;
      contactPerson: string;
      verificationStatus: string;
    } | null;
    project: { title: string; budgetLabel: string | null } | null;
    media: Array<{
      id: string;
      stage: string;
      mimeType: string;
      originalFilename: string;
      isPrivate?: boolean;
      url: string;
    }>;
    statusHistory: Array<{
      id: string;
      toStatus: string;
      note: string | null;
      actorRole: string | null;
      isSystemGenerated: boolean;
      createdAt: string;
      changedBy: { displayName: string } | null;
    }>;
    comments: Array<{
      id: string;
      body: string;
      createdAt: string;
      author: { id: string; displayName: string; role: string };
      replies: Array<{
        id: string;
        body: string;
        createdAt: string;
        author: { id: string; displayName: string; role: string };
      }>;
    }>;
  };
  slaPolicy: {
    acknowledgementHours: number;
    inspectionHours: number;
    resolutionHours: number;
    isIndicative: boolean;
    disclaimerText: string;
  } | null;
  cviBreakdown: {
    score: number;
    escalationLevel: string;
    factors: Record<string, number>;
  };
  similarComplaints: Array<{
    id: string;
    complaintCode: string;
    title: string;
    areaName: string;
    supportCount: number;
    distanceMeters: number;
    status: string;
    reasons: string[];
  }>;
  routingTruth: {
    storedInCivicVoice: boolean;
    routedInternally: boolean;
    sentExternally: boolean;
    externalDeliveryConfirmed: boolean;
    departmentOfficiallyAcknowledged: boolean;
    latestDispatch: {
      channel: string;
      forwardingMethod?: string;
      status: string;
      providerResponse: string | null;
      externalReferenceId?: string | null;
      attemptCount: number;
    } | null;
  };
};

export default function ComplaintDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, pushToast } = useApp();

  const [data, setData] = useState<ComplaintDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [commentBody, setCommentBody] = useState("");
  const [replyParentId, setReplyParentId] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [showCviModal, setShowCviModal] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("SPAM");
  const [reportDetails, setReportDetails] = useState("");
  const [evidenceUploading, setEvidenceUploading] = useState(false);
  const [evidenceNote, setEvidenceNote] = useState("");
  const [evidencePrivate, setEvidencePrivate] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/complaints/${params.id}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json.data);
      } else {
        setData(null);
      }
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleSupport = async () => {
    if (!user) {
      pushToast("Sign in to support this civic complaint.", "info");
      router.push("/login");
      return;
    }
    const res = await fetch(`/api/v1/complaints/${data!.complaint.id}/support`, {
      method: "POST",
    });
    if (res.ok) {
      await loadDetail();
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent, parentId?: string) => {
    e.preventDefault();
    if (!user) {
      pushToast("Sign in to participate in public discussion.", "info");
      router.push("/login");
      return;
    }
    const text = parentId ? replyBody : commentBody;
    if (!text.trim()) return;

    const res = await fetch(`/api/v1/complaints/${data!.complaint.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text.trim(), parentId }),
    });
    if (res.ok) {
      setCommentBody("");
      setReplyBody("");
      setReplyParentId(null);
      pushToast("Comment posted.", "success");
      await loadDetail();
    } else {
      const err = await res.json();
      pushToast(err.error ?? "Failed to post comment.", "error");
    }
  };

  const handleFollowUpEvidence = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !data) return;
    setEvidenceUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (evidencePrivate) fd.append("isPrivate", "true");
      const upRes = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
      const upJson = await upRes.json().catch(() => null);
      if (!upRes.ok || !upJson) {
        pushToast(upJson?.error ?? "Failed to upload evidence.", "error");
        return;
      }
      const evRes = await fetch(`/api/v1/complaints/${data.complaint.id}/evidence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mediaIds: [upJson.data.media.id],
          note: evidenceNote.trim() || undefined,
        }),
      });
      const evJson = await evRes.json().catch(() => null);
      if (!evRes.ok) {
        pushToast(evJson?.error ?? "Could not attach evidence.", "error");
        return;
      }
      setEvidenceNote("");
      pushToast("Follow-up evidence attached to complaint.", "success");
      await loadDetail();
    } finally {
      setEvidenceUploading(false);
    }
  };

  const handleCitizenVerifyClose = async () => {
    const res = await fetch(`/api/v1/complaints/${data!.complaint.id}/transition`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toStatus: "CLOSED",
        note: "Citizen verified resolution and closed grievance.",
      }),
    });
    if (res.ok) {
      pushToast("Complaint verified and closed!", "success");
      await loadDetail();
    } else {
      const err = await res.json();
      pushToast(err.error ?? "Unable to close complaint.", "error");
    }
  };

  const handleCopyShare = async () => {
    await navigator.clipboard.writeText(window.location.href);
    pushToast("Share link copied to clipboard.", "success");
  };

  const handleModerationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push("/login");
      return;
    }
    const res = await fetch(`/api/v1/complaints/${data!.complaint.id}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: reportReason, details: reportDetails }),
    });
    if (res.ok) {
      setShowReportModal(false);
      setReportDetails("");
      pushToast("Moderation report submitted for admin review.", "success");
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse">
        <div className="h-10 w-2/3 bg-slate-200 dark:bg-slate-800 rounded-xl" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-3xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="font-display font-bold text-2xl">Complaint Not Found</h1>
        <p className="text-sm text-slate-500">
          This grievance record may have been removed or hidden under moderation.
        </p>
        <Link href="/explore" className="inline-block text-sm font-semibold text-civic-600">
          ← Back to Explorer
        </Link>
      </div>
    );
  }

  const { complaint: c, slaPolicy, cviBreakdown, similarComplaints, routingTruth } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header Card */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="font-mono text-xs font-bold px-3 py-1 rounded-lg bg-civic-500/12 text-civic-600 dark:text-civic-400">
              {c.complaintCode}
            </span>
            <StatusPill status={c.status} isOverdue={c.isOverdue} />
            <button onClick={() => setShowCviModal(true)} className="hover:opacity-90">
              <CviBadge score={c.voiceIndexScore} escalationLevel={c.escalationLevel} />
            </button>
            <DemoBadge isDemo={c.isDemo} />
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyShare}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" /> Share
            </button>
            <button
              onClick={() => setShowReportModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-500"
            >
              <Flag className="w-3.5 h-3.5" /> Report
            </button>
          </div>
        </div>

        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-slate-900 dark:text-white">
          {c.title}
        </h1>

        <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
          {c.description}
        </p>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 pt-1">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CategoryIcon name={c.category.iconName} className="w-4 h-4 text-civic-500" />
            {c.category.name}
            {c.subcategory ? ` • ${c.subcategory}` : ""}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-civic-500" />
            {c.areaName}
            {c.ward ? ` (Ward ${c.ward.wardNumber} — ${c.ward.zone})` : ""}
            {c.landmark ? ` • ${c.landmark}` : ""}
          </span>
          <span className="font-mono text-[11px]">
            GPS: {c.latitude}, {c.longitude}
          </span>
          <span>Reported by {c.reporter.displayName}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200/70 dark:border-slate-800/70">
          <div className="flex items-center gap-3">
            <motion.button
              whileTap={{ scale: 0.94 }}
              onClick={handleSupport}
              className={cn(
                "inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border transition-colors",
                c.viewerSupported
                  ? "bg-civic-600 text-white border-civic-600 shadow-glow"
                  : "bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:border-civic-500"
              )}
            >
              <ThumbsUp className="w-4 h-4" />
              {c.viewerSupported ? "Supported" : "Support Issue"} ({c.supportCount})
            </motion.button>

            <SlaCountdownBadge resolutionDueAt={c.resolutionDueAt} status={c.status} />

            <button
              type="button"
              onClick={() =>
                downloadComplaintPdf({
                  complaintCode: c.complaintCode,
                  title: c.title,
                  description: c.description,
                  categoryName: c.category.name,
                  departmentName: c.department?.name ?? "Pending Routing",
                  officialPortal: getOfficialChannelForDepartment(c.department?.code).portalUrl,
                  status: c.status,
                  areaName: c.areaName,
                  landmark: c.landmark,
                  latitude: c.latitude,
                  longitude: c.longitude,
                  createdAt: c.createdAt,
                  govtReferenceId: routingTruth.latestDispatch?.externalReferenceId ?? null,
                  history: c.statusHistory.map((h) => ({
                    status: h.toStatus,
                    createdAt: h.createdAt,
                    note: h.note,
                  })),
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Download PDF
            </button>
          </div>

          {c.status === "CITIZEN_VERIFICATION" && c.isViewerReporter && (
            <button
              onClick={handleCitizenVerifyClose}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-500"
            >
              <CheckCircle2 className="w-4 h-4" /> Verify Resolution & Close
            </button>
          )}
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Evidence Media & Follow-Up Upload */}
          {(c.media.length > 0 || c.isViewerReporter || (user && user.role !== "CITIZEN")) && (
            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display font-bold text-lg">Photographic & Video Evidence</h2>
              {c.media.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {c.media.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900"
                    >
                      {m.mimeType.startsWith("video/") ? (
                        <video src={m.url} controls className="w-full h-48 object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.url}
                          alt={m.originalFilename}
                          className="w-full h-48 object-cover"
                        />
                      )}
                      <div className="px-3 py-2 flex items-center justify-between text-[11px] gap-2">
                        <span className="font-semibold uppercase text-civic-600 dark:text-civic-400">
                          {m.stage.replaceAll("_", " ")}
                          {m.isPrivate ? " • PRIVATE" : ""}
                        </span>
                        <span className="text-slate-500 truncate max-w-[150px]">
                          {m.originalFilename}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(c.isViewerReporter || (user && user.role !== "CITIZEN")) && (
                <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2.5 text-xs">
                  <div className="font-semibold text-slate-700 dark:text-slate-300">
                    Add Follow-Up Photo or Video Evidence
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={evidenceNote}
                      onChange={(e) => setEvidenceNote(e.target.value)}
                      placeholder="Optional note about this update..."
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    />
                    <label className="px-4 py-2 rounded-xl bg-civic-600 text-white font-semibold cursor-pointer text-center shrink-0">
                      {evidenceUploading ? "Uploading..." : "Attach Photo / Video"}
                      <input
                        type="file"
                        disabled={evidenceUploading}
                        accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                        onChange={handleFollowUpEvidence}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evidencePrivate}
                      onChange={(e) => setEvidencePrivate(e.target.checked)}
                    />
                    Mark as Private Personal Evidence (restricted to reporter &amp; officials)
                  </label>
                </div>
              )}
            </div>
          )}

          {/* 11-Stage Timeline */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">
                11-Stage Government Accountability Timeline
              </h2>
              <span className="text-xs font-mono text-slate-500">Immutable Audit</span>
            </div>
            <StatusTimeline currentStatus={c.status} history={c.statusHistory} />
          </div>

          {/* Public Comments */}
          <div id="comments" className="glass-panel rounded-3xl p-6 space-y-5">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-civic-500" />
              Community Discussion ({c.commentCount})
            </h2>

            <form onSubmit={(e) => handleCommentSubmit(e)} className="flex gap-2">
              <input
                value={commentBody}
                onChange={(e) => setCommentBody(e.target.value)}
                placeholder="Add a constructive observation, landmark update, or community note..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <Send className="w-4 h-4" /> Post
              </button>
            </form>

            <div className="space-y-4">
              {c.comments.map((cm) => (
                <div
                  key={cm.id}
                  className="rounded-2xl p-4 bg-slate-100/70 dark:bg-slate-900/60 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {cm.author.displayName}{" "}
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 ml-1">
                        {cm.author.role}
                      </span>
                    </span>
                    <span className="text-slate-500">
                      {new Date(cm.createdAt).toLocaleDateString("en-IN")}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{cm.body}</p>
                  <button
                    onClick={() =>
                      setReplyParentId(replyParentId === cm.id ? null : cm.id)
                    }
                    className="text-xs font-semibold text-civic-600 dark:text-civic-400 hover:underline"
                  >
                    Reply
                  </button>

                  {replyParentId === cm.id && (
                    <form
                      onSubmit={(e) => handleCommentSubmit(e, cm.id)}
                      className="flex gap-2 pt-1"
                    >
                      <input
                        value={replyBody}
                        onChange={(e) => setReplyBody(e.target.value)}
                        placeholder="Write a reply..."
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                      <button
                        type="submit"
                        className="px-3 py-2 rounded-xl bg-civic-600 text-white text-xs font-semibold"
                      >
                        Send
                      </button>
                    </form>
                  )}

                  {cm.replies.length > 0 && (
                    <div className="pl-4 border-l-2 border-civic-500/30 space-y-2 pt-1">
                      {cm.replies.map((rp) => (
                        <div key={rp.id} className="text-xs space-y-0.5">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {rp.author.displayName}
                          </span>
                          <p className="text-slate-600 dark:text-slate-400">{rp.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Accountability Sidebar */}
        <div className="lg:col-span-5 space-y-6">
          {/* Honest Routing & Dispatch Verification */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Building2 className="w-5 h-5 text-civic-500" />
              Official Government Communication
            </h2>
            {(() => {
              const official = getOfficialChannelForDepartment(c.department?.code);
              const d = routingTruth.latestDispatch;
              const attempted = Boolean(d && d.attemptCount > 0);
              const failed = d?.status === "FAILED";
              return (
                <div className="space-y-3">
                  <div className="space-y-2 text-xs">
                    {[
                      { label: "1. Saved in Civic Voice", done: routingTruth.storedInCivicVoice },
                      { label: "2. Ready for forwarding", done: routingTruth.routedInternally },
                      { label: "3. Forwarding attempted", done: attempted },
                      {
                        label: "4. Delivery confirmed",
                        done: routingTruth.externalDeliveryConfirmed,
                      },
                      {
                        label: "5. Official acknowledgement received",
                        done: routingTruth.departmentOfficiallyAcknowledged,
                      },
                    ].map((step) => (
                      <div
                        key={step.label}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100/70 dark:bg-slate-900/60"
                      >
                        <span className="font-medium">{step.label}</span>
                        <span
                          className={cn(
                            "font-mono font-bold text-[11px]",
                            step.done ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
                          )}
                        >
                          {step.done ? "CONFIRMED" : "PENDING"}
                        </span>
                      </div>
                    ))}
                    {failed && (
                      <div className="px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 font-semibold">
                        Forwarding failed — queued for safe retry or manual portal submission.
                      </div>
                    )}
                  </div>

                  {d && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-900 rounded-xl p-3 space-y-1">
                      <div>
                        Channel: <strong>{d.forwardingMethod ?? d.channel}</strong>{" "}
                        {d.externalReferenceId ? `• Govt Ref: ${d.externalReferenceId}` : ""}
                      </div>
                      <div>{d.providerResponse ?? "Queued"}</div>
                    </div>
                  )}

                  <div className="rounded-2xl p-3.5 bg-civic-500/8 border border-civic-500/20 text-xs space-y-2">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {official.portalName}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      Civic Voice is an independent platform and is <strong>not</strong> an official
                      BBMP or Karnataka Government portal. Automated portal submission requires
                      agency API authorization. To file directly with the government now:
                    </p>
                    <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <li>Click <strong>Download PDF</strong> above to save your complaint record.</li>
                      <li>Open the official portal below and submit with your PDF &amp; GPS ({c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}).</li>
                      <li>Helpline: <strong>{official.helpline}</strong> • State iPGRS: <strong>{official.escalationHelpline}</strong>.</li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={official.portalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-civic-600 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        Open {c.department?.code ?? "Official"} Portal <ExternalLink className="w-3 h-3" />
                      </a>
                      {official.citizenViewUrl && (
                        <a
                          href={official.citizenViewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          BBMP Citizen View <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <a
                        href={official.escalationPortal}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        Karnataka iPGRS <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Responsibility Directory Card */}
          <div className="glass-panel rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-civic-500" />
                Responsibility Directory
              </h2>
              <Link href="/directory" className="text-xs font-semibold text-civic-600 hover:underline">
                Full Directory →
              </Link>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Verification Notice: Records marked{" "}
                <strong>{c.department?.verificationStatus ?? "UNVERIFIED"}</strong> are
                demonstration/unverified entries until officially verified by municipal authorities.
              </span>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Department</dt>
                <dd className="font-semibold text-right">{c.department?.name ?? "Pending"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Ward & Zone</dt>
                <dd className="font-semibold text-right">
                  {c.ward ? `Ward ${c.ward.wardNumber} (${c.ward.name})` : c.areaName}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Assigned Officer</dt>
                <dd className="font-semibold text-right">
                  {c.assignedOfficer
                    ? `${c.assignedOfficer.user.displayName} (${c.assignedOfficer.designation})`
                    : "Awaiting Officer Assignment"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Contractor</dt>
                <dd className="font-semibold text-right">
                  {c.assignedContractor?.companyName ?? "Not assigned"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Elected Representative / MLA</dt>
                <dd className="font-semibold text-right">
                  {c.ward?.mlaName ?? "Unverified / Not Available"}
                </dd>
              </div>
            </dl>
          </div>

          {/* SLA Policy Targets */}
          {slaPolicy && (
            <div className="glass-panel rounded-3xl p-6 space-y-3">
              <h2 className="font-display font-bold text-base">Service-Level Target Indicators</h2>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900">
                  <div className="font-mono font-bold text-sm">{slaPolicy.acknowledgementHours}h</div>
                  <div className="text-[10px] text-slate-500">Ack Target</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900">
                  <div className="font-mono font-bold text-sm">{slaPolicy.inspectionHours}h</div>
                  <div className="text-[10px] text-slate-500">Inspect Target</div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900">
                  <div className="font-mono font-bold text-sm">{slaPolicy.resolutionHours}h</div>
                  <div className="text-[10px] text-slate-500">Resolve Target</div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {slaPolicy.disclaimerText}
              </p>
            </div>
          )}

          {/* Nearby Similar Complaints */}
          <div className="glass-panel rounded-3xl p-6 space-y-3">
            <h2 className="font-display font-bold text-base">Nearby Similar Complaints</h2>
            {similarComplaints.length === 0 ? (
              <p className="text-xs text-slate-500">No nearby matching complaints found within 3.5 km.</p>
            ) : (
              <div className="space-y-2.5">
                {similarComplaints.map((s) => (
                  <Link
                    key={s.id}
                    href={`/complaints/${s.id}`}
                    className="block p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 hover:border-civic-500 border border-transparent transition-colors"
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono text-civic-600 dark:text-civic-400">
                      <span>{s.complaintCode}</span>
                      <span>{formatDistance(s.distanceMeters)} away</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1 line-clamp-1">
                      {s.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      👍 {s.supportCount} supporters • {s.reasons.slice(0, 2).join(" • ")}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CVI Breakdown Modal */}
      <AnimatePresence>
        {showCviModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="glass-panel bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg flex items-center gap-2">
                  <Flame className="w-5 h-5 text-amber-500" /> Community Voice Index: {cviBreakdown.score}/100
                </h3>
                <button onClick={() => setShowCviModal(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-500">
                Computed transparently from verified community support, linked reports, overdue
                duration, category severity, and responsiveness. Zero fabricated pressure.
              </p>
              <div className="space-y-2 text-xs">
                {Object.entries(cviBreakdown.factors).map(([k, val]) => (
                  <div key={k} className="flex justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <span className="capitalize">{k.replace(/([A-Z])/g, " $1")}</span>
                    <span className="font-mono font-bold">+{val} pts</span>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Moderation Report Modal */}
      <AnimatePresence>
        {showReportModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleModerationSubmit}
              className="glass-panel bg-white dark:bg-slate-900 rounded-3xl p-6 max-w-md w-full space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-500" /> Report Inappropriate Content
                </h3>
                <button type="button" onClick={() => setShowReportModal(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                <option value="SPAM">Spam or Irrelevant</option>
                <option value="ABUSIVE_LANGUAGE">Abusive / Harassment</option>
                <option value="FALSE_INFORMATION">Fabricated / Misleading</option>
                <option value="PRIVACY_VIOLATION">Personal Privacy Exposure</option>
                <option value="OTHER">Other</option>
              </select>
              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                rows={3}
                placeholder="Provide moderation details..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-rose-600 text-white font-semibold text-sm"
              >
                Submit Moderation Report
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
