"use client";

import dynamic from "next/dynamic";
export type { MapMarkerItem } from "./BengaluruMapCanvas";

export const BengaluruMapCanvas = dynamic(() => import("./BengaluruMapCanvas"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[540px] rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse flex items-center justify-center text-sm text-slate-500">
      Initializing Bengaluru GIS Map...
    </div>
  ),
});

export const PinPickerCanvas = dynamic(() => import("./PinPickerCanvas"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60 animate-pulse flex items-center justify-center text-sm text-slate-500">
      Loading Interactive Pin Picker...
    </div>
  ),
});
