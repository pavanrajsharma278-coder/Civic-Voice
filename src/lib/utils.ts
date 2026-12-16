import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { LIFECYCLE_STAGES, type LifecycleStageKey } from "./constants";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function getMarkerColor(
  status: string,
  isOverdue: boolean
): "RED" | "YELLOW" | "GREEN" {
  if (status === "CLOSED") return "GREEN";
  if (status === "REJECTED") return "RED";
  if (status === "INFO_REQUESTED") return "YELLOW";
  if (isOverdue) return "RED";
  const stage = LIFECYCLE_STAGES.find((s) => s.key === status);
  if (!stage) return "RED";
  return stage.markerColor;
}

export function getStageMeta(status: string) {
  if (status === "INFO_REQUESTED") {
    return {
      key: "INFO_REQUESTED",
      order: 7,
      label: "Additional Information Requested",
      shortLabel: "Info Requested",
      markerColor: "YELLOW" as const,
    };
  }
  if (status === "REJECTED") {
    return {
      key: "REJECTED",
      order: 11,
      label: "Rejected with Reason",
      shortLabel: "Rejected",
      markerColor: "RED" as const,
    };
  }
  return (
    LIFECYCLE_STAGES.find((s) => s.key === (status as LifecycleStageKey)) ??
    LIFECYCLE_STAGES[0]
  );
}

export function formatCountdown(targetIso: string | Date | null | undefined): {
  label: string;
  isOverdue: boolean;
  urgency: "normal" | "soon" | "overdue" | "completed";
} {
  if (!targetIso) {
    return { label: "Not scheduled", isOverdue: false, urgency: "normal" };
  }
  const target = typeof targetIso === "string" ? new Date(targetIso) : targetIso;
  const diffMs = target.getTime() - Date.now();
  const absHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
  const absDays = Math.floor(absHours / 24);
  const remHours = absHours % 24;

  if (diffMs < 0) {
    const label =
      absDays > 0
        ? `Overdue by ${absDays}d ${remHours}h`
        : `Overdue by ${Math.max(1, absHours)}h`;
    return { label, isOverdue: true, urgency: "overdue" };
  }

  const label =
    absDays > 0
      ? `${absDays}d ${remHours}h left`
      : `${Math.max(1, absHours)}h left`;
  return {
    label,
    isOverdue: false,
    urgency: absHours <= 12 ? "soon" : "normal",
  };
}

export function getEscalationBadge(level: string) {
  switch (level) {
    case "ESCALATED":
      return {
        label: "Escalated",
        className: "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30",
      };
    case "OVERDUE":
      return {
        label: "Overdue",
        className: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
      };
    case "HIGH_COMMUNITY_ATTENTION":
      return {
        label: "High Community Attention",
        className: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      };
    case "ATTENTION_REQUIRED":
      return {
        label: "Attention Required",
        className: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
      };
    default:
      return {
        label: "Normal",
        className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20",
      };
  }
}

export function normalizeIndianPhone(input: string): string {
  const cleaned = input.replace(/[^\d+]/g, "");
  if (cleaned.startsWith("+") && cleaned.length >= 11) return cleaned;
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return cleaned;
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.trim());
}
