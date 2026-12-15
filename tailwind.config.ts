import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-jakarta)", "var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      colors: {
        civic: {
          50: "#EEF4FF",
          100: "#DCE8FF",
          200: "#BFD4FF",
          300: "#93B7FF",
          400: "#6090FF",
          500: "#3B6BF6",
          600: "#254EEB",
          700: "#1D3DD8",
          800: "#1E34AF",
          900: "#1E2F8A",
          950: "#0F172A",
        },
        obsidian: {
          950: "#050811",
          900: "#0A0F1E",
          800: "#111827",
          700: "#1E293B",
        },
      },
      boxShadow: {
        glass: "0 8px 32px -8px rgba(15, 23, 42, 0.14), inset 0 1px 0 0 rgba(255, 255, 255, 0.25)",
        "glass-dark": "0 16px 40px -12px rgba(0, 0, 0, 0.55), inset 0 1px 0 0 rgba(255, 255, 255, 0.08)",
        glow: "0 0 36px -6px rgba(59, 107, 246, 0.45)",
      },
      backgroundImage: {
        "civic-mesh":
          "radial-gradient(at 15% 15%, rgba(59, 107, 246, 0.16) 0px, transparent 50%), radial-gradient(at 85% 20%, rgba(16, 185, 129, 0.12) 0px, transparent 45%), radial-gradient(at 50% 90%, rgba(99, 102, 241, 0.14) 0px, transparent 50%)",
      },
    },
  },
  plugins: [],
};

export default config;
