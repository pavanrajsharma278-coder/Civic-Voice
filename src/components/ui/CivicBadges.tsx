"use client";

import React from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Bath,
  Biohazard,
  BrickWall,
  Building2,
  Clock,
  Compass,
  Droplets,
  Flame,
  Footprints,
  Hospital,
  LightbulbOff,
  Route,
  ShieldAlert,
  Sparkles,
  TrafficCone,
  Trash2,
  Waves,
} from "lucide-react";
import { cn, formatCountdown, getEscalationBadge, getMarkerColor, getStageMeta } from "@/lib/utils";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Trash2,
  Route,
  AlertTriangle,
  LightbulbOff,
  BrickWall,
  ShieldAlert,
  Sparkles,
  Hospital,
  Droplets,
  Biohazard,
  Waves,
  AlertOctagon,
  Bath,
  Footprints,
  TrafficCone,
  Building2,
  Compass,
};

export function CategoryIcon({
  name,
  className = "w-4 h-4",
}: {
  name?: string;
  className?: string;
}) {
  const Icon = (name && ICON_MAP[name]) || Compass;
  return <Icon className={className} />;
}

export function StatusPill({
  status,
  isOverdue = false,
}: {
  status: string;
  isOverdue?: boolean;
}) {
  const stage = getStageMeta(status);
  const color = getMarkerColor(status, isOverdue);

  const colorClasses =
    color === "GREEN"
      ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
      : color === "YELLOW"
      ? "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30"
      : "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30";

  const dotClass =
    color === "GREEN"
      ? "bg-emerald-500"
      : color === "YELLOW"
      ? "bg-amber-500"
      : "bg-rose-500 animate-pulse";

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap",
        colorClasses
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full", dotClass)} />
      {stage.shortLabel}
      {isOverdue && status !== "CLOSED" && status !== "REJECTED" ? " • Overdue" : ""}
    </span>
  );
}

export function CviBadge({
  score,
  escalationLevel,
}: {
  score: number;
  escalationLevel: string;
}) {
  const badge = getEscalationBadge(escalationLevel);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border tabular-nums",
        badge.className
      )}
      title="Community Voice Index score"
    >
      <Flame className="w-3.5 h-3.5" />
      CVI {Math.round(score)} • {badge.label}
    </span>
  );
}

export function SlaCountdownBadge({
  resolutionDueAt,
  status,
}: {
  resolutionDueAt?: string | Date | null;
  status: string;
}) {
  if (status === "CLOSED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
        <Clock className="w-3.5 h-3.5" /> Closed & Verified
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
        <Clock className="w-3.5 h-3.5" /> Rejected
      </span>
    );
  }
  const cd = formatCountdown(resolutionDueAt);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium tabular-nums",
        cd.urgency === "overdue"
          ? "text-rose-600 dark:text-rose-400"
          : cd.urgency === "soon"
          ? "text-amber-600 dark:text-amber-400"
          : "text-slate-600 dark:text-slate-400"
      )}
    >
      <Clock className="w-3.5 h-3.5" />
      {cd.label}
    </span>
  );
}

export function DemoBadge({ isDemo }: { isDemo?: boolean }) {
  if (!isDemo) return null;
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase tracking-wider bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
      Demo Record
    </span>
  );
}

export function SkeletonCard() {
  return (
    <div className="glass-panel rounded-2xl p-5 animate-pulse space-y-3">
      <div className="flex items-center justify-between">
        <div className="h-4 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-5 w-20 bg-slate-200 dark:bg-slate-800 rounded-full" />
      </div>
      <div className="h-5 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="h-4 w-full bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="pt-2 flex justify-between">
        <div className="h-4 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-4 w-16 bg-slate-200 dark:bg-slate-800 rounded" />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="glass-panel rounded-3xl p-10 text-center max-w-lg mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-civic-500/10 text-civic-600 dark:text-civic-400 flex items-center justify-center mx-auto mb-4">
        <Compass className="w-6 h-6" />
      </div>
      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
        {title}
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
