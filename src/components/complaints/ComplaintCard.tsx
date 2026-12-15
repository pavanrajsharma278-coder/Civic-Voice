"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { MapPin, MessageSquare, ThumbsUp, ArrowUpRight } from "lucide-react";
import {
  CategoryIcon,
  CviBadge,
  DemoBadge,
  SlaCountdownBadge,
  StatusPill,
} from "@/components/ui/CivicBadges";
import { cn, formatDistance } from "@/lib/utils";

export type ComplaintSummaryItem = {
  id: string;
  complaintCode: string;
  title: string;
  description: string;
  areaName: string;
  landmark: string | null;
  status: string;
  supportCount: number;
  commentCount: number;
  similarCount: number;
  voiceIndexScore: number;
  escalationLevel: string;
  isOverdue: boolean;
  isDemo: boolean;
  resolutionDueAt: string | null;
  createdAt: string;
  category: { slug: string; name: string; iconName?: string };
  ward: { name: string; wardNumber: number } | null;
  department: { name: string; code: string } | null;
  thumbnailUrl: string | null;
  viewerSupported?: boolean;
  distanceMeters?: number | null;
};

export function ComplaintCard({
  item,
  onToggleSupport,
}: {
  item: ComplaintSummaryItem;
  onToggleSupport?: (id: string) => void;
}) {
  return (
    <motion.article
      whileHover={{ y: -3 }}
      transition={{ type: "spring", stiffness: 360, damping: 28 }}
      className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-civic-500/40 transition-colors shadow-sm hover:shadow-glass dark:hover:shadow-glass-dark"
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] font-semibold text-civic-600 dark:text-civic-400 bg-civic-500/10 px-2 py-0.5 rounded-md">
              {item.complaintCode}
            </span>
            <DemoBadge isDemo={item.isDemo} />
          </div>
          <StatusPill status={item.status} isOverdue={item.isOverdue} />
        </div>

        <Link href={`/complaints/${item.id}`} className="block group">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white group-hover:text-civic-600 dark:group-hover:text-civic-400 transition-colors line-clamp-2">
            {item.title}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
            {item.description}
          </p>
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 font-medium">
            <CategoryIcon name={item.category.iconName} className="w-3.5 h-3.5 text-civic-500" />
            {item.category.name}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            {item.areaName}
            {item.ward ? ` • W${item.ward.wardNumber}` : ""}
            {item.distanceMeters != null ? ` (${formatDistance(item.distanceMeters)})` : ""}
          </span>
        </div>
      </div>

      <div className="space-y-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <CviBadge score={item.voiceIndexScore} escalationLevel={item.escalationLevel} />
          <SlaCountdownBadge resolutionDueAt={item.resolutionDueAt} status={item.status} />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={() => onToggleSupport?.(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border",
                item.viewerSupported
                  ? "bg-civic-600 text-white border-civic-600"
                  : "bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-civic-500"
              )}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span className="tabular-nums">{item.supportCount}</span>
            </motion.button>

            <Link
              href={`/complaints/${item.id}#comments`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="tabular-nums">{item.commentCount}</span>
            </Link>
          </div>

          <Link
            href={`/complaints/${item.id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-civic-600 dark:text-civic-400 hover:underline"
          >
            Track <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
