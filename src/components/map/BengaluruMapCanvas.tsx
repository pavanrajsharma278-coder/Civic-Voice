"use client";

import React, { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import "leaflet.markercluster";
import "leaflet.heat";
import { BENGALURU_CENTER } from "@/lib/constants";

export type MapMarkerItem = {
  id: string;
  complaintCode: string;
  title: string;
  latitude: number;
  longitude: number;
  areaName: string;
  landmark: string | null;
  status: string;
  isOverdue: boolean;
  isDemo: boolean;
  supportCount: number;
  voiceIndexScore: number;
  escalationLevel: string;
  markerColor: "RED" | "YELLOW" | "GREEN";
  createdAt: string;
  category: { slug: string; name: string };
  ward: { id: string; name: string; wardNumber: number } | null;
  department: { name: string; code: string } | null;
};

export default function BengaluruMapCanvas({
  markers,
  heatmapPoints,
  showHeatmap,
  focusCenter,
  onSelectMarker,
  heightClass = "h-[600px]",
}: {
  markers: MapMarkerItem[];
  heatmapPoints: [number, number, number][];
  showHeatmap: boolean;
  focusCenter?: { lat: number; lng: number; zoom?: number } | null;
  onSelectMarker?: (marker: MapMarkerItem) => void;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const heatRef = useRef<L.Layer | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [BENGALURU_CENTER.lat, BENGALURU_CENTER.lng],
      zoom: BENGALURU_CENTER.zoom,
      zoomControl: true,
    });

    const tileUrl =
      process.env.NEXT_PUBLIC_MAP_TILE_URL ??
      "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";
    const attribution =
      process.env.NEXT_PUBLIC_MAP_ATTRIBUTION ??
      "&copy; OpenStreetMap contributors &copy; CARTO";

    L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      heatRef.current = null;
    };
  }, []);

  // Update markers & heatmap whenever data or toggle changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (clusterRef.current) {
      map.removeLayer(clusterRef.current);
      clusterRef.current = null;
    }
    if (heatRef.current) {
      map.removeLayer(heatRef.current);
      heatRef.current = null;
    }

    const clusterGroup = L.markerClusterGroup({
      chunkedLoading: true,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      maxClusterRadius: 48,
    });

    for (const m of markers) {
      const icon = L.divIcon({
        className: "civic-marker-pin",
        html: `<div class="civic-pin-dot civic-pin-${m.markerColor}" title="${m.complaintCode}"></div>`,
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });

      const marker = L.marker([m.latitude, m.longitude], { icon });

      const colorHex =
        m.markerColor === "GREEN"
          ? "#10b981"
          : m.markerColor === "YELLOW"
          ? "#f59e0b"
          : "#ef4444";

      const popupHtml = `
        <div style="padding:14px;font-family:Inter,sans-serif;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <span style="font-family:monospace;font-size:11px;font-weight:700;color:#3b6bf6;">${m.complaintCode}</span>
            <span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;background:${colorHex}20;color:${colorHex};border:1px solid ${colorHex}45;">
              ${m.status.replaceAll("_", " ")}
            </span>
          </div>
          <div style="font-weight:700;font-size:13px;line-height:1.35;margin-bottom:6px;">${m.title.replace(/</g, "&lt;")}</div>
          <div style="font-size:11px;color:#64748b;margin-bottom:8px;">
            ${m.category.name} • ${m.areaName}${m.ward ? ` (Ward ${m.ward.wardNumber})` : ""}
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;font-size:11px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.2);">
            <span>🔥 CVI <strong>${Math.round(m.voiceIndexScore)}</strong> • 👍 <strong>${m.supportCount}</strong></span>
            <a href="/complaints/${m.id}" style="color:#2563eb;font-weight:700;text-decoration:none;">Inspect →</a>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on("click", () => {
        onSelectMarker?.(m);
      });
      clusterGroup.addLayer(marker);
    }

    map.addLayer(clusterGroup);
    clusterRef.current = clusterGroup;

    if (showHeatmap && heatmapPoints.length > 0) {
      const heatLayerFactory = (L as unknown as { heatLayer?: (pts: [number, number, number][], opts: object) => L.Layer }).heatLayer;
      if (heatLayerFactory) {
        const heat = heatLayerFactory(heatmapPoints, {
          radius: 28,
          blur: 20,
          maxZoom: 15,
        });
        heat.addTo(map);
        heatRef.current = heat;
      }
    }
  }, [markers, heatmapPoints, showHeatmap, onSelectMarker]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCenter) return;
    map.flyTo([focusCenter.lat, focusCenter.lng], focusCenter.zoom ?? 14, {
      duration: 0.9,
    });
  }, [focusCenter]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden z-10`}
      data-testid="bengaluru-leaflet-map"
    />
  );
}
