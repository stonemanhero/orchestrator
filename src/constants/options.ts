import type { BrowserOptionInfo, IdeOptionInfo, TerminalChoice } from "../types";

export const IDE_OPTIONS: IdeOptionInfo[] = [
  { value: "phpstorm", label: "JetBrains PhpStorm", shortLabel: "PhpStorm", cmdHint: "/snap/bin/phpstorm" },
  { value: "webstorm", label: "JetBrains WebStorm", shortLabel: "WebStorm", cmdHint: "webstorm" },
  { value: "idea", label: "JetBrains IntelliJ IDEA", shortLabel: "IDEA", cmdHint: "idea" },
  { value: "pycharm", label: "JetBrains PyCharm", shortLabel: "PyCharm", cmdHint: "pycharm" },
  { value: "goland", label: "JetBrains GoLand", shortLabel: "GoLand", cmdHint: "goland" },
  { value: "clion", label: "JetBrains CLion", shortLabel: "CLion", cmdHint: "clion" },
  { value: "rubymine", label: "JetBrains RubyMine", shortLabel: "RubyMine", cmdHint: "rubymine" },
  { value: "rider", label: "JetBrains Rider", shortLabel: "Rider", cmdHint: "rider" },
  { value: "rustrover", label: "JetBrains RustRover", shortLabel: "RustRover", cmdHint: "rustrover" },
  { value: "vscode", label: "Visual Studio Code", shortLabel: "VS Code", cmdHint: "code" },
  { value: "cursor", label: "Cursor AI Editor", shortLabel: "Cursor", cmdHint: "cursor" },
  { value: "windsurf", label: "Windsurf Editor", shortLabel: "Windsurf", cmdHint: "windsurf" },
  { value: "zed", label: "Zed Editor", shortLabel: "Zed", cmdHint: "zed" },
  { value: "sublime", label: "Sublime Text", shortLabel: "Sublime", cmdHint: "subl" },
  { value: "antigravity", label: "Antigravity IDE", shortLabel: "Antigravity", cmdHint: "antigravity" },
  { value: "custom", label: "Custom IDE Command...", shortLabel: "Custom IDE", cmdHint: "custom" },
];

export const BROWSER_OPTIONS: BrowserOptionInfo[] = [
  { value: "chrome", label: "Google Chrome", shortLabel: "Chrome", supportsProfiles: true },
  { value: "brave", label: "Brave Browser", shortLabel: "Brave", supportsProfiles: true },
  { value: "chromium", label: "Chromium", shortLabel: "Chromium", supportsProfiles: true },
  { value: "edge", label: "Microsoft Edge", shortLabel: "Edge", supportsProfiles: true },
  { value: "vivaldi", label: "Vivaldi", shortLabel: "Vivaldi", supportsProfiles: true },
  { value: "firefox", label: "Mozilla Firefox", shortLabel: "Firefox", supportsProfiles: false },
  { value: "zen", label: "Zen Browser", shortLabel: "Zen", supportsProfiles: false },
  { value: "opera", label: "Opera", shortLabel: "Opera", supportsProfiles: false },
  { value: "default", label: "System Default (xdg-open)", shortLabel: "Browser", supportsProfiles: false },
  { value: "custom", label: "Custom Browser Command...", shortLabel: "Browser", supportsProfiles: false },
];

export const TERMINAL_OPTIONS: {
  value: TerminalChoice;
  label: string;
}[] = [
  { value: "auto", label: "Auto-Detect Installed Terminal (Recommended)" },
  { value: "ptyxis", label: "Ptyxis (Ubuntu 24.10+ Default)" },
  { value: "gnome-terminal", label: "GNOME Terminal" },
  { value: "konsole", label: "KDE Konsole" },
  { value: "kitty", label: "Kitty" },
  { value: "alacritty", label: "Alacritty" },
  { value: "wezterm", label: "WezTerm" },
  { value: "tilix", label: "Tilix" },
  { value: "xfce4-terminal", label: "XFCE4 Terminal" },
  { value: "xterm", label: "XTerm" },
  { value: "custom", label: "Custom Terminal Command..." },
];

export const GEMINI_MODEL_OPTIONS: { value: string; label: string }[] = [
  { value: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Recommended — Fast & Smart)" },
  { value: "gemini-2.5-pro", label: "Gemini 2.5 Pro (Deepest Analysis)" },
  { value: "gemini-2.5-flash-lite", label: "Gemini 2.5 Flash-Lite (Ultra Fast)" },
  { value: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
];

export const API_BASE =
  typeof window !== "undefined" && window.location.port !== "1420"
    ? "http://127.0.0.1:1420"
    : "";

export const BTN_GREEN =
  "bg-th-accent/20 hover:bg-th-accent/35 text-th-highlight border border-th-accent";
export const BTN_RED =
  "bg-th-danger-border/20 hover:bg-th-danger-border/35 text-th-danger border border-th-danger-border";
export const INPUT_BASE =
  "h-8 bg-th-bg-input text-th-text-main border border-th-border rounded-md px-2.5 text-xs focus:outline-none focus:border-th-accent";

