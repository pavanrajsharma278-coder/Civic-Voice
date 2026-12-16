"use client";

import React from "react";
import { motion } from "framer-motion";
import { Check, Clock, CircleDot } from "lucide-react";
import { LIFECYCLE_STAGES } from "@/lib/constants";
import { cn } from "@/lib/utils";

type HistoryEntry = {
  id: string;
  toStatus: string;
  note: string | null;
  actorRole: string | null;
  isSystemGenerated: boolean;
  createdAt: string;
  changedBy: { displayName: string } | null;
};

export function StatusTimeline({
  currentStatus,
  history,
}: {
  currentStatus: string;
  history: HistoryEntry[];
}) {
  const currentStage = LIFECYCLE_STAGES.find((s) => s.key === currentStatus);
  const currentOrder =
    currentStatus === "INFO_REQUESTED"
      ? 7
      : currentStatus === "REJECTED"
      ? 11
      : currentStage?.order ?? 1;
  const specialEntry =
    currentStatus === "INFO_REQUESTED" || currentStatus === "REJECTED"
      ? [...history].reverse().find((h) => h.toStatus === currentStatus)
      : undefined;

  return (
    <div className="space-y-3" data-testid="complaint-status-timeline">
      {specialEntry && (
        <div
          className={cn(
            "rounded-2xl p-4 border text-xs space-y-1",
            currentStatus === "REJECTED"
              ? "bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200"
              : "bg-amber-500/12 border-amber-500/35 text-amber-900 dark:text-amber-200"
          )}
        >
          <div className="font-bold uppercase tracking-wider">
            {currentStatus === "REJECTED"
              ? "Complaint Rejected with Reason"
              : "Additional Information Requested by Department"}
          </div>
          {specialEntry.note && <p>{specialEntry.note}</p>}
          <div className="text-[11px] opacity-80">
            {new Date(specialEntry.createdAt).toLocaleString("en-IN", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
            {specialEntry.changedBy?.displayName
              ? ` • ${specialEntry.changedBy.displayName}`
              : ""}
          </div>
        </div>
      )}
      {LIFECYCLE_STAGES.map((stage, idx) => {
        const historyEntries = history.filter((h) => h.toStatus === stage.key);
        const latest = historyEntries[historyEntries.length - 1];
        const isDone = stage.order < currentOrder || currentStatus === "CLOSED";
        const isCurrent = stage.key === currentStatus && currentStatus !== "CLOSED";

        return (
          <motion.div
            key={stage.key}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: idx * 0.03 }}
            className="relative flex items-start gap-3.5"
          >
            {idx < LIFECYCLE_STAGES.length - 1 && (
              <div
                className={cn(
                  "absolute left-3.5 top-7 bottom-[-12px] w-0.5",
                  isDone
                    ? "bg-emerald-500/60"
                    : isCurrent
                    ? "bg-amber-500/50"
                    : "bg-slate-200 dark:bg-slate-800"
                )}
              />
            )}

            <div
              className={cn(
                "w-7 h-7 rounded-full flex items-center justify-center shrink-0 border z-10 mt-0.5",
                isDone
                  ? "bg-emerald-500 border-emerald-500 text-white"
                  : isCurrent
                  ? "bg-amber-500 border-amber-400 text-white shadow-[0_0_0_4px_rgba(245,158,11,0.22)]"
                  : "bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-400"
              )}
            >
              {isDone ? (
                <Check className="w-3.5 h-3.5" />
              ) : isCurrent ? (
                <CircleDot className="w-3.5 h-3.5 animate-pulse" />
              ) : (
                <Clock className="w-3 h-3" />
              )}
            </div>

            <div
              className={cn(
                "flex-1 rounded-xl px-3.5 py-2.5 border transition-colors",
                isCurrent
                  ? "bg-amber-500/8 border-amber-500/30"
                  : isDone
                  ? "bg-emerald-500/5 border-emerald-500/20"
                  : "bg-slate-100/50 dark:bg-slate-900/40 border-slate-200/70 dark:border-slate-800/70 opacity-70"
              )}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  {stage.order}. {stage.label}
                </span>
                {latest ? (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {new Date(latest.createdAt).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Pending confirmation</span>
                )}
              </div>

              {latest && (
                <div className="mt-1 space-y-0.5">
                  {latest.note && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{latest.note}</p>
                  )}
                  <p className="text-[10px] text-slate-500">
                    {latest.isSystemGenerated
                      ? "Verified System Transition"
                      : `Actor: ${latest.changedBy?.displayName ?? "Official"} (${latest.actorRole ?? "SYSTEM"})`}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
