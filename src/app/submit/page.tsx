"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  Layers,
  MapPin,
  Search,
  ThumbsUp,
  Upload,
} from "lucide-react";
import { BENGALURU_AREAS, BENGALURU_CENTER, COMPLAINT_CATEGORIES } from "@/lib/constants";
import { PinPickerCanvas } from "@/components/map/DynamicMaps";
import { CategoryIcon } from "@/components/ui/CivicBadges";
import { useApp } from "@/components/providers/AppProviders";
import { cn, formatDistance } from "@/lib/utils";

type SimilarMatch = {
  id: string;
  complaintCode: string;
  title: string;
  areaName: string;
  supportCount: number;
  distanceMeters: number;
  status: string;
  reasons: string[];
};

export default function SubmitComplaintPage() {
  const router = useRouter();
  const { user, authLoading, pushToast } = useApp();

  const [step, setStep] = useState(1);
  const [categorySlug, setCategorySlug] = useState<string>("POTHOLE");
  const [subcategory, setSubcategory] = useState<string>("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [lat, setLat] = useState<number>(BENGALURU_AREAS[0].lat);
  const [lng, setLng] = useState<number>(BENGALURU_AREAS[0].lng);
  const [areaName, setAreaName] = useState<string>(BENGALURU_AREAS[0].name);
  const [landmark, setLandmark] = useState("");
  const [areaSearch, setAreaSearch] = useState("");

  const [similarMatches, setSimilarMatches] = useState<SimilarMatch[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [linkedClusterId, setLinkedClusterId] = useState<string | undefined>(undefined);

  const [uploadedMedia, setUploadedMedia] = useState<
    Array<{ id: string; url: string; originalFilename: string; mimeType: string; isPrivate?: boolean }>
  >([]);
  const [uploadPrivate, setUploadPrivate] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [acceptPrivacyPolicy, setAcceptPrivacyPolicy] = useState(false);

  const activeCategory =
    COMPLAINT_CATEGORIES.find((c) => c.slug === categorySlug) ?? COMPLAINT_CATEGORIES[0];

  useEffect(() => {
    setSubcategory(activeCategory.subcategories[0] ?? "");
  }, [activeCategory]);

  const fetchSimilar = async () => {
    setLoadingMatches(true);
    try {
      const params = new URLSearchParams({
        category: categorySlug,
        subcategory,
        lat: String(lat),
        lng: String(lng),
        q: `${title} ${description}`,
      });
      const res = await fetch(`/api/v1/complaints/similar?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setSimilarMatches(json.data?.matches ?? []);
      }
    } finally {
      setLoadingMatches(false);
    }
  };

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      pushToast("Geolocation not supported.", "error");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const clampedLat = Math.min(13.3, Math.max(12.65, pos.coords.latitude));
        const clampedLng = Math.min(77.9, Math.max(77.3, pos.coords.longitude));
        setLat(Number(clampedLat.toFixed(6)));
        setLng(Number(clampedLng.toFixed(6)));
        pushToast("GPS coordinates updated.", "success");
      },
      () => pushToast("Unable to access GPS. Click the map directly to place pin.", "error")
    );
  };

  const handleSearchArea = async () => {
    if (!areaSearch.trim()) return;
    const res = await fetch(`/api/v1/geocode?q=${encodeURIComponent(areaSearch.trim())}`);
    if (res.ok) {
      const json = await res.json();
      const first = json.data?.results?.[0];
      if (first) {
        setLat(Number(first.lat.toFixed(6)));
        setLng(Number(first.lng.toFixed(6)));
        setAreaName(first.name);
        pushToast(`Pin moved to ${first.name}`, "info");
      } else {
        pushToast("Area not found in Bengaluru.", "error");
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        if (uploadPrivate) fd.append("isPrivate", "true");
        const res = await fetch("/api/v1/media/upload", {
          method: "POST",
          body: fd,
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json) {
          pushToast(
            json?.error ??
              (res.status === 413
                ? `${file.name} exceeds the maximum upload size.`
                : `Upload failed for ${file.name}`),
            "error"
          );
        } else {
          setUploadedMedia((prev) => [
            ...prev,
            {
              id: json.data.media.id,
              url: json.data.url,
              originalFilename: json.data.media.originalFilename,
              mimeType: json.data.media.mimeType,
              isPrivate: Boolean(json.data.media.isPrivate),
            },
          ]);
        }
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSupportExisting = async (complaintId: string) => {
    const res = await fetch(`/api/v1/complaints/${complaintId}/support`, { method: "POST" });
    if (res.ok) {
      pushToast("Supported existing complaint! Redirecting to tracking page.", "success");
      router.push(`/complaints/${complaintId}`);
    }
  };

  const handleFinalSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categorySlug,
          subcategory,
          title,
          description,
          latitude: lat,
          longitude: lng,
          areaName,
          landmark,
          linkedClusterId,
          mediaIds: uploadedMedia.map((m) => m.id),
          acceptPrivacyPolicy,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        pushToast(json.error ?? "Submission failed.", "error");
        return;
      }
      pushToast(
        `Complaint ${json.data.complaint.complaintCode} submitted & routed!`,
        "success"
      );
      router.push(`/complaints/${json.data.complaint.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center glass-panel rounded-3xl mt-10 p-8 space-y-4">
        <h1 className="font-display font-bold text-2xl">Sign In to Submit a Civic Grievance</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Verified citizen accounts protect community trust and let you track real-time
          acknowledgement, SLA timers, and resolution verification.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/login"
            className="px-5 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold"
          >
            Register with OTP
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="space-y-2">
        <span className="text-xs font-mono uppercase tracking-wider text-civic-600 font-semibold">
          Guided Grievance Submission
        </span>
        <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
          Report a Civic Issue in Bengaluru
        </h1>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { num: 1, label: "Category & Details" },
          { num: 2, label: "Exact Map Pin" },
          { num: 3, label: "Similar Check" },
          { num: 4, label: "Evidence & Submit" },
        ].map((s) => (
          <div
            key={s.num}
            className={cn(
              "rounded-2xl p-3 border text-xs transition-colors",
              step === s.num
                ? "bg-civic-600 text-white border-civic-600 shadow-sm"
                : step > s.num
                ? "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "glass-panel text-slate-500"
            )}
          >
            <div className="font-mono font-bold text-[10px]">STEP {s.num}</div>
            <div className="font-semibold truncate">{s.label}</div>
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {step === 1 && (
          <motion.div
            key="step1"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
          >
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                Select Civic Category (17 Domains)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {COMPLAINT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => setCategorySlug(cat.slug)}
                    className={cn(
                      "p-3 rounded-2xl border text-left transition-all flex items-center gap-2.5",
                      categorySlug === cat.slug
                        ? "bg-civic-600 text-white border-civic-600 shadow-sm"
                        : "bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-civic-500"
                    )}
                  >
                    <CategoryIcon name={cat.iconName} className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-semibold leading-tight">{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Subcategory</label>
                <select
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  {activeCategory.subcategories.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  Auto-Routed Department
                </label>
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-sm font-medium text-slate-700 dark:text-slate-300">
                  Code: {activeCategory.defaultDepartmentCode} • Target {activeCategory.sla.resolve}h
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Issue Title (min 8 characters)
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deep waterlogged pothole outside Jayanagar Metro exit"
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">
                Detailed Description (min 20 characters)
              </label>
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe severity, duration, commuter/public impact, and safety risks..."
                className="w-full px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={title.trim().length < 8 || description.trim().length < 20}
                onClick={() => setStep(2)}
                className="px-6 py-3 rounded-xl bg-civic-600 text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center gap-2"
              >
                Next: Exact Location <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div
            key="step2"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg">Pin Exact Bengaluru Location</h2>
                <p className="text-xs text-slate-500">
                  Click anywhere on the map or drag the blue pin to mark the exact issue coordinates.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGeolocate}
                className="px-3.5 py-2 rounded-xl border border-civic-500 text-civic-600 dark:text-civic-400 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Crosshair className="w-3.5 h-3.5" /> Detect My GPS
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    value={areaSearch}
                    onChange={(e) => setAreaSearch(e.target.value)}
                    placeholder="Search Bengaluru locality (e.g. Indiranagar, Hebbal)..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSearchArea}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                >
                  Locate
                </button>
              </div>

              <select
                value={areaName}
                onChange={(e) => {
                  const found = BENGALURU_AREAS.find((a) => a.name === e.target.value);
                  setAreaName(e.target.value);
                  if (found) {
                    setLat(found.lat);
                    setLng(found.lng);
                  }
                }}
                className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              >
                {BENGALURU_AREAS.map((a) => (
                  <option key={a.name} value={a.name}>
                    {a.name} (Ward {a.wardNumber})
                  </option>
                ))}
              </select>
            </div>

            <PinPickerCanvas
              lat={lat || BENGALURU_CENTER.lat}
              lng={lng || BENGALURU_CENTER.lng}
              onChange={(nextLat, nextLng) => {
                setLat(nextLat);
                setLng(nextLng);
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Area / Neighborhood</label>
                <input
                  value={areaName}
                  onChange={(e) => setAreaName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nearby Landmark</label>
                <input
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="e.g. Opposite Metro Pillar 42"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Coordinates</label>
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono">
                  {lat}, {lng}
                </div>
              </div>
            </div>

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep(3);
                  fetchSimilar();
                }}
                className="px-6 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                Check Nearby Similar Issues <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div
            key="step3"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <Layers className="w-5 h-5 text-civic-500" />
                Intelligent Similar Complaint Discovery
              </h2>
              <p className="text-xs text-slate-500">
                Supporting an existing nearby issue boosts its Community Voice Index without
                creating duplicate work orders—or you can link and submit your own evidence.
              </p>
            </div>

            {loadingMatches ? (
              <div className="p-8 text-center text-sm text-slate-500 animate-pulse">
                Scanning Bengaluru ward radius (3.5 km) for related reports...
              </div>
            ) : similarMatches.length === 0 ? (
              <div className="p-6 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-sm text-emerald-700 dark:text-emerald-300">
                No duplicate open issues detected nearby. Proceed to attach photographic/video
                evidence and submit your report!
              </div>
            ) : (
              <div className="space-y-3">
                {similarMatches.map((m) => (
                  <div
                    key={m.id}
                    className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-civic-600">
                        <span>{m.complaintCode}</span>
                        <span>• {formatDistance(m.distanceMeters)} away</span>
                        <span>• 👍 {m.supportCount}</span>
                      </div>
                      <div className="font-semibold text-sm">{m.title}</div>
                      <div className="text-[11px] text-slate-500">{m.reasons.join(" • ")}</div>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSupportExisting(m.id)}
                        className="px-3.5 py-2 rounded-xl bg-civic-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <ThumbsUp className="w-3.5 h-3.5" /> Support Existing
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLinkedClusterId(m.id);
                          setStep(4);
                        }}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                      >
                        Link & Submit Separate Report
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-6 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                Continue to Evidence Upload <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {step === 4 && (
          <motion.div
            key="step4"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-2">
              <h2 className="font-display font-bold text-lg">
                Upload Evidence & Confirm Submission
              </h2>
              <p className="text-xs text-slate-500">
                Supported formats: JPEG, PNG, WebP (up to 10 MB) or MP4, WebM video (up to 25 MB).
                Files are verified server-side by magic-byte signature.
              </p>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={uploadPrivate}
                onChange={(e) => setUploadPrivate(e.target.checked)}
              />
              <span>
                Mark uploaded files as <strong>Private Personal Evidence</strong> (encrypted &amp; restricted to you and assigned officials)
              </span>
            </label>

            <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center cursor-pointer hover:border-civic-500 transition-colors">
              <Upload className="w-7 h-7 text-civic-500 mx-auto mb-2" />
              <div className="text-sm font-semibold">
                {uploading ? "Validating & uploading file..." : "Click to attach photos or videos"}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Optional but strongly recommended for faster inspection
              </div>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            {uploadedMedia.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {uploadedMedia.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800"
                  >
                    {m.mimeType.startsWith("video/") ? (
                      <video src={m.url} className="w-full h-28 object-cover" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.url} alt={m.originalFilename} className="w-full h-28 object-cover" />
                    )}
                    <div className="p-2 text-[11px] truncate font-medium">{m.originalFilename}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-2xl p-4 bg-slate-100/80 dark:bg-slate-900/70 space-y-2 text-xs">
              <div className="font-bold text-slate-900 dark:text-white">Submission Summary</div>
              <div>
                <strong>Category:</strong> {activeCategory.name} ({subcategory})
              </div>
              <div>
                <strong>Title:</strong> {title}
              </div>
              <div className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-civic-500" />
                <strong>Location:</strong> {areaName} ({lat}, {lng}) {landmark ? `• ${landmark}` : ""}
              </div>
              {linkedClusterId && (
                <div className="text-civic-600 font-semibold">
                  Linked to nearby similar complaint cluster.
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-800">
              <input
                type="checkbox"
                checked={acceptPrivacyPolicy}
                onChange={(e) => setAcceptPrivacyPolicy(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I confirm this grievance report is truthful and agree to the{" "}
                <Link href="/privacy" target="_blank" className="text-civic-600 font-semibold hover:underline">
                  Civic Voice Privacy Policy
                </Link>{" "}
                (only my public display name, issue location, and non-private evidence appear publicly).
              </span>
            </label>

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" /> Back
              </button>
              <button
                type="button"
                disabled={submitting || !acceptPrivacyPolicy}
                onClick={handleFinalSubmit}
                className="px-6 py-3 rounded-xl bg-gradient-to-r from-civic-600 to-indigo-600 text-white text-sm font-semibold shadow-glow disabled:opacity-50 inline-flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? "Submitting & Routing..." : "Submit Grievance"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
