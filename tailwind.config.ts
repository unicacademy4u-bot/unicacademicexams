import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        brand: { 50: "#eef2ff", 100: "#e0e7ff", 500: "#4f46e5", 600: "#4338ca", 700: "#3730a3", 900: "#1e1b4b" },
        navy: { 700: "#1a2f6e", 800: "#0f1f5c", 900: "#091545" },
        gold: { 400: "#fbbf24", 500: "#f59e0b" },
      },
      fontFamily: { sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Noto Sans Tamil", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(15,23,42,.06), 0 8px 24px -8px rgba(15,23,42,.12)" },
    },
  },
  plugins: [],
};
export default config;
