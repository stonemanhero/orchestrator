import type { ThemeColors } from "../types";

export const DEFAULT_THEME: ThemeColors = {
  bgApp: "#0d1117",
  bgPanel: "#161b22",
  bgCard: "#21262d",
  bgInput: "#090d11",
  border: "#30363d",
  textMain: "#c9d1d9",
  textMuted: "#8b949e",
  accent: "#238636",
  highlight: "#3fb950",
  danger: "#f85149",
  dangerBorder: "#da3633",
};

export const BUILTIN_FULL_THEMES: { name: string; colors: ThemeColors }[] = [
  {
    name: "GitHub Dark (Default)",
    colors: DEFAULT_THEME,
  },
  {
    name: "Midnight Ocean",
    colors: {
      bgApp: "#0b1120",
      bgPanel: "#111827",
      bgCard: "#1e293b",
      bgInput: "#070b14",
      border: "#334155",
      textMain: "#e2e8f0",
      textMuted: "#94a3b8",
      accent: "#0284c7",
      highlight: "#38bdf8",
      danger: "#f87171",
      dangerBorder: "#dc2626",
    },
  },
  {
    name: "Catppuccin Mocha",
    colors: {
      bgApp: "#1e1e2e",
      bgPanel: "#181825",
      bgCard: "#313244",
      bgInput: "#11111b",
      border: "#45475a",
      textMain: "#cdd6f4",
      textMuted: "#a6adc8",
      accent: "#7c3aed",
      highlight: "#cba6f7",
      danger: "#f38ba8",
      dangerBorder: "#e64553",
    },
  },
  {
    name: "Cyberpunk Ember",
    colors: {
      bgApp: "#120d10",
      bgPanel: "#1c1317",
      bgCard: "#2a1c22",
      bgInput: "#0c080a",
      border: "#3f2a33",
      textMain: "#f5e6eb",
      textMuted: "#b3929d",
      accent: "#d97706",
      highlight: "#fbbf24",
      danger: "#fb7185",
      dangerBorder: "#e11d48",
    },
  },
  {
    name: "Nordic Frost",
    colors: {
      bgApp: "#242933",
      bgPanel: "#2e3440",
      bgCard: "#3b4252",
      bgInput: "#1d212a",
      border: "#4c566a",
      textMain: "#eceff4",
      textMuted: "#d8dee9",
      accent: "#5e81ac",
      highlight: "#88c0d0",
      danger: "#bf616a",
      dangerBorder: "#a5424b",
    },
  },
];

export const HIGHLIGHT_PRESETS: { name: string; highlight: string; accent: string }[] = [
  { name: "GitHub Green", highlight: "#3fb950", accent: "#238636" },
  { name: "Cyan Blue", highlight: "#58a6ff", accent: "#1f6feb" },
  { name: "Violet", highlight: "#a371f7", accent: "#8957e5" },
  { name: "Amber Gold", highlight: "#e3b341", accent: "#9e6a03" },
  { name: "Teal", highlight: "#2dd4bf", accent: "#0d9488" },
  { name: "Rose Pink", highlight: "#f472b6", accent: "#db2777" },
  { name: "Orange", highlight: "#fb923c", accent: "#ea580c" },
];

export const THEME_COLOR_FIELDS: {
  key: keyof ThemeColors;
  label: string;
  desc: string;
}[] = [
  { key: "highlight", label: "Highlight / Active Color", desc: "URLs, active badges, icons & primary button text" },
  { key: "accent", label: "Accent Border & Fill", desc: "Primary button borders & active glows" },
  { key: "bgApp", label: "App Background", desc: "Main window canvas background" },
  { key: "bgPanel", label: "Panel & Header Surface", desc: "Top header, cards & modals" },
  { key: "bgCard", label: "Button & Pill Surface", desc: "Secondary buttons & badges" },
  { key: "bgInput", label: "Input & Titlebar Surface", desc: "Text fields, titlebar & log drawer" },
  { key: "border", label: "Border Color", desc: "Card, button & input borders" },
  { key: "textMain", label: "Primary Text", desc: "Main headings & labels" },
  { key: "textMuted", label: "Muted Text", desc: "Secondary descriptions & hints" },
  { key: "danger", label: "Danger / Stop Text", desc: "Stop buttons & error messages" },
  { key: "dangerBorder", label: "Danger Border", desc: "Stop button borders & alerts" },
];

export function applyThemeToDocument(theme: ThemeColors) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--th-bg-app", theme.bgApp);
  root.style.setProperty("--th-bg-panel", theme.bgPanel);
  root.style.setProperty("--th-bg-card", theme.bgCard);
  root.style.setProperty("--th-bg-input", theme.bgInput);
  root.style.setProperty("--th-border", theme.border);
  root.style.setProperty("--th-text-main", theme.textMain);
  root.style.setProperty("--th-text-muted", theme.textMuted);
  root.style.setProperty("--th-accent", theme.accent);
  root.style.setProperty("--th-highlight", theme.highlight);
  root.style.setProperty("--th-danger", theme.danger);
  root.style.setProperty("--th-danger-border", theme.dangerBorder);
}
