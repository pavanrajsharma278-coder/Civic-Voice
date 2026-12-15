"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Flame,
  Layers,
  MapPin,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { AnimatedCounter, RevealSection } from "@/components/motion/MotionPrimitives";
import { ComplaintCard, type ComplaintSummaryItem } from "@/components/complaints/ComplaintCard";
import { CategoryIcon } from "@/components/ui/CivicBadges";
import { COMPLAINT_CATEGORIES, LIFECYCLE_STAGES } from "@/lib/constants";
import { BengaluruMapCanvas, type MapMarkerItem } from "@/components/map/DynamicMaps";

export function LandingClient({
  stats,
  trendingComplaints,
  mapMarkers,
}: {
  stats: {
    totalComplaints: number;
    resolvedComplaints: number;
    overdueComplaints: number;
    totalSupports: number;
  };
  trendingComplaints: ComplaintSummaryItem[];
  mapMarkers: MapMarkerItem[];
}) {
  return (
    <div className="relative overflow-hidden">
      {/* Subtle Ambient Mesh */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[620px] bg-civic-mesh -z-10" />

      {/* HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full glass-panel text-xs font-semibold text-civic-700 dark:text-civic-300 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Bengaluru Civic Accountability Grid • Live Platform
            </div>

            <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight text-slate-900 dark:text-white leading-[1.08]">
              YOUR CITY.{" "}
              <span className="bg-gradient-to-r from-civic-600 via-indigo-500 to-emerald-500 bg-clip-text text-transparent">
                YOUR VOICE.
              </span>{" "}
              YOUR FUTURE.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
              Report public infrastructure issues with exact GPS pins and visual evidence,
              discover nearby community reports, amplify collective priority through the{" "}
              <strong className="text-slate-900 dark:text-white">Community Voice Index</strong>,
              and track every municipal action across an auditable 11-stage lifecycle.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/submit"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold bg-gradient-to-r from-civic-600 to-indigo-600 text-white shadow-glow hover:opacity-95 transition-all active:scale-[0.98]"
              >
                Report a Civic Issue
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/map"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl text-sm font-semibold glass-panel text-slate-800 dark:text-slate-100 hover:border-civic-500/50 transition-all"
              >
                <MapPin className="w-4 h-4 text-civic-500" />
                Open Bengaluru Map
              </Link>
            </div>

            {/* Live Database Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
              <div className="glass-panel rounded-2xl p-3.5">
                <div className="text-2xl font-display font-extrabold text-slate-900 dark:text-white">
                  <AnimatedCounter value={stats.totalComplaints} />
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Tracked Reports
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-3.5">
                <div className="text-2xl font-display font-extrabold text-emerald-600 dark:text-emerald-400">
                  <AnimatedCounter value={stats.resolvedComplaints} />
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Resolved / Verified
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-3.5">
                <div className="text-2xl font-display font-extrabold text-rose-600 dark:text-rose-400">
                  <AnimatedCounter value={stats.overdueComplaints} />
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Overdue SLAs
                </div>
              </div>
              <div className="glass-panel rounded-2xl p-3.5">
                <div className="text-2xl font-display font-extrabold text-civic-600 dark:text-civic-400">
                  <AnimatedCounter value={stats.totalSupports} />
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Citizen Supports
                </div>
              </div>
            </div>
          </motion.div>

          {/* Interactive Bengaluru Live Map Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.65, delay: 0.1 }}
            className="lg:col-span-6"
          >
            <div className="glass-panel rounded-3xl p-3 shadow-glass dark:shadow-glass-dark border border-slate-200/80 dark:border-slate-800/80">
              <div className="flex items-center justify-between px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 ml-1">
                    LIVE GIS • BENGALURU WARDS
                  </span>
                </div>
                <Link
                  href="/map"
                  className="text-xs font-semibold text-civic-600 dark:text-civic-400 hover:underline"
                >
                  Fullscreen Map →
                </Link>
              </div>
              <BengaluruMapCanvas
                markers={mapMarkers}
                heatmapPoints={[]}
                showHeatmap={false}
                heightClass="h-[380px] sm:h-[420px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5 pb-1 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Unresolved / Overdue
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> In Progress
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Verified Closed
                  </span>
                </div>
                <span className="font-mono text-[10px] text-indigo-500">
                  Includes Demo Dataset
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 17 CATEGORIES QUICK EXPLORE */}
      <RevealSection className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-civic-600 dark:text-civic-400 font-semibold">
              17 Civic Infrastructure Domains
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-1">
              Every Neighborhood Issue Routed Intelligently
            </h2>
          </div>
          <Link
            href="/explore"
            className="text-sm font-semibold text-civic-600 dark:text-civic-400 hover:underline shrink-0"
          >
            View All Issues →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {COMPLAINT_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/explore?category=${cat.slug}`}
              className="glass-panel rounded-2xl p-3.5 hover:border-civic-500/50 hover:-translate-y-0.5 transition-all group"
            >
              <div className="w-9 h-9 rounded-xl bg-civic-500/10 text-civic-600 dark:text-civic-400 flex items-center justify-center mb-2.5 group-hover:bg-civic-600 group-hover:text-white transition-colors">
                <CategoryIcon name={cat.iconName} className="w-4 h-4" />
              </div>
              <div className="font-display font-semibold text-xs text-slate-900 dark:text-white leading-snug">
                {cat.name}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5 font-mono">
                Target {cat.sla.resolve}h
              </div>
            </Link>
          ))}
        </div>
      </RevealSection>

      {/* TRENDING COMPLAINTS */}
      <RevealSection className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" /> High Community Voice Index
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-1">
              Trending Bengaluru Civic Issues
            </h2>
          </div>
          <Link
            href="/explore?sort=trending"
            className="text-sm font-semibold text-civic-600 dark:text-civic-400 hover:underline shrink-0"
          >
            Explore Leaderboard →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {trendingComplaints.map((item) => (
            <ComplaintCard key={item.id} item={item} />
          ))}
        </div>
      </RevealSection>

      {/* 11-STAGE ACCOUNTABILITY + SYSTEM PILLARS */}
      <RevealSection className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="glass-panel rounded-3xl p-6 sm:p-10 space-y-8">
          <div className="max-w-2xl">
            <span className="text-xs font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 font-semibold">
              Transparent End-to-End Governance
            </span>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white mt-1">
              11-Stage Auditable Resolution Lifecycle
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
              Every grievance moves through verifiable milestones. Internal routing, external
              dispatch delivery, department acknowledgement, field investigation, contractor
              before-and-after proof, and citizen closure are recorded independently.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {LIFECYCLE_STAGES.map((stage) => (
              <div
                key={stage.key}
                className="rounded-2xl p-3 bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/70"
              >
                <div className="text-[10px] font-mono text-civic-600 dark:text-civic-400 font-bold">
                  STAGE {String(stage.order).padStart(2, "0")}
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white mt-1">
                  {stage.label}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
            <div className="rounded-2xl p-5 bg-slate-100/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <Layers className="w-5 h-5 text-civic-500" />
              <h3 className="font-display font-bold text-sm">Similar Complaint Discovery</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Automatically detects matching reports within 3.5 km by category, ward, and text
                so citizens can reinforce existing cases without duplicating work orders.
              </p>
            </div>
            <div className="rounded-2xl p-5 bg-slate-100/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <TrendingUp className="w-5 h-5 text-amber-500" />
              <h3 className="font-display font-bold text-sm">Community Voice Index (CVI)</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Computes transparent public attention from genuine supporters, linked reports,
                overdue duration, and severity—surfacing high-priority issues to officers.
              </p>
            </div>
            <div className="rounded-2xl p-5 bg-slate-100/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <ShieldCheck className="w-5 h-5 text-emerald-500" />
              <h3 className="font-display font-bold text-sm">Dedicated Role Portals</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Jurisdiction-locked Officer Command Center, Contractor Before/After Evidence
                Portal, Citizen Tracker, and Master Admin Console.
              </p>
            </div>
          </div>
        </div>
      </RevealSection>

      {/* BOTTOM CTA */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-8">
        <div className="rounded-3xl bg-gradient-to-br from-civic-600 via-indigo-600 to-slate-900 p-8 sm:p-12 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-civic-200">
              <Sparkles className="w-3.5 h-3.5" /> Ready for Bengaluru
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl">
              Make Every Street Issue Impossible to Ignore.
            </h2>
            <p className="text-sm text-indigo-100 max-w-xl">
              Explore live wards, verify public accountability metrics, or submit your first
              geo-tagged report in under 60 seconds.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/submit"
              className="px-5 py-3 rounded-xl bg-white text-slate-900 font-semibold text-sm hover:bg-slate-100 transition-colors inline-flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4 text-civic-600" /> Submit Report
            </Link>
            <Link
              href="/analytics"
              className="px-5 py-3 rounded-xl bg-white/15 border border-white/25 text-white font-semibold text-sm hover:bg-white/25 transition-colors inline-flex items-center gap-1.5"
            >
              <Compass className="w-4 h-4" /> Public Analytics
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
