import type { ThemeColors } from "../types";

export const DEFAULT_THEME: ThemeColors = {
  highlight: "#3fb950",
  accent: "#238636",
  bgApp: "#0d1117",
  bgPanel: "#161b22",
  bgCard: "#21262d",
  bgInput: "#090d11",
  border: "#30363d",
  textMain: "#e6edf3",
  textMuted: "#8b949e",
  danger: "#f85149",
  dangerBorder: "#da3633",
};

export const BUILTIN_FULL_THEMES: { id: string; name: string; colors: ThemeColors }[] = [
  {
    id: "github-dark",
    name: "GitHub Dark (Default)",
    colors: DEFAULT_THEME,
  },
  {
    id: "ubuntu-yaru",
    name: "Ubuntu Yaru Dark",
    colors: {
      highlight: "#e95420",
      accent: "#c74112",
      bgApp: "#1d1d1d",
      bgPanel: "#262626",
      bgCard: "#303030",
      bgInput: "#161616",
      border: "#3d3d3d",
      textMain: "#f5f5f5",
      textMuted: "#a3a3a3",
      danger: "#ff6b6b",
      dangerBorder: "#e03131",
    },
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    colors: {
      highlight: "#a6e3a1",
      accent: "#40a02b",
      bgApp: "#1e1e2e",
      bgPanel: "#181825",
      bgCard: "#313244",
      bgInput: "#11111b",
      border: "#45475a",
      textMain: "#cdd6f4",
      textMuted: "#a6adc8",
      danger: "#f38ba8",
      dangerBorder: "#d20f39",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    colors: {
      highlight: "#7aa2f7",
      accent: "#3d59a1",
      bgApp: "#1a1b26",
      bgPanel: "#16161e",
      bgCard: "#24283b",
      bgInput: "#101014",
      border: "#2f3549",
      textMain: "#c0caf5",
      textMuted: "#7982a9",
      danger: "#f7768e",
      dangerBorder: "#db4b4b",
    },
  },
  {
    id: "dracula",
    name: "Dracula",
    colors: {
      highlight: "#bd93f9",
      accent: "#6272a4",
      bgApp: "#282a36",
      bgPanel: "#21222c",
      bgCard: "#343746",
      bgInput: "#191a21",
      border: "#44475a",
      textMain: "#f8f8f2",
      textMuted: "#959dcb",
      danger: "#ff5555",
      dangerBorder: "#cc3333",
    },
  },
];

export const HIGHLIGHT_PRESETS: { name: string; highlight: string; accent: string }[] = [
  { name: "GitHub Green (Default)", highlight: "#3fb950", accent: "#238636" },
  { name: "Ubuntu Orange", highlight: "#e95420", accent: "#c74112" },
  { name: "Ocean Blue", highlight: "#58a6ff", accent: "#1f6feb" },
  { name: "Cyan / Teal", highlight: "#2dd4bf", accent: "#0d9488" },
  { name: "Purple / Violet", highlight: "#a78bfa", accent: "#7c3aed" },
  { name: "Amber / Gold", highlight: "#f59e0b", accent: "#b45309" },
  { name: "Rose / Pink", highlight: "#f472b6", accent: "#db2777" },
];

export const THEME_COLOR_FIELDS: {
  key: keyof ThemeColors;
  label: string;
  desc: string;
}[] = [
  { key: "highlight", label: "Highlight / Active", desc: "URLs, active badges, icons & buttons" },
  { key: "accent", label: "Accent Border / Fill", desc: "Primary button borders & active tint" },
  { key: "bgApp", label: "App Background", desc: "Main window background" },
  { key: "bgPanel", label: "Header & Panels", desc: "Top bar, cards & modals" },
  { key: "bgCard", label: "Buttons & Rows", desc: "Secondary buttons & badges" },
  { key: "bgInput", label: "Inputs & Log Drawer", desc: "Text inputs, dropdowns & logs" },
  { key: "border", label: "Borders & Dividers", desc: "Card borders & row dividers" },
  { key: "textMain", label: "Primary Text", desc: "Headings, project names & buttons" },
  { key: "textMuted", label: "Muted Text", desc: "Paths, labels & secondary text" },
  { key: "danger", label: "Danger Text", desc: "Stop button text & error messages" },
  { key: "dangerBorder", label: "Danger Border / Fill", desc: "Stop button border & background tint" },
];

export function applyThemeToDocument(theme: ThemeColors) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.setProperty("--c-highlight", theme.highlight);
  root.style.setProperty("--c-accent", theme.accent);
  root.style.setProperty("--c-bg-app", theme.bgApp);
  root.style.setProperty("--c-bg-panel", theme.bgPanel);
  root.style.setProperty("--c-bg-card", theme.bgCard);
  root.style.setProperty("--c-bg-input", theme.bgInput);
  root.style.setProperty("--c-border", theme.border);
  root.style.setProperty("--c-text-main", theme.textMain);
  root.style.setProperty("--c-text-muted", theme.textMuted);
  root.style.setProperty("--c-danger", theme.danger);
  root.style.setProperty("--c-danger-border", theme.dangerBorder);
}
