import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="glass-panel rounded-3xl p-6 sm:p-10 space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-civic-600 text-white flex items-center justify-center shadow-glow">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl">
              Privacy Policy & Citizen Data Protection
            </h1>
            <p className="text-xs text-slate-500">
              Policy Version: 2026-12-v1 • Civic Voice Bengaluru Grievance Platform
            </p>
          </div>
        </div>

        <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            1. What Data We Collect & Why
          </h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Account & Verification Data:</strong> Your name, public display name, and
              verified email address or mobile number (used strictly for OTP authentication,
              complaint status alerts, and preventing duplicate/spam abuse).
            </li>
            <li>
              <strong>Civic Grievance Data:</strong> Issue title, description, category, Bengaluru
              ward/neighborhood, GPS coordinates, and uploaded photo/video evidence needed to route
              and verify infrastructure fixes.
            </li>
            <li>
              <strong>Security Logs:</strong> Hashed IP addresses, session tokens (stored as
              one-way HMAC-SHA256 hashes), and audit logs to protect against unauthorized access.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            2. Public vs. Private Information
          </h2>
          <p>
            Public grievance pages and analytics show only the civic issue location, status
            history, department routing, and your chosen <strong>public display name</strong>.
            Your <strong>email address, mobile phone number, and password hash</strong> are never
            exposed on public feeds, maps, or analytics endpoints.
          </p>
          <p>
            Evidence files marked <strong>Private Personal Evidence</strong> are restricted to you
            and authorized department/platform officials handling your grievance.
          </p>
        </section>

        <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            3. Government Forwarding & Transparency
          </h2>
          <p>
            When Civic Voice forwards a grievance to an authorized Bengaluru/Karnataka agency
            (such as BBMP, BWSSB, BESCOM, or Karnataka Janaspandana/iPGRS), only the details
            required to resolve the civic issue are shared, and every external dispatch and
            acknowledgement is logged transparently on the complaint timeline.
          </p>
        </section>

        <section className="space-y-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            4. Data Retention & Account Deletion Rights
          </h2>
          <p>
            Expired OTP codes are automatically purged within 24 hours and expired sessions within 7
            days. You can permanently anonymize your personal account at any time from your{" "}
            <Link href="/dashboard" className="text-civic-600 font-semibold hover:underline">
              Citizen Dashboard
            </Link>{" "}
            (removing your email, phone number, password, and personal name while keeping public
            civic issue audit trails anonymized).
          </p>
        </section>
      </div>
    </div>
  );
}
