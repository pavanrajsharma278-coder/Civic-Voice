"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Crosshair,
  Flame,
  Layers,
  List,
  Maximize2,
  Minimize2,
  Search,
  X,
  ArrowUpRight,
} from "lucide-react";
import { BENGALURU_AREAS, COMPLAINT_CATEGORIES } from "@/lib/constants";
import { BengaluruMapCanvas, type MapMarkerItem } from "@/components/map/DynamicMaps";
import { CviBadge, DemoBadge, StatusPill } from "@/components/ui/CivicBadges";
import { cn } from "@/lib/utils";
import { useApp } from "@/components/providers/AppProviders";

export default function MapPage() {
  const { pushToast } = useApp();
  const [markers, setMarkers] = useState<MapMarkerItem[]>([]);
  const [heatmapPoints, setHeatmapPoints] = useState<[number, number, number][]>([]);
  const [category, setCategory] = useState("ALL");
  const [markerColor, setMarkerColor] = useState("ALL");
  const [wardName, setWardName] = useState("ALL");
  const [timeframe, setTimeframe] = useState("ALL");
  const [includeDemo, setIncludeDemo] = useState(process.env.NODE_ENV !== "production");
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showListDrawer, setShowListDrawer] = useState(false);
  const [areaQuery, setAreaQuery] = useState("");
  const [focusCenter, setFocusCenter] = useState<{ lat: number; lng: number; zoom?: number } | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<MapMarkerItem | null>(null);

  const loadMapData = useCallback(async () => {
    const params = new URLSearchParams({ includeDemo: String(includeDemo) });
    if (category !== "ALL") params.set("category", category);
    if (markerColor !== "ALL") params.set("markerColor", markerColor);
    if (timeframe !== "ALL") params.set("timeframe", timeframe);

    const res = await fetch(`/api/v1/complaints/map?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      let list: MapMarkerItem[] = json.data?.markers ?? [];
      if (wardName !== "ALL") {
        list = list.filter((m) => m.areaName.toLowerCase().includes(wardName.toLowerCase()));
      }
      setMarkers(list);
      setHeatmapPoints(
        list.map((m) => [m.latitude, m.longitude, Math.min(1, Math.max(0.25, m.voiceIndexScore / 100))])
      );
    }
  }, [category, markerColor, wardName, timeframe, includeDemo]);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  const handleAreaSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!areaQuery.trim()) return;
    const res = await fetch(`/api/v1/geocode?q=${encodeURIComponent(areaQuery.trim())}`);
    if (res.ok) {
      const json = await res.json();
      const first = json.data?.results?.[0];
      if (first) {
        setFocusCenter({ lat: first.lat, lng: first.lng, zoom: 14 });
        pushToast(`Centered map on ${first.name}`, "info");
      } else {
        pushToast("Area not found in Bengaluru directory.", "error");
      }
    }
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      pushToast("Browser geolocation is unavailable.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFocusCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude, zoom: 15 });
        pushToast("Centered on your GPS coordinates.", "success");
      },
      () => pushToast("Location permission denied or unavailable.", "error")
    );
  };

  const redCount = markers.filter((m) => m.markerColor === "RED").length;
  const yellowCount = markers.filter((m) => m.markerColor === "YELLOW").length;
  const greenCount = markers.filter((m) => m.markerColor === "GREEN").length;

  return (
    <div
      className={cn(
        "max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-4",
        fullscreen && "fixed inset-0 z-[100] max-w-none bg-slate-50 dark:bg-obsidian-950 p-4 overflow-y-auto"
      )}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900 dark:text-white">
            Bengaluru Interactive Civic Map
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Real coordinates across Bengaluru wards • Click any marker or cluster to inspect grievance status & SLA.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDetectGps}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-panel text-xs font-semibold hover:border-civic-500"
          >
            <Crosshair className="w-3.5 h-3.5 text-civic-500" /> My Location
          </button>
          <button
            onClick={() => setShowHeatmap((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border",
              showHeatmap
                ? "bg-amber-500 text-white border-amber-500"
                : "glass-panel text-slate-700 dark:text-slate-200"
            )}
          >
            <Flame className="w-3.5 h-3.5" /> Heatmap
          </button>
          <button
            onClick={() => setShowListDrawer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-panel text-xs font-semibold"
          >
            <List className="w-3.5 h-3.5" /> List ({markers.length})
          </button>
          <button
            onClick={() => setFullscreen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl glass-panel text-xs font-semibold"
          >
            {fullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            {fullscreen ? "Exit" : "Fullscreen"}
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="glass-panel rounded-2xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-center">
        <form onSubmit={handleAreaSearch} className="lg:col-span-2 relative flex">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={areaQuery}
            onChange={(e) => setAreaQuery(e.target.value)}
            placeholder="Fly to Bengaluru area (e.g. Jayanagar)..."
            className="w-full pl-9 pr-16 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1 px-2.5 py-1 rounded-lg bg-civic-600 text-white text-[11px] font-semibold"
          >
            Go
          </button>
        </form>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="ALL">All Categories</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={wardName}
          onChange={(e) => {
            const val = e.target.value;
            setWardName(val);
            const found = BENGALURU_AREAS.find((a) => a.name === val);
            if (found) setFocusCenter({ lat: found.lat, lng: found.lng, zoom: 14 });
          }}
          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="ALL">All Wards / Areas</option>
          {BENGALURU_AREAS.map((a) => (
            <option key={a.name} value={a.name}>
              {a.name} (Ward {a.wardNumber})
            </option>
          ))}
        </select>

        <select
          value={timeframe}
          onChange={(e) => setTimeframe(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
        >
          <option value="ALL">All Time</option>
          <option value="24h">Last 24 Hours</option>
          <option value="7d">Last 7 Days</option>
          <option value="30d">Last 30 Days</option>
        </select>

        <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 px-1 cursor-pointer">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
          />
          <Layers className="w-3.5 h-3.5" /> Demo Records
        </label>
      </div>

      {/* Color Legend Filter Pills */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={() => setMarkerColor("ALL")}
          className={cn(
            "px-3 py-1.5 rounded-full font-semibold border",
            markerColor === "ALL" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "glass-panel"
          )}
        >
          All Markers ({markers.length})
        </button>
        <button
          onClick={() => setMarkerColor("RED")}
          className={cn(
            "px-3 py-1.5 rounded-full font-semibold border inline-flex items-center gap-1.5",
            markerColor === "RED"
              ? "bg-rose-600 text-white border-rose-600"
              : "glass-panel text-rose-600 dark:text-rose-400"
          )}
        >
          <span className="w-2 h-2 rounded-full bg-current" /> Red: Unresolved / Overdue ({redCount})
        </button>
        <button
          onClick={() => setMarkerColor("YELLOW")}
          className={cn(
            "px-3 py-1.5 rounded-full font-semibold border inline-flex items-center gap-1.5",
            markerColor === "YELLOW"
              ? "bg-amber-500 text-white border-amber-500"
              : "glass-panel text-amber-600 dark:text-amber-400"
          )}
        >
          <span className="w-2 h-2 rounded-full bg-current" /> Yellow: Acknowledged / Investigating ({yellowCount})
        </button>
        <button
          onClick={() => setMarkerColor("GREEN")}
          className={cn(
            "px-3 py-1.5 rounded-full font-semibold border inline-flex items-center gap-1.5",
            markerColor === "GREEN"
              ? "bg-emerald-600 text-white border-emerald-600"
              : "glass-panel text-emerald-600 dark:text-emerald-400"
          )}
        >
          <span className="w-2 h-2 rounded-full bg-current" /> Green: Resolved & Verified ({greenCount})
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 relative">
        <div className={cn("glass-panel rounded-3xl p-2.5", showListDrawer ? "lg:col-span-8" : "lg:col-span-12")}>
          <BengaluruMapCanvas
            markers={markers}
            heatmapPoints={heatmapPoints}
            showHeatmap={showHeatmap}
            focusCenter={focusCenter}
            onSelectMarker={setSelectedMarker}
            heightClass={fullscreen ? "h-[calc(100vh-240px)]" : "h-[580px]"}
          />
        </div>

        {showListDrawer && (
          <div className="lg:col-span-4 glass-panel rounded-3xl p-4 h-[596px] overflow-y-auto space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm">Visible Map Reports ({markers.length})</h2>
              <button onClick={() => setShowListDrawer(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            {markers.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setFocusCenter({ lat: m.latitude, lng: m.longitude, zoom: 16 });
                  setSelectedMarker(m);
                }}
                className="w-full text-left p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 hover:border-civic-500 border border-transparent transition-all space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-civic-600 dark:text-civic-400">
                    {m.complaintCode}
                  </span>
                  <StatusPill status={m.status} isOverdue={m.isOverdue} />
                </div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                  {m.title}
                </div>
                <div className="text-[11px] text-slate-500">
                  {m.category.name} • {m.areaName}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Selected Marker Preview Strip */}
      <AnimatePresence>
        {selectedMarker && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-civic-500/30"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold text-civic-600 dark:text-civic-400">
                  {selectedMarker.complaintCode}
                </span>
                <StatusPill status={selectedMarker.status} isOverdue={selectedMarker.isOverdue} />
                <CviBadge
                  score={selectedMarker.voiceIndexScore}
                  escalationLevel={selectedMarker.escalationLevel}
                />
                <DemoBadge isDemo={selectedMarker.isDemo} />
              </div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                {selectedMarker.title}
              </h3>
              <p className="text-xs text-slate-500">
                {selectedMarker.areaName} • Lat {selectedMarker.latitude}, Lng {selectedMarker.longitude}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/complaints/${selectedMarker.id}`}
                className="px-4 py-2.5 rounded-xl bg-civic-600 text-white text-xs font-semibold inline-flex items-center gap-1"
              >
                Inspect Full Timeline <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
              <button
                onClick={() => setSelectedMarker(null)}
                className="p-2 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
