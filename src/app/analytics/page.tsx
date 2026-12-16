"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, CheckCircle2, Clock, Flame, Layers } from "lucide-react";

type AnalyticsPayload = {
  hasDemoRecords: boolean;
  includeDemo: boolean;
  summary: {
    totalComplaints: number;
    resolvedComplaints: number;
    pendingComplaints: number;
    overdueComplaints: number;
    totalSupports: number;
    avgResolutionHours: number;
  };
  categoryDistribution: Array<{ name: string; count: number }>;
  wardPerformance: Array<{
    wardName: string;
    total: number;
    resolved: number;
    pending: number;
    overdue: number;
  }>;
  departmentPerformance: Array<{
    code: string;
    name: string;
    total: number;
    resolved: number;
    overdue: number;
    avgCvi: number;
  }>;
  monthlyTrends: Array<{ month: string; submitted: number; resolved: number }>;
};

const CHART_COLORS = ["#3b6bf6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899"];

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [includeDemo, setIncludeDemo] = useState(process.env.NODE_ENV !== "production");

  useEffect(() => {
    const load = async () => {
      const res = await fetch(`/api/v1/analytics?includeDemo=${includeDemo}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json.data);
      }
    };
    load();
  }, [includeDemo]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-civic-600 font-semibold flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5" /> Live PostgreSQL Aggregations
          </span>
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1">
            Public Accountability Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Every KPI and visualization below is computed directly from real database records.
          </p>
        </div>

        <label className="glass-panel rounded-xl px-4 py-2.5 inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={includeDemo}
            onChange={(e) => setIncludeDemo(e.target.checked)}
          />
          Include Demonstration Dataset
        </label>
      </div>

      {data?.hasDemoRecords && includeDemo && (
        <div className="p-3.5 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-xs text-indigo-800 dark:text-indigo-200">
          <strong>Demonstration Dataset Active:</strong> Figures currently combine live citizen
          reports with labeled Bengaluru demonstration records. Uncheck &ldquo;Include Demonstration
          Dataset&rdquo; above to isolate live non-demo records only.
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: "Total Reports", value: data.summary.totalComplaints, icon: Layers },
              { label: "Resolved", value: data.summary.resolvedComplaints, icon: CheckCircle2 },
              { label: "Pending", value: data.summary.pendingComplaints, icon: Clock },
              { label: "Overdue", value: data.summary.overdueComplaints, icon: Flame },
              { label: "Total Supports", value: data.summary.totalSupports, icon: BarChart3 },
              { label: "Avg Resolve (hrs)", value: data.summary.avgResolutionHours, icon: Clock },
            ].map((k) => {
              const Icon = k.icon;
              return (
                <div key={k.label} className="glass-panel rounded-2xl p-4 space-y-1">
                  <Icon className="w-4 h-4 text-civic-500" />
                  <div className="text-2xl font-display font-extrabold tabular-nums">
                    {k.value}
                  </div>
                  <div className="text-xs text-slate-500">{k.label}</div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display font-bold text-lg">Ward Performance Breakdown</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.wardPerformance}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="wardName" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="resolved" name="Resolved" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="pending" name="Pending" fill="#3b6bf6" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="overdue" name="Overdue" fill="#ef4444" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display font-bold text-lg">Category Distribution</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categoryDistribution.slice(0, 7)}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={95}
                      label
                    >
                      {data.categoryDistribution.slice(0, 7).map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display font-bold text-lg">Department Load & Overdue</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentPerformance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="code" type="category" tick={{ fontSize: 11 }} width={80} />
                    <Tooltip />
                    <Bar dataKey="total" name="Total" fill="#3b6bf6" radius={[0, 6, 6, 0]} />
                    <Bar dataKey="resolved" name="Resolved" fill="#10b981" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-3xl p-6 space-y-4">
              <h2 className="font-display font-bold text-lg">Monthly Submission vs Resolution Trend</h2>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="submitted"
                      name="Submitted"
                      stroke="#3b6bf6"
                      strokeWidth={2.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="resolved"
                      name="Resolved"
                      stroke="#10b981"
                      strokeWidth={2.5}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
