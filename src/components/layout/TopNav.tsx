"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Compass,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Users,
  BarChart3,
  Wrench,
  Briefcase,
  X,
  CheckCheck,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  complaintId: string | null;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
};

export function TopNav() {
  const pathname = usePathname();
  const { user, logout, theme, toggleTheme } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/v1/notifications", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setNotifications(json.data?.notifications ?? []);
        setUnreadCount(json.data?.unreadCount ?? 0);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) {
      loadNotifications();
    } else {
      setNotifications([]);
      setUnreadCount(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const markAllRead = async () => {
    await fetch("/api/v1/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const navItems = [
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/map", label: "Bengaluru Map", icon: MapPin },
    { href: "/analytics", label: "Accountability", icon: BarChart3 },
    { href: "/directory", label: "Directory", icon: Users },
  ];

  const portalHref =
    user?.role === "PLATFORM_ADMIN"
      ? "/admin"
      : user?.role === "OFFICER" || user?.role === "DEPARTMENT_ADMIN"
      ? "/officer"
      : user?.role === "CONTRACTOR"
      ? "/contractor"
      : "/dashboard";

  const PortalIcon =
    user?.role === "PLATFORM_ADMIN"
      ? ShieldCheck
      : user?.role === "OFFICER" || user?.role === "DEPARTMENT_ADMIN"
      ? Briefcase
      : user?.role === "CONTRACTOR"
      ? Wrench
      : LayoutDashboard;

  return (
    <header className="sticky top-0 z-50 glass-panel border-b border-slate-200/70 dark:border-slate-800/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-civic-500 to-indigo-600 flex items-center justify-center text-white shadow-glow transition-transform group-hover:scale-105">
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-none stroke-current stroke-2">
              <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
              <circle cx="12" cy="11" r="2.2" className="fill-current" />
            </svg>
          </div>
          <div className="leading-tight">
            <span className="font-display font-bold text-base tracking-tight text-slate-900 dark:text-white block">
              CIVIC VOICE
            </span>
            <span className="text-[10px] font-medium tracking-wider uppercase text-civic-600 dark:text-civic-400 block">
              Bengaluru Civic Grid
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1">
          {navItems.map((item) => {
            const active = pathname?.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative px-3.5 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-1.5",
                  active
                    ? "text-civic-600 dark:text-civic-400"
                    : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                )}
              >
                <Icon className="w-4 h-4" />
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-pill"
                    className="absolute inset-0 rounded-xl bg-civic-500/10 border border-civic-500/20 -z-10"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/submit"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-civic-600 to-indigo-600 text-white shadow-sm hover:shadow-glow transition-all active:scale-[0.98]"
          >
            <FilePlus2 className="w-4 h-4" />
            Report Issue
          </Link>

          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
            aria-label="Toggle color theme"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <>
              <div className="relative">
                <button
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    if (!notifOpen) loadNotifications();
                  }}
                  className="relative p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.97 }}
                      className="absolute right-0 mt-2 w-80 sm:w-96 glass-panel rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden z-50"
                    >
                      <div className="px-4 py-3 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                        <span className="font-display font-semibold text-sm">
                          Notification Centre
                        </span>
                        {unreadCount > 0 && (
                          <button
                            onClick={markAllRead}
                            className="text-xs text-civic-600 dark:text-civic-400 hover:underline flex items-center gap-1"
                          >
                            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                          </button>
                        )}
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/60">
                        {notifications.length === 0 ? (
                          <p className="p-6 text-center text-xs text-slate-500">
                            No notifications yet.
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <Link
                              key={n.id}
                              href={n.complaintId ? `/complaints/${n.complaintId}` : "/dashboard"}
                              onClick={() => setNotifOpen(false)}
                              className={cn(
                                "block px-4 py-3 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors",
                                !n.isRead && "bg-civic-500/5"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {n.title}
                                </span>
                                {!n.isRead && (
                                  <span className="w-2 h-2 rounded-full bg-civic-500 shrink-0" />
                                )}
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                                {n.body}
                              </p>
                            </Link>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <Link
                href={portalHref}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-200/70 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-300/70 dark:hover:bg-slate-700 transition-colors"
              >
                <PortalIcon className="w-3.5 h-3.5 text-civic-500" />
                {user.displayName}
              </Link>

              <button
                onClick={logout}
                className="hidden md:inline-flex p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                href="/login"
                className="px-3.5 py-2 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="px-3.5 py-2 rounded-xl text-sm font-semibold border border-slate-300 dark:border-slate-700 hover:border-civic-500 transition-colors"
              >
                Join
              </Link>
            </div>
          )}

          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60"
            aria-label="Toggle mobile menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="lg:hidden overflow-hidden border-t border-slate-200/70 dark:border-slate-800"
          >
            <div className="px-4 py-4 space-y-2">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/submit"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold bg-civic-600 text-white text-center"
              >
                Report Civic Issue
              </Link>
              {user ? (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <Link
                    href={portalHref}
                    onClick={() => setMobileOpen(false)}
                    className="text-sm font-semibold text-civic-600 dark:text-civic-400"
                  >
                    Open {user.role.replaceAll("_", " ")} Portal
                  </Link>
                  <button
                    onClick={() => {
                      logout();
                      setMobileOpen(false);
                    }}
                    className="text-sm text-rose-500 font-medium"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="pt-2 flex gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 py-2 text-center rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium"
                  >
                    Sign In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 py-2 text-center rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
