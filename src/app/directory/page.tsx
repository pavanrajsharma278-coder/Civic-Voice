"use client";

import React, { useEffect, useState } from "react";
import { Building2, Search, ShieldAlert, Users, Wrench } from "lucide-react";

type DirectoryPayload = {
  wards: Array<{
    id: string;
    wardNumber: number;
    name: string;
    zone: string;
    mlaName: string | null;
    mlaParty: string | null;
    mlaContact: string | null;
    verificationStatus: string;
    isDemo: boolean;
  }>;
  departments: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    officialEmail: string | null;
    officialPhone: string | null;
    verificationStatus: string;
  }>;
  officers: Array<{
    id: string;
    designation: string;
    employeeCode: string | null;
    officialEmail: string | null;
    verificationStatus: string;
    user: { fullName: string; displayName: string };
    department: { name: string; code: string };
    ward: { name: string; wardNumber: number } | null;
  }>;
  contractors: Array<{
    id: string;
    companyName: string;
    registrationNo: string | null;
    contactPerson: string;
    officialEmail: string | null;
    verificationStatus: string;
  }>;
  projects: Array<{
    id: string;
    title: string;
    description: string | null;
    budgetLabel: string | null;
    status: string;
    verificationStatus: string;
    ward: { name: string; wardNumber: number } | null;
    department: { name: string };
    contractor: { companyName: string } | null;
  }>;
};

export default function DirectoryPage() {
  const [data, setData] = useState<DirectoryPayload | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    const load = async () => {
      const res = await fetch(`/api/v1/directory?q=${encodeURIComponent(q)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json.data);
      }
    };
    load();
  }, [q]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-civic-600 font-semibold">
            Public Governance Registry
          </span>
          <h1 className="font-display font-bold text-3xl text-slate-900 dark:text-white mt-1">
            Verified Responsibility Directory
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Wards, municipal departments, assigned officers, contractors, infrastructure projects, and elected representatives.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by ward or zone..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
          />
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <strong>Data Integrity & Non-Fabrication Notice:</strong> Civic Voice never invents real
          government personnel names or contact numbers. Entries labeled{" "}
          <span className="font-mono font-bold">DEMO_SAMPLE</span> or{" "}
          <span className="font-mono font-bold">UNVERIFIED</span> are illustrative placeholders
          until officially onboarded and verified by municipal administrators.
        </div>
      </div>

      {data && (
        <div className="space-y-10">
          {/* Wards & Elected Representatives */}
          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl flex items-center gap-2">
              <Users className="w-5 h-5 text-civic-500" /> Bengaluru Wards & Representatives ({data.wards.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {data.wards.map((w) => (
                <div key={w.id} className="glass-panel rounded-2xl p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-civic-600">
                      Ward {w.wardNumber} • {w.zone} Zone
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {w.verificationStatus}
                    </span>
                  </div>
                  <div className="font-display font-bold text-lg">{w.name}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    <strong>MLA / Representative:</strong> {w.mlaName ?? "Unverified"}
                  </div>
                  <div className="text-xs text-slate-500">
                    <strong>Contact:</strong> {w.mlaContact ?? "Not available"}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Departments */}
          <section className="space-y-4">
            <h2 className="font-display font-bold text-xl flex items-center gap-2">
              <Building2 className="w-5 h-5 text-civic-500" /> Municipal Departments ({data.departments.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.departments.map((d) => (
                <div key={d.id} className="glass-panel rounded-2xl p-5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-civic-600">{d.code}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {d.verificationStatus}
                    </span>
                  </div>
                  <div className="font-display font-bold text-base">{d.name}</div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">{d.description}</p>
                  <div className="text-xs text-slate-500 pt-1">
                    {d.officialEmail ?? "Email unverified"} • {d.officialPhone ?? "Phone unverified"}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Officers & Contractors */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="space-y-3">
              <h2 className="font-display font-bold text-xl">Officers ({data.officers.length})</h2>
              {data.officers.map((o) => (
                <div key={o.id} className="glass-panel rounded-2xl p-4 space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm">{o.user.fullName}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {o.verificationStatus}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    {o.designation} • {o.department.name}
                    {o.ward ? ` • ${o.ward.name}` : ""}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono">
                    {o.employeeCode} • {o.officialEmail}
                  </div>
                </div>
              ))}
            </section>

            <section className="space-y-3">
              <h2 className="font-display font-bold text-xl flex items-center gap-2">
                <Wrench className="w-5 h-5 text-civic-500" /> Contractors & Projects
              </h2>
              {data.contractors.map((c) => (
                <div key={c.id} className="glass-panel rounded-2xl p-4 space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm">{c.companyName}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      {c.verificationStatus}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Contact: {c.contactPerson} • Reg: {c.registrationNo ?? "Unverified"}
                  </div>
                </div>
              ))}
              {data.projects.map((p) => (
                <div key={p.id} className="glass-panel rounded-2xl p-4 space-y-1 border-civic-500/20">
                  <div className="text-xs font-mono text-civic-600 font-bold">
                    PROJECT • {p.department.name}
                  </div>
                  <div className="font-semibold text-sm">{p.title}</div>
                  <div className="text-xs text-slate-500">{p.description}</div>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
