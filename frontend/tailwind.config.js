/** @type {import('tailwindcss').Config} */
// Light pastel theme from the FactLens redesign (Manrope + IBM Plex Mono).
// The original dark scale names are kept and remapped so existing components inherit the new look:
//   ink-*  → light surfaces and borders, slate-* → dark text tones, "white" → primary ink text.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: { sans: ["Manrope", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "ui-monospace", "monospace"] },
      colors: {
        white: "#1e293b",
        paper: "#ffffff",
        canvas: "#f7f9fc",
        ink: { 950: "#e5ecf5", 900: "#f7f9fc", 850: "#ffffff", 800: "#f1f5fa", 700: "#e3e9f1", 600: "#d3dce8", 500: "#b5c2d3" },
        slate: { 50: "#1e293b", 100: "#1e293b", 200: "#273449", 300: "#3e4d64", 400: "#5c6c83", 500: "#6b7a90", 600: "#8592a6", 700: "#c3ccd9" },
        accent: { DEFAULT: "#8fa8d8", soft: "#5d749e", dim: "#dbe5f2", strong: "#667fae" },
        brand: { DEFAULT: "#8fa8d8", mint: "#aeebce", lilac: "#d9c3f0", amber: "#fdba74", coral: "#fca5a5", context: "#e8dcc4", surface: "#dde6f2" },
        amber: { 100: "#6f5432", 200: "#7a5b34", 300: "#886943", 400: "#d59750" },
        red: { 100: "#8a3434", 200: "#953b3b", 300: "#a84444", 400: "#c25555" },
        emerald: { 100: "#2f5d43", 200: "#355f47", 300: "#3f7a58", 400: "#5d8d72" },
        blue: { 100: "#33496f", 200: "#3f5a8a", 300: "#4a6698", 400: "#637ba7" },
      },
      boxShadow: { card: "0 5px 18px rgba(44,61,88,.035)", lift: "0 12px 30px rgba(50,68,98,.06)" },
      borderRadius: { xl: "16px", "2xl": "20px" },
    },
  },
  plugins: [],
};
