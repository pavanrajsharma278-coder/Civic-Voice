"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCircle2,
  Clock,
  FilePlus2,
  MapPin,
  Settings,
  ThumbsUp,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { ComplaintCard, type ComplaintSummaryItem } from "@/components/complaints/ComplaintCard";
import { EmptyState, SkeletonCard } from "@/components/ui/CivicBadges";

export default function CitizenDashboardPage() {
  const { user, authLoading, pushToast, refreshUser, logout } = useApp();
  const [myComplaints, setMyComplaints] = useState<ComplaintSummaryItem[]>([]);
  const [nearbyComplaints, setNearbyComplaints] = useState<ComplaintSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState("");
  const [prefs, setPrefs] = useState({
    inAppEnabled: true,
    emailEnabled: true,
    smsEnabled: false,
    statusUpdates: true,
    commentAlerts: true,
    overdueAlerts: true,
  });

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [mineRes, nearRes, profRes] = await Promise.all([
        fetch("/api/v1/complaints?mine=true&limit=24", { cache: "no-store" }),
        fetch("/api/v1/complaints?sort=trending&limit=4", { cache: "no-store" }),
        fetch("/api/v1/profile", { cache: "no-store" }),
      ]);
      if (mineRes.ok) {
        const j = await mineRes.json();
        setMyComplaints(j.data ?? []);
      }
      if (nearRes.ok) {
        const j = await nearRes.json();
        setNearbyComplaints(j.data ?? []);
      }
      if (profRes.ok) {
        const j = await profRes.json();
        setDisplayName(j.data?.profile?.displayName ?? user.displayName);
        if (j.data?.profile?.notificationPreference) {
          setPrefs(j.data.profile.notificationPreference);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) loadDashboard();
    else if (!authLoading) setLoading(false);
  }, [user, authLoading, loadDashboard]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName, preferences: prefs }),
    });
    if (res.ok) {
      await refreshUser();
      pushToast("Profile & notification preferences saved.", "success");
    }
  };

  const deleteAccount = async () => {
    if (
      !window.confirm(
        "Permanently anonymize your account? Your email, mobile number, and name will be erased and you will be signed out."
      )
    ) {
      return;
    }
    const res = await fetch("/api/v1/profile", { method: "DELETE" });
    if (res.ok) {
      await logout();
      pushToast("Your personal details have been anonymized and erased.", "info");
    } else {
      pushToast("Could not delete account. Please try again.", "error");
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center glass-panel rounded-3xl mt-12 p-8 space-y-4">
        <h1 className="font-display font-bold text-2xl">Citizen Dashboard</h1>
        <p className="text-sm text-slate-500">Sign in to view your submitted grievances and notifications.</p>
        <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold">
          Sign In
        </Link>
      </div>
    );
  }

  const totalSubmitted = myComplaints.length;
  const pending = myComplaints.filter((c) =>
    ["SUBMITTED", "RECEIVED_BY_CIVIC_VOICE", "ROUTING_INITIATED", "DEPARTMENT_DELIVERY_CONFIRMED"].includes(c.status)
  ).length;
  const investigating = myComplaints.filter((c) =>
    ["DEPARTMENT_ACKNOWLEDGED", "OFFICER_ASSIGNED", "INVESTIGATION_STARTED", "ACTION_INITIATED"].includes(c.status)
  ).length;
  const resolved = myComplaints.filter((c) =>
    ["RESOLUTION_SUBMITTED", "CITIZEN_VERIFICATION", "CLOSED"].includes(c.status)
  ).length;
  const supportReceived = myComplaints.reduce((acc, c) => acc + c.supportCount, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
            Citizen Accountability Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Welcome, {user?.fullName ?? "Citizen"} • Track your grievances, verify resolutions, and manage alerts.
          </p>
        </div>
        <Link
          href="/submit"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-civic-600 to-indigo-600 text-white text-sm font-semibold shadow-glow"
        >
          <FilePlus2 className="w-4 h-4" /> Submit New Complaint
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: "Total Submitted", value: totalSubmitted, icon: MapPin, tone: "text-civic-600" },
          { label: "Pending Routing/Ack", value: pending, icon: Clock, tone: "text-rose-500" },
          { label: "Under Investigation", value: investigating, icon: Bell, tone: "text-amber-500" },
          { label: "Resolved / Verified", value: resolved, icon: CheckCircle2, tone: "text-emerald-500" },
          { label: "Community Support", value: supportReceived, icon: ThumbsUp, tone: "text-indigo-500" },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="glass-panel rounded-2xl p-4 space-y-1">
              <Icon className={`w-4 h-4 ${kpi.tone}`} />
              <div className="text-2xl font-display font-extrabold tabular-nums">{kpi.value}</div>
              <div className="text-xs text-slate-500">{kpi.label}</div>
            </div>
          );
        })}
      </div>

      {/* My Complaints */}
      <div className="space-y-4">
        <h2 className="font-display font-bold text-xl">Your Submitted Complaints</h2>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : myComplaints.length === 0 ? (
          <EmptyState
            title="You haven't submitted any complaints yet"
            description="Spot a pothole, broken streetlight, or garbage blackspot in Bengaluru? Report it in 60 seconds."
            action={
              <Link
                href="/submit"
                className="inline-block px-5 py-2.5 rounded-xl bg-civic-600 text-white text-xs font-semibold"
              >
                Report Your First Issue
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {myComplaints.map((c) => (
              <ComplaintCard key={c.id} item={c} />
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Nearby / Trending */}
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display font-bold text-xl">High-Priority Bengaluru Issues Nearby</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {nearbyComplaints.map((c) => (
              <ComplaintCard key={c.id} item={c} />
            ))}
          </div>
        </div>

        {/* Profile & Notification Preferences */}
        <form onSubmit={saveProfile} className="lg:col-span-5 glass-panel rounded-3xl p-6 space-y-4 h-fit">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <Settings className="w-5 h-5 text-civic-500" /> Profile & Alert Preferences
          </h2>

          <div>
            <label className="block text-xs font-semibold mb-1">Public Display Name</label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </div>

          <div className="space-y-2 text-xs">
            {[
              { key: "inAppEnabled", label: "In-App Notification Centre" },
              { key: "emailEnabled", label: "Email Notifications (when Resend configured)" },
              { key: "smsEnabled", label: "SMS Notifications (when Twilio configured)" },
              { key: "statusUpdates", label: "Complaint Status Transitions" },
              { key: "commentAlerts", label: "Community Comments & Replies" },
              { key: "overdueAlerts", label: "SLA Overdue Alerts" },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100/70 dark:bg-slate-900/60 cursor-pointer">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[item.key as keyof typeof prefs]}
                  onChange={(e) =>
                    setPrefs((p) => ({ ...p, [item.key]: e.target.checked }))
                  }
                />
              </label>
            ))}
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-civic-600 text-white text-sm font-semibold"
          >
            Save Preferences
          </button>

          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="text-[11px] text-slate-500">
              Data Privacy &amp; Retention:{" "}
              <Link href="/privacy" className="text-civic-600 hover:underline">
                Read Privacy Policy
              </Link>
            </div>
            <button
              type="button"
              onClick={deleteAccount}
              className="w-full py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10"
            >
              Anonymize &amp; Delete My Personal Account
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
