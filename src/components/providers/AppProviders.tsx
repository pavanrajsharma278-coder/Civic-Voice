"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X } from "lucide-react";

export type SessionUser = {
  id: string;
  fullName: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  role: "CITIZEN" | "OFFICER" | "DEPARTMENT_ADMIN" | "CONTRACTOR" | "PLATFORM_ADMIN";
  isDemo?: boolean;
  officerProfile?: {
    id: string;
    departmentId: string;
    wardId: string | null;
    designation: string;
  } | null;
  contractorProfile?: {
    id: string;
    companyName: string;
  } | null;
};

type ToastItem = {
  id: string;
  type: "success" | "error" | "info";
  message: string;
};

type AppContextValue = {
  user: SessionUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  theme: "light" | "dark";
  toggleTheme: () => void;
  pushToast: (message: string, type?: "success" | "error" | "info") => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/auth/me", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setUser(json.data?.user ?? null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    pushToast("Signed out securely.", "info");
  }, [pushToast]);

  useEffect(() => {
    refreshUser();
    const savedTheme = localStorage.getItem("cv-theme") as "light" | "dark" | null;
    if (savedTheme === "dark" || savedTheme === "light") {
      setTheme(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    }
  }, [refreshUser]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "light" ? "dark" : "light";
      localStorage.setItem("cv-theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <AppContext.Provider
        value={{
          user,
          authLoading,
          refreshUser,
          logout,
          theme,
          toggleTheme,
          pushToast,
        }}
      >
        {children}

        <div className="fixed bottom-5 right-5 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 18, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.95 }}
                transition={{ duration: 0.22 }}
                className="pointer-events-auto glass-panel rounded-2xl px-4 py-3 shadow-glass dark:shadow-glass-dark flex items-start gap-3"
              >
                {t.type === "success" && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                )}
                {t.type === "error" && (
                  <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                )}
                {t.type === "info" && (
                  <Info className="w-5 h-5 text-civic-500 shrink-0 mt-0.5" />
                )}
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100 flex-1">
                  {t.message}
                </p>
                <button
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Close notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </AppContext.Provider>
    </MotionConfig>
  );
}
