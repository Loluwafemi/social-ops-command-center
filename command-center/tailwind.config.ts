import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: "#09090B",
        tactical: "#121215",
        elevated: "#1C1C21",
        grid: "#27272A",
        wine: {
          DEFAULT: "#7F1D1D",
          hover: "#991B1B",
        },
        primary: "#F4F4F5",
        muted: "#A1A1AA",
        nominal: "#10B981",
        warning: "#F59E0B",
      },
      fontFamily: {
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "JetBrains Mono", "monospace"],
      },
      boxShadow: {
        wine: "0 0 15px rgba(127,29,29,0.35)",
        nominal: "0 0 12px rgba(16,185,129,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
