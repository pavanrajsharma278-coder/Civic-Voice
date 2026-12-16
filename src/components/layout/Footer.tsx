import Link from "next/link";

export function Footer() {
  return (
    <footer className="border-t border-slate-200/80 dark:border-slate-800/80 bg-white/60 dark:bg-obsidian-900/60 backdrop-blur-md mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div className="md:col-span-2 space-y-2.5">
          <div className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white">
            CIVIC VOICE — YOUR CITY. YOUR VOICE. YOUR FUTURE.
          </div>
          <p className="text-slate-600 dark:text-slate-400 max-w-md text-xs leading-relaxed">
            A public civic grievance intelligence, GIS visualization, and municipal
            accountability platform engineered for Bengaluru and extensible to cities across India.
          </p>
          <p className="text-[11px] text-amber-700 dark:text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2 inline-block">
            Transparency Notice: Records tagged <strong>Demo Record</strong> or{" "}
            <strong>Unverified</strong> are illustrative demonstration data and do not
            represent live official government personnel or statutory Sakala deadlines.
          </p>
        </div>

        <div className="space-y-2">
          <div className="font-semibold text-slate-900 dark:text-white">Citizen Platform</div>
          <ul className="space-y-1.5 text-slate-600 dark:text-slate-400 text-xs">
            <li><Link href="/explore" className="hover:text-civic-600">Explore Issues</Link></li>
            <li><Link href="/map" className="hover:text-civic-600">Bengaluru GIS Map</Link></li>
            <li><Link href="/submit" className="hover:text-civic-600">Submit Grievance</Link></li>
            <li><Link href="/analytics" className="hover:text-civic-600">Accountability Analytics</Link></li>
            <li><Link href="/privacy" className="hover:text-civic-600">Privacy Policy &amp; Consent</Link></li>
          </ul>
        </div>

        <div className="space-y-2">
          <div className="font-semibold text-slate-900 dark:text-white">Governance Portals</div>
          <ul className="space-y-1.5 text-slate-600 dark:text-slate-400 text-xs">
            <li><Link href="/directory" className="hover:text-civic-600">Responsibility Directory</Link></li>
            <li><Link href="/officer" className="hover:text-civic-600">Officer Command Portal</Link></li>
            <li><Link href="/contractor" className="hover:text-civic-600">Contractor Work Portal</Link></li>
            <li><Link href="/admin" className="hover:text-civic-600">Master Admin Console</Link></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
