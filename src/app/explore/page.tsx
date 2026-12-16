"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Compass, List, Map as MapIcon, Search, SlidersHorizontal } from "lucide-react";
import { COMPLAINT_CATEGORIES, BENGALURU_AREAS } from "@/lib/constants";
import { ComplaintCard, type ComplaintSummaryItem } from "@/components/complaints/ComplaintCard";
import { BengaluruMapCanvas, type MapMarkerItem } from "@/components/map/DynamicMaps";
import { EmptyState, SkeletonCard } from "@/components/ui/CivicBadges";
import { useApp } from "@/components/providers/AppProviders";
import { cn } from "@/lib/utils";

const SORT_TABS = [
  { key: "trending", label: "Trending" },
  { key: "supported", label: "Most Supported" },
  { key: "recent", label: "Recently Submitted" },
  { key: "nearby", label: "Nearby" },
  { key: "overdue", label: "Overdue" },
  { key: "resolved", label: "Recently Resolved" },
] as const;

function ExploreContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, pushToast } = useApp();

  const [q, setQ] = useState(searchParams.get("q") ?? "");
  const [category, setCategory] = useState(searchParams.get("category") ?? "ALL");
  const [statusGroup, setStatusGroup] = useState("ALL");
  const [area, setArea] = useState("ALL");
  const [timeframe, setTimeframe] = useState("ALL");
  const [sort, setSort] = useState(searchParams.get("sort") ?? "trending");
  const [includeDemo, setIncludeDemo] = useState(process.env.NODE_ENV !== "production");
  const [viewMode, setViewMode] = useState<"list" | "map">("list");
  const [page, setPage] = useState(1);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [items, setItems] = useState<ComplaintSummaryItem[]>([]);
  const [mapMarkers, setMapMarkers] = useState<MapMarkerItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchComplaints = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        sort,
        page: String(page),
        limit: "12",
        includeDemo: String(includeDemo),
      });
      if (q.trim()) params.set("q", q.trim());
      if (category !== "ALL") params.set("category", category);
      if (statusGroup !== "ALL") params.set("statusGroup", statusGroup);
      if (area !== "ALL") params.set("area", area);
      if (timeframe !== "ALL") params.set("timeframe", timeframe);
      if (coords) {
        params.set("lat", String(coords.lat));
        params.set("lng", String(coords.lng));
      }

      const res = await fetch(`/api/v1/complaints?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setItems(json.data ?? []);
        setTotalPages(json.meta?.totalPages ?? 1);
        setTotal(json.meta?.total ?? 0);
      }

      if (viewMode === "map") {
        const mapParams = new URLSearchParams({ includeDemo: String(includeDemo) });
        if (category !== "ALL") mapParams.set("category", category);
        if (timeframe !== "ALL") mapParams.set("timeframe", timeframe);
        const mRes = await fetch(`/api/v1/complaints/map?${mapParams.toString()}`, {
          cache: "no-store",
        });
        if (mRes.ok) {
          const mJson = await mRes.json();
          setMapMarkers(mJson.data?.markers ?? []);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [q, category, statusGroup, area, timeframe, sort, includeDemo, page, coords, viewMode]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  const handleSortChange = (nextSort: string) => {
    setPage(1);
    setSort(nextSort);
    if (nextSort === "nearby" && !coords && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => setCoords({ lat: 12.9716, lng: 77.5946 })
      );
    }
  };

  const handleToggleSupport = async (id: string) => {
    if (!user) {
      pushToast("Please sign in to support civic complaints.", "info");
      router.push("/login");
      return;
    }
    const res = await fetch(`/api/v1/complaints/${id}/support`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      pushToast(json.error ?? "Unable to update support.", "error");
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              viewerSupported: json.data.supported,
              supportCount: json.data.supportCount,
              voiceIndexScore: json.data.voiceIndexScore,
              escalationLevel: json.data.escalationLevel,
            }
          : item
      )
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-civic-600 dark:text-civic-400 font-semibold flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" /> Public Grievance Explorer
          </span>
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1">
            Explore Bengaluru Civic Issues
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Search, filter, support, and monitor live neighborhood grievances across Bengaluru wards.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode("list")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors",
              viewMode === "list"
                ? "bg-civic-600 text-white border-civic-600"
                : "glass-panel text-slate-700 dark:text-slate-200"
            )}
          >
            <List className="w-4 h-4" /> List
          </button>
          <button
            onClick={() => setViewMode("map")}
            className={cn(
              "inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors",
              viewMode === "map"
                ? "bg-civic-600 text-white border-civic-600"
                : "glass-panel text-slate-700 dark:text-slate-200"
            )}
          >
            <MapIcon className="w-4 h-4" /> Map
          </button>
        </div>
      </div>

      {/* Filters Panel */}
      <div className="glass-panel rounded-2xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              value={q}
              onChange={(e) => {
                setPage(1);
                setQ(e.target.value);
              }}
              placeholder="Search ID, road, area, keyword..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-civic-500"
            />
          </div>

          <select
            value={category}
            onChange={(e) => {
              setPage(1);
              setCategory(e.target.value);
            }}
            className="md:col-span-3 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            aria-label="Filter by category"
          >
            <option value="ALL">All 17 Categories</option>
            {COMPLAINT_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={area}
            onChange={(e) => {
              setPage(1);
              setArea(e.target.value);
            }}
            className="md:col-span-2 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            aria-label="Filter by area"
          >
            <option value="ALL">All Areas</option>
            {BENGALURU_AREAS.map((a) => (
              <option key={a.name} value={a.name}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={statusGroup}
            onChange={(e) => {
              setPage(1);
              setStatusGroup(e.target.value);
            }}
            className="md:col-span-2 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            aria-label="Filter by status"
          >
            <option value="ALL">All Statuses</option>
            <option value="UNRESOLVED">Unresolved (Red)</option>
            <option value="IN_PROGRESS">In Progress (Yellow)</option>
            <option value="OVERDUE">Overdue Only</option>
            <option value="RESOLVED">Closed & Verified (Green)</option>
          </select>

          <select
            value={timeframe}
            onChange={(e) => {
              setPage(1);
              setTimeframe(e.target.value);
            }}
            className="md:col-span-1 px-2.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            aria-label="Filter by timeframe"
          >
            <option value="ALL">All Time</option>
            <option value="24h">24h</option>
            <option value="7d">7d</option>
            <option value="30d">30d</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {SORT_TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => handleSortChange(t.key)}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors",
                  sort === t.key
                    ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900"
                    : "bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(e) => {
                setPage(1);
                setIncludeDemo(e.target.checked);
              }}
              className="rounded border-slate-300 text-civic-600 focus:ring-civic-500"
            />
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Include Bengaluru Demo Dataset ({total} shown)
          </label>
        </div>
      </div>

      {viewMode === "map" ? (
        <div className="glass-panel rounded-3xl p-3">
          <BengaluruMapCanvas
            markers={mapMarkers}
            heatmapPoints={[]}
            showHeatmap={false}
            heightClass="h-[600px]"
          />
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, idx) => (
            <SkeletonCard key={idx} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching civic complaints found"
          description="Try widening your area, category, or demonstration dataset filters."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {items.map((item) => (
              <ComplaintCard
                key={item.id}
                item={item}
                onToggleSupport={handleToggleSupport}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-4 py-2 rounded-xl glass-panel text-xs font-semibold disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                Page {page} of {totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-4 py-2 rounded-xl glass-panel text-xs font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}
