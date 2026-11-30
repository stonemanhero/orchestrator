import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Search,
  Play,
  Square,
  Terminal,
  Globe,
  Code2,
  Star,
  Trash2,
  RefreshCw,
  ExternalLink,
  ArrowLeft,
  Settings2,
  FolderOpen,
  ChevronDown,
  Check,
  Edit3,
  GitBranch,
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Info,
  StickyNote,
  X,
  Palette,
  RotateCcw,
  Menu,
  Minus,
  Copy,
  LogOut,
  Settings,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";

export type IdeChoice =
  | "phpstorm"
  | "vscode"
  | "cursor"
  | "windsurf"
  | "zed"
  | "goland"
  | "clion"
  | "webstorm"
  | "intellij"
  | "pycharm"
  | "antigravity"
  | "subl"
  | "custom";

export type BrowserChoice =
  | "none"
  | "chrome"
  | "chromium"
  | "brave"
  | "firefox"
  | "vivaldi"
  | "edge"
  | "opera"
  | "default"
  | "custom";

export const IDE_OPTIONS: { value: IdeChoice; label: string; shortLabel: string; cmdHint: string }[] = [
  { value: "phpstorm", label: "JetBrains PhpStorm", shortLabel: "PhpStorm", cmdHint: "phpstorm" },
  { value: "vscode", label: "Visual Studio Code", shortLabel: "VS Code", cmdHint: "code" },
  { value: "cursor", label: "Cursor", shortLabel: "Cursor", cmdHint: "cursor" },
  { value: "windsurf", label: "Windsurf", shortLabel: "Windsurf", cmdHint: "windsurf" },
  { value: "zed", label: "Zed Editor", shortLabel: "Zed", cmdHint: "zed" },
  { value: "goland", label: "JetBrains GoLand", shortLabel: "GoLand", cmdHint: "goland" },
  { value: "clion", label: "JetBrains CLion", shortLabel: "CLion", cmdHint: "clion" },
  { value: "webstorm", label: "JetBrains WebStorm", shortLabel: "WebStorm", cmdHint: "webstorm" },
  { value: "intellij", label: "JetBrains IntelliJ IDEA", shortLabel: "IntelliJ", cmdHint: "idea" },
  { value: "pycharm", label: "JetBrains PyCharm", shortLabel: "PyCharm", cmdHint: "pycharm" },
  { value: "antigravity", label: "Google Antigravity", shortLabel: "Antigravity", cmdHint: "antigravity" },
  { value: "subl", label: "Sublime Text", shortLabel: "Sublime", cmdHint: "subl" },
  { value: "custom", label: "Custom IDE Command...", shortLabel: "IDE", cmdHint: "custom" },
];

export const BROWSER_OPTIONS: {
  value: BrowserChoice;
  label: string;
  shortLabel: string;
  supportsProfiles: boolean;
}[] = [
  { value: "chrome", label: "Google Chrome", shortLabel: "Chrome", supportsProfiles: true },
  { value: "chromium", label: "Chromium", shortLabel: "Chromium", supportsProfiles: true },
  { value: "brave", label: "Brave Browser", shortLabel: "Brave", supportsProfiles: true },
  { value: "firefox", label: "Mozilla Firefox", shortLabel: "Firefox", supportsProfiles: false },
  { value: "vivaldi", label: "Vivaldi", shortLabel: "Vivaldi", supportsProfiles: true },
  { value: "edge", label: "Microsoft Edge", shortLabel: "Edge", supportsProfiles: true },
  { value: "opera", label: "Opera", shortLabel: "Opera", supportsProfiles: false },
  { value: "default", label: "System Default (xdg-open)", shortLabel: "Browser", supportsProfiles: false },
  { value: "custom", label: "Custom Browser Command...", shortLabel: "Browser", supportsProfiles: false },
];

export type TerminalChoice =
  | "auto"
  | "gnome-terminal"
  | "ptyxis"
  | "konsole"
  | "xfce4-terminal"
  | "tilix"
  | "kitty"
  | "alacritty"
  | "custom";

export const TERMINAL_OPTIONS: { value: TerminalChoice; label: string }[] = [
  { value: "auto", label: "Auto-detect System Terminal (Default)" },
  { value: "gnome-terminal", label: "GNOME Terminal" },
  { value: "ptyxis", label: "Ptyxis (Ubuntu 24.10+)" },
  { value: "konsole", label: "KDE Konsole" },
  { value: "xfce4-terminal", label: "XFCE4 Terminal" },
  { value: "tilix", label: "Tilix" },
  { value: "kitty", label: "Kitty" },
  { value: "alacritty", label: "Alacritty" },
  { value: "custom", label: "Custom Terminal Command..." },
];

export interface ThemeColors {
  highlight: string;
  accent: string;
  bgApp: string;
  bgPanel: string;
  bgCard: string;
  bgInput: string;
  border: string;
  textMain: string;
  textMuted: string;
  danger: string;
  dangerBorder: string;
}

export interface SavedTheme {
  id: string;
  name: string;
  colors: ThemeColors;
}

export interface DefaultStartupSettings {
  stopOthersOnSwitch?: boolean;
  startDockerOnSwitch?: boolean;
  openIdeOnSwitch?: boolean;
  openBrowserOnSwitch?: boolean;
}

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

function applyThemeToDocument(theme: ThemeColors) {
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

export interface CustomCommand {
  id: string;
  label: string;
  target: "container" | "host";
  service?: string;
  workingDir?: string; // relative path from project root, e.g. "." or "wp-content/themes/certa"
  command: string;
  autoRunOnSwitch?: boolean;
}

export interface SshSessionConfig {
  id: string;
  label?: string;
  command: string;
  password?: string;
}

export interface ProjectConfig {
  favorite?: boolean;
  notes?: string;
  ide?: IdeChoice | "default";
  ideCustomCommand?: string;
  browser?: BrowserChoice | "default";
  browserCustomCommand?: string;
  stopOthersOnSwitch?: boolean;
  startDockerOnSwitch?: boolean;
  openPhpStormOnSwitch?: boolean;
  openChromeOnSwitch?: boolean;
  chromeProfile?: string;
  urls?: string[];
  commands?: CustomCommand[];
  sshSessions?: SshSessionConfig[];
  lastOpenedAt?: number;
}

export interface RunningContainer {
  id: string;
  name: string;
  image: string;
  status: string;
  ports: string;
  composeProject: string;
  composeService: string;
  workingDir: string;
}

export interface PackageJsonLocation {
  relDir: string;
  scripts: Record<string, string>;
}

export interface ProjectInfo {
  name: string;
  path: string;
  gitRemote: string | null;
  hasDockerCompose: boolean;
  composeFile: string | null;
  composeServices: string[];
  hasPhpStorm: boolean;
  isPhpStormOpen: boolean;
  hasPackageJson: boolean;
  npmScripts: Record<string, string>;
  packageJsonLocations: PackageJsonLocation[];
  detectedUrls: string[];
  detectedEnvProjectName: string | null;
  runningContainers: RunningContainer[];
  isRunning: boolean;
  config: ProjectConfig;
}

export interface ChromeProfile {
  directory: string;
  name: string;
  userName: string;
}

export interface LogEntry {
  id: string;
  timestamp: string;
  project: string;
  source: string;
  line: string;
  stream: "stdout" | "stderr" | "system";
}

export interface ActiveProcessInfo {
  id: string;
  project: string;
  label: string;
  command: string;
  workingDir?: string;
  startedAt: string;
  running: boolean;
  exitCode: number | null;
}

const API_BASE =
  typeof window !== "undefined" && window.location.port !== "1420"
    ? "http://127.0.0.1:1420"
    : "";

// Reusable soft-accent and soft-danger button classes
const BTN_GREEN =
  "bg-th-accent/20 hover:bg-th-accent/35 text-th-highlight border border-th-accent";
const BTN_RED =
  "bg-th-danger-border/20 hover:bg-th-danger-border/35 text-th-danger border border-th-danger-border";
const INPUT_BASE =
  "h-8 bg-th-bg-input text-th-text-main border border-th-border rounded-md px-2.5 text-xs focus:outline-none focus:border-th-accent";

/**
 * Custom dark-themed Dropdown Select that matches exact 32px (h-8) input height
 */
function CustomSelect({
  value,
  onChange,
  options,
  className = "",
}: {
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const selected = options.find((o) => o.value === value) || options[0];

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="h-8 w-full bg-th-bg-input hover:bg-th-bg-app text-th-text-main border border-th-border focus:border-th-accent rounded-md px-2.5 text-xs flex items-center justify-between gap-2 transition cursor-pointer"
      >
        <span className="truncate">{selected?.label || value}</span>
        <ChevronDown className="w-3.5 h-3.5 text-th-text-muted shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1 bg-th-bg-panel border border-th-border rounded-md shadow-xl z-50 max-h-56 overflow-y-auto py-1">
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  isSelected
                    ? "bg-th-accent/25 text-th-highlight font-medium"
                    : "text-th-text-main hover:bg-th-bg-card"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-th-highlight shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [projectsRoot, setProjectsRoot] = useState("~/Projects");
  const [editingRoot, setEditingRoot] = useState(false);
  const [rootInput, setRootInput] = useState("~/Projects");
  const [rootError, setRootError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [chromeProfiles, setChromeProfiles] = useState<ChromeProfile[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [processes, setProcesses] = useState<ActiveProcessInfo[]>([]);

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "running" | "docker" | "favorites">("all");
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const [busyProject, setBusyProject] = useState<string | null>(null);
  const [stoppingAll, setStoppingAll] = useState(false);

  // Confirmation modal state for "Stop" and "Stop All"
  const [confirmAction, setConfirmAction] = useState<
    | { type: "stop-one"; project: ProjectInfo }
    | { type: "stop-all"; projectNames: string[] }
    | null
  >(null);

  // Project Notes modal state
  const [notesModalProject, setNotesModalProject] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");

  // Settings & Appearance modal state
  const [themeColors, setThemeColors] = useState<ThemeColors>(DEFAULT_THEME);
  const [savedThemes, setSavedThemes] = useState<SavedTheme[]>([]);
  const [newThemeName, setNewThemeName] = useState("");
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"appearance" | "defaults" | "workspace">(
    "appearance"
  );
  const [ideChoice, setIdeChoice] = useState<IdeChoice>("phpstorm");
  const [ideCustomCommand, setIdeCustomCommand] = useState("");
  const [browserChoice, setBrowserChoice] = useState<BrowserChoice>("chrome");
  const [browserCustomCommand, setBrowserCustomCommand] = useState("");
  const [terminalChoice, setTerminalChoice] = useState<TerminalChoice>("auto");
  const [terminalCustomCommand, setTerminalCustomCommand] = useState("");
  const [defaultStartup, setDefaultStartup] = useState<DefaultStartupSettings>({
    stopOthersOnSwitch: true,
    startDockerOnSwitch: true,
    openIdeOnSwitch: true,
    openBrowserOnSwitch: true,
  });

  // Custom Titlebar Menu & About modal state
  const [menuOpen, setMenuOpen] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Inputs for adding URL or Command
  const [newUrlInput, setNewUrlInput] = useState("");
  const [newCmdLabel, setNewCmdLabel] = useState("");
  const [newCmdTarget, setNewCmdTarget] = useState<"container" | "host">("host");
  const [newCmdService, setNewCmdService] = useState("");
  const [newCmdWorkingDir, setNewCmdWorkingDir] = useState(".");
  const [newCmdCommand, setNewCmdCommand] = useState("npm run dev");
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);

  // Per-service one-off CLI command inputs (for wpcli or stopped/CLI containers)
  const [serviceCommands, setServiceCommands] = useState<Record<string, string>>({});

  // SSH session form inputs & password visibility toggles
  const [newSshLabel, setNewSshLabel] = useState("");
  const [newSshCommand, setNewSshCommand] = useState("");
  const [newSshPassword, setNewSshPassword] = useState("");
  const [showNewSshPass, setShowNewSshPass] = useState(false);
  const [visibleSshPasswords, setVisibleSshPasswords] = useState<Record<string, boolean>>({});
  const [sshTestStatus, setSshTestStatus] = useState<
    Record<string, { testing: boolean; ok?: boolean; message?: string }>
  >({});
  const [sshDropdownOpen, setSshDropdownOpen] = useState(false);
  const sshDropdownRef = useRef<HTMLDivElement>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    applyThemeToDocument(themeColors);
  }, [themeColors]);

  const saveThemeToServer = async (nextTheme: ThemeColors) => {
    try {
      await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme }),
      });
    } catch (e) {
      console.error("Failed to save theme:", e);
    }
  };

  const handleUpdateTheme = (patch: Partial<ThemeColors>) => {
    setThemeColors((prev) => {
      const next = { ...prev, ...patch };
      applyThemeToDocument(next);
      saveThemeToServer(next);
      return next;
    });
  };

  const handleApplyFullTheme = (colors: ThemeColors) => {
    setThemeColors(colors);
    applyThemeToDocument(colors);
    saveThemeToServer(colors);
  };

  const handleResetTheme = () => {
    setThemeColors(DEFAULT_THEME);
    applyThemeToDocument(DEFAULT_THEME);
    saveThemeToServer(DEFAULT_THEME);
  };

  const handleSaveNewCustomTheme = async () => {
    const trimmed = newThemeName.trim();
    if (!trimmed) return;
    const item: SavedTheme = {
      id: `theme-${Date.now()}`,
      name: trimmed,
      colors: { ...themeColors },
    };
    const nextList = [...savedThemes, item];
    setSavedThemes(nextList);
    setNewThemeName("");
    try {
      await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ savedThemes: nextList }),
      });
    } catch (e) {
      console.error("Failed to save custom theme:", e);
    }
  };

  const handleDeleteSavedTheme = async (id: string) => {
    const nextList = savedThemes.filter((t) => t.id !== id);
    setSavedThemes(nextList);
    try {
      await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ savedThemes: nextList }),
      });
    } catch (e) {
      console.error("Failed to delete custom theme:", e);
    }
  };

  const handleSaveGlobalSettings = async (patch: {
    ide?: IdeChoice;
    ideCustomCommand?: string;
    browser?: BrowserChoice;
    browserCustomCommand?: string;
    terminal?: TerminalChoice;
    terminalCustomCommand?: string;
    defaultStartup?: DefaultStartupSettings;
  }) => {
    if (patch.ide !== undefined) setIdeChoice(patch.ide);
    if (patch.ideCustomCommand !== undefined) setIdeCustomCommand(patch.ideCustomCommand);
    if (patch.browser !== undefined) setBrowserChoice(patch.browser);
    if (patch.browserCustomCommand !== undefined) {
      setBrowserCustomCommand(patch.browserCustomCommand);
    }
    if (patch.terminal !== undefined) setTerminalChoice(patch.terminal);
    if (patch.terminalCustomCommand !== undefined) {
      setTerminalCustomCommand(patch.terminalCustomCommand);
    }
    if (patch.defaultStartup !== undefined) {
      setDefaultStartup((prev) => ({ ...prev, ...patch.defaultStartup }));
    }
    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
      if (data.chromeProfiles) setChromeProfiles(data.chromeProfiles);
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
  };

  const currentIdeInfo = useMemo(
    () => IDE_OPTIONS.find((o) => o.value === ideChoice) || IDE_OPTIONS[0],
    [ideChoice]
  );

  const currentBrowserInfo = useMemo(
    () => BROWSER_OPTIONS.find((o) => o.value === browserChoice) || BROWSER_OPTIONS[0],
    [browserChoice]
  );

  const getProjectIdeInfo = (proj: ProjectInfo) => {
    const effective = proj.config.ide || ideChoice;
    return IDE_OPTIONS.find((o) => o.value === effective) || currentIdeInfo;
  };

  const getProjectBrowserInfo = (proj: ProjectInfo) => {
    if (proj.config.browser === "none") {
      return {
        value: "none" as BrowserChoice,
        label: "No Browser (Desktop / CLI Project)",
        shortLabel: "None",
        supportsProfiles: false,
      };
    }
    const effective =
      proj.config.browser && proj.config.browser !== "default"
        ? proj.config.browser
        : browserChoice;
    return BROWSER_OPTIONS.find((o) => o.value === effective) || currentBrowserInfo;
  };

  const projectHasWeb = (proj: ProjectInfo): boolean => {
    if (proj.config.browser === "none") return false;
    const urls =
      proj.config.urls && proj.config.urls.length > 0
        ? proj.config.urls
        : proj.detectedUrls || [];
    return urls.some((u) => Boolean(u && u.trim().length > 0));
  };

  const fetchBootstrap = async (force = false) => {
    try {
      const res = await fetch(`${API_BASE}/api/bootstrap${force ? "?force=1" : ""}`);
      const data = await res.json();
      if (data.settings?.projectsRoot) {
        setProjectsRoot(data.settings.projectsRoot);
        if (!editingRoot) setRootInput(data.settings.projectsRoot);
      }
      if (data.settings?.ide) {
        setIdeChoice(data.settings.ide);
      }
      if (data.settings?.ideCustomCommand !== undefined) {
        setIdeCustomCommand(data.settings.ideCustomCommand);
      }
      if (data.settings?.browser) {
        setBrowserChoice(data.settings.browser);
      }
      if (data.settings?.browserCustomCommand !== undefined) {
        setBrowserCustomCommand(data.settings.browserCustomCommand);
      }
      if (data.settings?.terminal) {
        setTerminalChoice(data.settings.terminal);
      }
      if (data.settings?.terminalCustomCommand !== undefined) {
        setTerminalCustomCommand(data.settings.terminalCustomCommand);
      }
      if (data.settings?.defaultStartup) {
        setDefaultStartup((prev) => ({ ...prev, ...data.settings.defaultStartup }));
      }
      if (Array.isArray(data.settings?.savedThemes)) {
        setSavedThemes(data.settings.savedThemes);
      }
      if (data.settings?.theme) {
        const mergedTheme: ThemeColors = { ...DEFAULT_THEME, ...data.settings.theme };
        setThemeColors(mergedTheme);
        applyThemeToDocument(mergedTheme);
      }
      setProjects(data.projects || []);
      setChromeProfiles(data.chromeProfiles || []);
      setLogs(data.logs || []);
      setProcesses(data.processes || []);
    } catch (e) {
      console.error("Bootstrap error:", e);
    }
  };

  const fetchLogsOnly = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/logs`);
      const data = await res.json();
      setLogs(data.logs || []);
      setProcesses(data.processes || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchBootstrap();
    searchInputRef.current?.focus();

    // Refresh immediately whenever the user switches back to the Orchestrator window
    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        fetchBootstrap(false);
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    // Lightweight background sync only while window is visible (15s instead of 4s)
    const projPoll = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchBootstrap(false);
      }
    }, 15000);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      clearInterval(projPoll);
    };
  }, []);

  const hasRunningProcesses = useMemo(
    () => processes.some((p) => p.running),
    [processes]
  );

  // Only poll /api/logs (every 1.5s) while a task/Docker command is actively running or the log drawer is open
  useEffect(() => {
    if (!showLogsDrawer && !hasRunningProcesses && !busyProject && !stoppingAll) {
      return;
    }
    fetchLogsOnly();
    const logPoll = setInterval(fetchLogsOnly, 1500);
    return () => clearInterval(logPoll);
  }, [showLogsDrawer, hasRunningProcesses, busyProject, stoppingAll]);

  useEffect(() => {
    setSshDropdownOpen(false);
  }, [selectedName]);

  useEffect(() => {
    if (!sshDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (sshDropdownRef.current && !sshDropdownRef.current.contains(e.target as Node)) {
        setSshDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [sshDropdownOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleWindowMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch {
      // ignore if running in browser
    }
  };

  const handleWindowToggleMaximize = async () => {
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      const max = await win.isMaximized();
      setIsMaximized(max);
    } catch {
      // ignore if running in browser
    }
  };

  const handleWindowClose = async () => {
    setMenuOpen(false);
    try {
      await getCurrentWindow().close();
    } catch {
      try {
        await fetch(`${API_BASE}/api/window/close`, { method: "POST" });
      } catch {
        // ignore
      }
      window.close();
    }
  };

  const handleTitlebarMouseDown = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, a, [data-no-drag]")) return;
    if (e.detail === 2) {
      await handleWindowToggleMaximize();
      return;
    }
    try {
      await getCurrentWindow().startDragging();
    } catch {
      // ignore if running in browser
    }
  };

  // Always auto-scroll task output log drawer to the latest line
  useEffect(() => {
    if (showLogsDrawer) {
      if (logsContainerRef.current) {
        logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
      }
      logsEndRef.current?.scrollIntoView({ block: "end" });
    }
  }, [logs, showLogsDrawer]);

  const handleSaveProjectsRoot = async () => {
    setRootError(null);
    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectsRoot: rootInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRootError(data.error || "Invalid folder path");
        return;
      }
      setProjectsRoot(data.settings.projectsRoot);
      setRootInput(data.settings.projectsRoot);
      setProjects(data.projects || []);
      setEditingRoot(false);
    } catch (e: any) {
      setRootError(e.message || "Failed to update folder");
    }
  };

  const runningProjects = useMemo(
    () => projects.filter((p) => p.isRunning),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filterMode === "docker" && !p.hasDockerCompose) return false;
      if (filterMode === "running" && !p.isRunning) return false;
      if (filterMode === "favorites" && !p.config.favorite) return false;

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.gitRemote && p.gitRemote.toLowerCase().includes(q)) ||
        p.detectedUrls.some((u) => u.toLowerCase().includes(q)) ||
        (p.config.urls || []).some((u) => u.toLowerCase().includes(q)) ||
        p.composeServices.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [projects, search, filterMode]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.name === selectedName) || null,
    [projects, selectedName]
  );

  useEffect(() => {
    if (!selectedProject) return;
    if (selectedProject.composeServices.length > 0) {
      const defaultSvc =
        selectedProject.composeServices.find((s) =>
          ["laravel.test", "app", "wordpress", "web", "node"].includes(s)
        ) || selectedProject.composeServices[0];
      setNewCmdService(defaultSvc);
    }
    if (
      selectedProject.packageJsonLocations &&
      selectedProject.packageJsonLocations.length > 0
    ) {
      setNewCmdWorkingDir(selectedProject.packageJsonLocations[0].relDir);
    } else {
      setNewCmdWorkingDir(".");
    }
    setNewCmdTarget("host");
  }, [selectedProject?.name]);

  // Escape key closes modal, folder editor, or returns to main project list
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmAction) {
          setConfirmAction(null);
        } else if (editingRoot) {
          setEditingRoot(false);
          setRootError(null);
        } else if (selectedName) {
          setSelectedName(null);
        } else if (search) {
          setSearch("");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedName, search, editingRoot, confirmAction]);

  const updateProjectConfig = async (projectName: string, patch: Partial<ProjectConfig>) => {
    const proj = projects.find((p) => p.name === projectName);
    if (!proj) return;
    const updatedConfig = { ...proj.config, ...patch };
    const res = await fetch(`${API_BASE}/api/project/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, config: updatedConfig }),
    });
    const data = await res.json();
    if (data.projects) setProjects(data.projects);
  };

  const handleSwitchProject = async (projectName: string) => {
    setBusyProject(projectName);
    try {
      const res = await fetch(`${API_BASE}/api/project/switch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName }),
      });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
    } finally {
      setBusyProject(null);
    }
  };

  const executeToggleDocker = async (proj: ProjectInfo) => {
    setBusyProject(proj.name);
    try {
      const endpoint = proj.isRunning
        ? `${API_BASE}/api/docker/stop`
        : `${API_BASE}/api/docker/start`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: proj.name,
          stopOthers: !proj.isRunning && proj.config.stopOthersOnSwitch,
        }),
      });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
    } finally {
      setBusyProject(null);
    }
  };

  const handleRequestStopDocker = (proj: ProjectInfo) => {
    if (proj.isRunning) {
      setConfirmAction({ type: "stop-one", project: proj });
    } else {
      executeToggleDocker(proj);
    }
  };

  const executeStopAllDocker = async () => {
    setStoppingAll(true);
    try {
      const res = await fetch(`${API_BASE}/api/docker/stop-all`, { method: "POST" });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
    } finally {
      setStoppingAll(false);
    }
  };

  const handleRequestStopAllDocker = () => {
    if (runningProjects.length === 0) return;
    setConfirmAction({
      type: "stop-all",
      projectNames: runningProjects.map((p) => p.name),
    });
  };

  const handleOpenPhpStorm = async (projectName: string) => {
    await fetch(`${API_BASE}/api/open/phpstorm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName }),
    });
    setTimeout(fetchBootstrap, 1500);
  };

  const handleOpenChrome = async (proj: ProjectInfo, specificUrl?: string) => {
    if (proj.config.browser === "none" && !specificUrl) return;
    const urls = (
      specificUrl
        ? [specificUrl]
        : proj.config.urls && proj.config.urls.length > 0
        ? proj.config.urls
        : proj.detectedUrls || []
    ).filter((u) => Boolean(u && u.trim().length > 0));
    if (urls.length === 0) return;

    await fetch(`${API_BASE}/api/open/chrome`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectName: proj.name,
        chromeProfile: proj.config.chromeProfile || "Default",
        urls,
      }),
    });
  };

  const handleOpenTerminal = async (
    projectName: string,
    service?: string,
    workingDir?: string
  ) => {
    await fetch(`${API_BASE}/api/open/terminal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, service, workingDir }),
    });
  };

  const handleOpenSsh = async (
    projectName: string,
    ssh: { command: string; password?: string; label?: string }
  ) => {
    if (!ssh.command || !ssh.command.trim()) return;
    await fetch(`${API_BASE}/api/open/ssh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, ssh }),
    });
  };

  const handleTestSsh = async (
    key: string,
    projectName: string,
    ssh: { command: string; password?: string; label?: string }
  ) => {
    if (!ssh.command || !ssh.command.trim()) {
      setSshTestStatus((prev) => ({
        ...prev,
        [key]: { testing: false, ok: false, message: "Please enter an SSH command first." },
      }));
      return;
    }
    setSshTestStatus((prev) => ({
      ...prev,
      [key]: { testing: true },
    }));
    try {
      const res = await fetch(`${API_BASE}/api/ssh/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, ssh }),
      });
      const data = await res.json();
      setSshTestStatus((prev) => ({
        ...prev,
        [key]: {
          testing: false,
          ok: Boolean(data.ok),
          message: data.message || (data.ok ? "SSH connection verified." : "SSH connection failed."),
        },
      }));
    } catch (e: any) {
      setSshTestStatus((prev) => ({
        ...prev,
        [key]: {
          testing: false,
          ok: false,
          message: e?.message || "Failed to test SSH connection.",
        },
      }));
    }
  };

  const handleRunCommand = async (projectName: string, command: CustomCommand) => {
    await fetch(`${API_BASE}/api/command/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, command }),
    });
    setShowLogsDrawer(true);
  };

  const handleKillProcess = async (processId: string) => {
    await fetch(`${API_BASE}/api/command/kill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ processId }),
    });
  };

  const getSwitchSummary = (proj: ProjectInfo): string => {
    const projIde = getProjectIdeInfo(proj);
    const projBrowser = getProjectBrowserInfo(proj);
    const hasWeb = projectHasWeb(proj);
    const steps: string[] = [];
    const otherRunning = runningProjects
      .filter((r) => r.name !== proj.name)
      .map((r) => r.name);

    if (proj.config.stopOthersOnSwitch && otherRunning.length > 0) {
      steps.push(`Stop ${otherRunning.join(", ")}`);
    }
    if (proj.hasDockerCompose && proj.config.startDockerOnSwitch && !proj.isRunning) {
      steps.push("Start Docker");
    }
    if (proj.config.openPhpStormOnSwitch && !proj.isPhpStormOpen) {
      steps.push(`Open ${projIde.shortLabel}`);
    }
    if (hasWeb && proj.config.openChromeOnSwitch) {
      const prof = chromeProfiles.find(
        (c) => c.directory === (proj.config.chromeProfile || "Default")
      );
      steps.push(
        projBrowser.supportsProfiles
          ? `Open ${projBrowser.shortLabel} (${prof?.name || "Default"})`
          : `Open ${projBrowser.shortLabel}`
      );
    }
    const autoCmds = (proj.config.commands || []).filter((c) => c.autoRunOnSwitch);
    if (autoCmds.length > 0) {
      steps.push(`Run ${autoCmds.length} task(s)`);
    }
    return steps.length > 0 ? steps.join(" → ") : "Open configured tools";
  };

  const handleOpenNotesModal = (proj: ProjectInfo) => {
    setNotesModalProject(proj.name);
    setNotesDraft(proj.config.notes || "");
  };

  const handleSaveNotes = async () => {
    if (!notesModalProject) return;
    await updateProjectConfig(notesModalProject, { notes: notesDraft });
    setNotesModalProject(null);
  };

  const activeProcessCount = processes.filter((p) => p.running).length;
  const isAnyBusy = Boolean(busyProject) || stoppingAll;

  return (
    <div className="h-screen w-screen flex flex-col bg-th-bg-app text-th-text-main select-none overflow-hidden relative">
      {/* UNIFIED MULTI-TAB SETTINGS MODAL */}
      {showSettingsModal && (
        <div
          onClick={() => setShowSettingsModal(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 flex flex-col max-h-[88vh]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-th-border pb-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-md bg-th-accent/20 border border-th-accent text-th-highlight shrink-0">
                  <Settings className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-th-text-main truncate">
                    Settings
                  </h3>
                  <p className="text-[11px] text-th-text-muted">
                    Appearance & themes, default tools, and workspace behavior (saved in ~/.config/orchestrator/settings.json)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="text-th-text-muted hover:text-th-text-main transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Settings Tabs Bar */}
            <div className="flex items-center gap-1.5 pt-3 pb-2 border-b border-th-border shrink-0 overflow-x-auto">
              <button
                type="button"
                onClick={() => setSettingsTab("appearance")}
                className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                  settingsTab === "appearance"
                    ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                    : "bg-th-bg-input hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
                }`}
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Appearance & Themes</span>
              </button>

              <button
                type="button"
                onClick={() => setSettingsTab("defaults")}
                className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                  settingsTab === "defaults"
                    ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                    : "bg-th-bg-input hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>Default Tools & Terminal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRootInput(projectsRoot);
                  setSettingsTab("workspace");
                }}
                className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                  settingsTab === "workspace"
                    ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                    : "bg-th-bg-input hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Workspace & Startup</span>
              </button>
            </div>

            {/* Tab Content Body */}
            <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
              {settingsTab === "appearance" && (
                <>
                  {/* Built-in & Saved Custom Themes */}
                  <div className="space-y-3 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-th-text-main">
                          Themes & Saved Presets
                        </div>
                        <div className="text-[11px] text-th-text-muted">
                          Switch between built-in full themes or save your current color palette as a reusable theme
                        </div>
                      </div>

                      {/* Save Current Colors as New Theme */}
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={newThemeName}
                          onChange={(e) => setNewThemeName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveNewCustomTheme();
                          }}
                          placeholder="New theme name..."
                          className={`w-44 select-text ${INPUT_BASE}`}
                        />
                        <button
                          type="button"
                          onClick={handleSaveNewCustomTheme}
                          disabled={!newThemeName.trim()}
                          className={`h-8 px-3 rounded-md text-xs font-semibold whitespace-nowrap transition cursor-pointer ${BTN_GREEN}`}
                        >
                          Save Theme
                        </button>
                      </div>
                    </div>

                    {/* Built-in Full Themes */}
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-th-text-muted">
                        Built-in Themes
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {BUILTIN_FULL_THEMES.map((preset) => {
                          const isCurrent =
                            themeColors.bgApp.toLowerCase() === preset.colors.bgApp.toLowerCase() &&
                            themeColors.bgPanel.toLowerCase() === preset.colors.bgPanel.toLowerCase() &&
                            themeColors.highlight.toLowerCase() === preset.colors.highlight.toLowerCase();
                          return (
                            <button
                              key={preset.name}
                              type="button"
                              onClick={() => handleApplyFullTheme(preset.colors)}
                              className={`h-8 px-3 rounded-md border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                                isCurrent
                                  ? "bg-th-accent/25 border-th-accent text-th-highlight"
                                  : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main"
                              }`}
                            >
                              <span className="flex items-center -space-x-1">
                                <span
                                  className="w-3 h-3 rounded-full border border-white/20"
                                  style={{ backgroundColor: preset.colors.bgApp }}
                                />
                                <span
                                  className="w-3 h-3 rounded-full border border-white/20"
                                  style={{ backgroundColor: preset.colors.highlight }}
                                />
                              </span>
                              <span>{preset.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* User's Saved Custom Themes */}
                    {savedThemes.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-th-border">
                        <div className="text-[11px] font-medium text-th-text-muted">
                          Your Saved Themes ({savedThemes.length})
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {savedThemes.map((saved) => {
                            const isCurrent =
                              themeColors.bgApp.toLowerCase() === saved.colors.bgApp.toLowerCase() &&
                              themeColors.bgPanel.toLowerCase() === saved.colors.bgPanel.toLowerCase() &&
                              themeColors.highlight.toLowerCase() === saved.colors.highlight.toLowerCase() &&
                              themeColors.accent.toLowerCase() === saved.colors.accent.toLowerCase();
                            return (
                              <div
                                key={saved.id}
                                className={`h-8 pl-2.5 pr-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition ${
                                  isCurrent
                                    ? "bg-th-accent/25 border-th-accent text-th-highlight"
                                    : "bg-th-bg-card border-th-border text-th-text-main"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleApplyFullTheme(saved.colors)}
                                  className="flex items-center gap-2 cursor-pointer"
                                >
                                  <span className="flex items-center -space-x-1">
                                    <span
                                      className="w-3 h-3 rounded-full border border-white/20"
                                      style={{ backgroundColor: saved.colors.bgApp }}
                                    />
                                    <span
                                      className="w-3 h-3 rounded-full border border-white/20"
                                      style={{ backgroundColor: saved.colors.highlight }}
                                    />
                                  </span>
                                  <span>{saved.name}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSavedTheme(saved.id)}
                                  title={`Delete saved theme "${saved.name}"`}
                                  className="p-1 text-th-text-muted hover:text-th-danger transition cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Quick Highlight Color Presets */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-th-text-main">
                      Highlight Color Presets
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {HIGHLIGHT_PRESETS.map((preset) => {
                        const isActive =
                          themeColors.highlight.toLowerCase() === preset.highlight.toLowerCase() &&
                          themeColors.accent.toLowerCase() === preset.accent.toLowerCase();
                        return (
                          <button
                            key={preset.name}
                            type="button"
                            onClick={() =>
                              handleUpdateTheme({
                                highlight: preset.highlight,
                                accent: preset.accent,
                              })
                            }
                            className={`h-8 px-3 rounded-md border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                              isActive
                                ? "bg-th-accent/25 border-th-accent text-th-highlight"
                                : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main"
                            }`}
                          >
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                              style={{ backgroundColor: preset.highlight }}
                            />
                            <span>{preset.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* All Customizable Theme Colors Grid */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-th-text-main">
                      Individual UI Colors
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {THEME_COLOR_FIELDS.map((field) => {
                        const val = themeColors[field.key] || DEFAULT_THEME[field.key];
                        const isModified =
                          val.toLowerCase() !== DEFAULT_THEME[field.key].toLowerCase();
                        return (
                          <div
                            key={field.key}
                            className="p-2.5 rounded-md bg-th-bg-input border border-th-border flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-th-text-main flex items-center gap-1.5">
                                <span className="truncate">{field.label}</span>
                                {isModified && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateTheme({
                                        [field.key]: DEFAULT_THEME[field.key],
                                      })
                                    }
                                    title={`Reset to default (${DEFAULT_THEME[field.key]})`}
                                    className="text-[10px] text-th-highlight hover:underline cursor-pointer shrink-0"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                              <div className="text-[11px] text-th-text-muted truncate">
                                {field.desc}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="color"
                                value={
                                  /^#[0-9a-fA-F]{6}$/.test(val)
                                    ? val
                                    : DEFAULT_THEME[field.key]
                                }
                                onChange={(e) =>
                                  handleUpdateTheme({ [field.key]: e.target.value })
                                }
                                className="w-7 h-7 rounded border border-th-border bg-transparent cursor-pointer p-0"
                              />
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  handleUpdateTheme({ [field.key]: e.target.value })
                                }
                                className="w-20 h-7 px-2 rounded bg-th-bg-panel border border-th-border text-xs font-mono text-th-text-main focus:outline-none focus:border-th-accent select-text"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {settingsTab === "defaults" && (
                <div className="space-y-4">
                  <div className="p-3 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted">
                    These are your <strong className="text-th-text-main">global fallback tools</strong>. You can override the IDE and Web Browser for any individual project inside that project's <strong className="text-th-highlight">Manage</strong> page.
                  </div>

                  {/* Global Default IDE Selection */}
                  <div className="space-y-1.5 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                    <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                      <Code2 className="w-3.5 h-3.5 text-th-highlight" />
                      <span>Global Default IDE / Code Editor</span>
                    </label>
                    <CustomSelect
                      value={ideChoice}
                      onChange={(val) =>
                        handleSaveGlobalSettings({ ide: val as IdeChoice })
                      }
                      options={IDE_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                    />
                    {ideChoice === "custom" ? (
                      <div className="pt-1 space-y-1">
                        <input
                          type="text"
                          value={ideCustomCommand}
                          onChange={(e) => setIdeCustomCommand(e.target.value)}
                          onBlur={() =>
                            handleSaveGlobalSettings({
                              ideCustomCommand: ideCustomCommand.trim(),
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleSaveGlobalSettings({
                                ideCustomCommand: ideCustomCommand.trim(),
                              });
                            }
                          }}
                          placeholder="e.g. /usr/local/bin/my-ide --new-window"
                          className={`w-full font-mono select-text ${INPUT_BASE}`}
                        />
                        <p className="text-[11px] text-th-text-muted">
                          The project path will be appended as the final argument.
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-th-text-muted">
                        Launches projects with{" "}
                        <code className="text-th-highlight font-mono">
                          {currentIdeInfo.cmdHint} &lt;project-path&gt;
                        </code>{" "}
                        unless overridden in Manage Project.
                      </p>
                    )}
                  </div>

                  {/* Global Default Browser Selection */}
                  <div className="space-y-1.5 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                    <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-th-highlight" />
                      <span>Global Default Web Browser</span>
                    </label>
                    <CustomSelect
                      value={browserChoice}
                      onChange={(val) =>
                        handleSaveGlobalSettings({ browser: val as BrowserChoice })
                      }
                      options={BROWSER_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                    />
                    {browserChoice === "custom" ? (
                      <div className="pt-1 space-y-1">
                        <input
                          type="text"
                          value={browserCustomCommand}
                          onChange={(e) => setBrowserCustomCommand(e.target.value)}
                          onBlur={() =>
                            handleSaveGlobalSettings({
                              browserCustomCommand: browserCustomCommand.trim(),
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleSaveGlobalSettings({
                                browserCustomCommand: browserCustomCommand.trim(),
                              });
                            }
                          }}
                          placeholder="e.g. /usr/bin/firefox --new-window"
                          className={`w-full font-mono select-text ${INPUT_BASE}`}
                        />
                        <p className="text-[11px] text-th-text-muted">
                          Project URLs will be appended as arguments.
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-th-text-muted">
                        {currentBrowserInfo.supportsProfiles
                          ? `Supports multi-account ${currentBrowserInfo.shortLabel} profiles.`
                          : `Opens configured project URLs in ${currentBrowserInfo.label}.`}
                      </p>
                    )}
                  </div>

                  {/* Default Terminal Emulator Selection */}
                  <div className="space-y-1.5 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                    <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-th-highlight" />
                      <span>Terminal Emulator (Host Shell, Container Shell & SSH)</span>
                    </label>
                    <CustomSelect
                      value={terminalChoice}
                      onChange={(val) =>
                        handleSaveGlobalSettings({ terminal: val as TerminalChoice })
                      }
                      options={TERMINAL_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                    />
                    {terminalChoice === "custom" ? (
                      <div className="pt-1 space-y-1">
                        <input
                          type="text"
                          value={terminalCustomCommand}
                          onChange={(e) => setTerminalCustomCommand(e.target.value)}
                          onBlur={() =>
                            handleSaveGlobalSettings({
                              terminalCustomCommand: terminalCustomCommand.trim(),
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleSaveGlobalSettings({
                                terminalCustomCommand: terminalCustomCommand.trim(),
                              });
                            }
                          }}
                          placeholder="e.g. /usr/bin/alacritty -e"
                          className={`w-full font-mono select-text ${INPUT_BASE}`}
                        />
                        <p className="text-[11px] text-th-text-muted">
                          Executed with <code>bash -c "&lt;command&gt;"</code>.
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-th-text-muted">
                        Used when opening Host Terminal, Docker Container interactive shells, and SSH sessions.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {settingsTab === "workspace" && (
                <div className="space-y-4">
                  {/* Projects Root Directory */}
                  <div className="space-y-2 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                    <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5 text-th-highlight" />
                      <span>Root Projects Directory</span>
                    </label>
                    <p className="text-[11px] text-th-text-muted">
                      All subdirectories inside this folder are scanned automatically for Docker Compose stacks, Git repositories, and project URLs.
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={rootInput || projectsRoot}
                        onChange={(e) => setRootInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveProjectsRoot();
                        }}
                        placeholder="~/Projects"
                        className={`flex-1 font-mono select-text ${INPUT_BASE}`}
                      />
                      <button
                        type="button"
                        onClick={handleSaveProjectsRoot}
                        className={`h-8 px-3 rounded-md text-xs font-semibold cursor-pointer ${BTN_GREEN}`}
                      >
                        Update Folder
                      </button>
                    </div>
                    {rootError && (
                      <p className="text-xs text-th-danger">{rootError}</p>
                    )}
                  </div>

                  {/* Default Startup Behavior for New Projects */}
                  <div className="space-y-3 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                    <div>
                      <div className="text-xs font-semibold text-th-text-main">
                        Default Activation Steps for Newly Discovered Projects
                      </div>
                      <div className="text-[11px] text-th-text-muted">
                        Initial startup checkboxes assigned to new projects found in your Projects directory
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={defaultStartup.stopOthersOnSwitch}
                          onChange={(e) =>
                            handleSaveGlobalSettings({
                              defaultStartup: {
                                ...defaultStartup,
                                stopOthersOnSwitch: e.target.checked,
                              },
                            })
                          }
                          className="mt-0.5 w-4 h-4 accent-th-accent"
                        />
                        <div>
                          <div className="font-medium text-th-text-main">
                            Stop other running Docker projects first
                          </div>
                          <div className="text-th-text-muted text-[11px]">
                            Prevents port conflicts (80, 3306, 8080) when switching projects
                          </div>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={defaultStartup.startDockerOnSwitch}
                          onChange={(e) =>
                            handleSaveGlobalSettings({
                              defaultStartup: {
                                ...defaultStartup,
                                startDockerOnSwitch: e.target.checked,
                              },
                            })
                          }
                          className="mt-0.5 w-4 h-4 accent-th-accent"
                        />
                        <div>
                          <div className="font-medium text-th-text-main">
                            Start Docker Compose containers automatically
                          </div>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(defaultStartup.openIdeOnSwitch)}
                          onChange={(e) =>
                            handleSaveGlobalSettings({
                              defaultStartup: {
                                ...defaultStartup,
                                openIdeOnSwitch: e.target.checked,
                              },
                            })
                          }
                          className="mt-0.5 w-4 h-4 accent-th-accent"
                        />
                        <div>
                          <div className="font-medium text-th-text-main">
                            Open project in configured IDE on Activate
                          </div>
                        </div>
                      </label>

                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(defaultStartup.openBrowserOnSwitch)}
                          onChange={(e) =>
                            handleSaveGlobalSettings({
                              defaultStartup: {
                                ...defaultStartup,
                                openBrowserOnSwitch: e.target.checked,
                              },
                            })
                          }
                          className="mt-0.5 w-4 h-4 accent-th-accent"
                        />
                        <div>
                          <div className="font-medium text-th-text-main">
                            Open configured Web Browser with project URLs on Activate
                          </div>
                        </div>
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 pt-3 border-t border-th-border shrink-0">
              {settingsTab === "appearance" ? (
                <button
                  type="button"
                  onClick={handleResetTheme}
                  className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-th-text-muted" />
                  <span>Reset Colors to Default</span>
                </button>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className={`h-8 px-4 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_GREEN}`}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROJECT NOTES MODAL */}
      {notesModalProject && (
        <div
          onClick={() => setNotesModalProject(null)}
          className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 border-b border-th-border pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-md bg-th-accent/20 border border-th-accent text-th-highlight shrink-0">
                  <StickyNote className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate">
                    Notes — {notesModalProject}
                  </h3>
                  <p className="text-[11px] text-th-text-muted">
                    Saved locally in ~/.config/orchestrator/projects.json
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotesModalProject(null)}
                className="text-th-text-muted hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                  handleSaveNotes();
                } else if (e.key === "Escape") {
                  setNotesModalProject(null);
                }
              }}
              placeholder="Write project notes, credentials, test accounts, URLs, or reminders..."
              rows={9}
              autoFocus
              className="w-full p-3 rounded-md bg-th-bg-input border border-th-border text-xs font-mono text-th-text-main placeholder-[#484f58] focus:outline-none focus:border-th-accent resize-y select-text"
            />

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-th-border">
              <span className="text-[11px] text-[#484f58]">
                Tip: Press Ctrl+Enter to save
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNotesModalProject(null)}
                  className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className={`h-8 px-3.5 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_GREEN}`}
                >
                  Save Notes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* "ARE YOU SURE?" CONFIRMATION MODAL FOR STOP & STOP ALL */}
      {confirmAction && (
        <div
          onClick={() => setConfirmAction(null)}
          className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-md bg-th-danger-border/20 border border-th-danger-border text-th-danger shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-white">Are you sure?</h3>
                {confirmAction.type === "stop-one" ? (
                  <p className="text-xs text-th-text-muted leading-relaxed">
                    Stop all running Docker containers for{" "}
                    <span className="font-semibold text-white">
                      {confirmAction.project.name}
                    </span>
                    ?
                  </p>
                ) : (
                  <p className="text-xs text-th-text-muted leading-relaxed">
                    Stop all running Docker containers across{" "}
                    <span className="font-semibold text-white">
                      {confirmAction.projectNames.join(", ")}
                    </span>
                    ?
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-th-border">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  if (action.type === "stop-one") {
                    await executeToggleDocker(action.project);
                  } else {
                    await executeStopAllDocker();
                  }
                }}
                className={`h-8 px-3.5 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_RED}`}
              >
                {confirmAction.type === "stop-one"
                  ? `Yes, Stop ${confirmAction.project.name}`
                  : "Yes, Stop All"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ABOUT ORCHESTRATOR MODAL */}
      {showAboutModal && (
        <div
          onClick={() => setShowAboutModal(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 border-b border-th-border pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-md bg-th-accent/20 border border-th-accent text-th-highlight shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-th-text-main">
                    Orchestrator
                  </h3>
                  <p className="text-[11px] text-th-text-muted font-mono">
                    Version 1.0.0
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                className="text-th-text-muted hover:text-th-text-main transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-th-text-muted leading-relaxed">
              <p className="text-th-text-main">
                Local development project switcher & Docker Compose orchestrator for Ubuntu.
              </p>
              <div className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between gap-2">
                  <span className="text-th-text-muted">Author:</span>
                  <span className="text-th-text-main font-semibold">stone</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-th-text-muted">Email:</span>
                  <a
                    href="mailto:stonemanhero@gmail.com"
                    className="text-th-highlight hover:underline select-text"
                  >
                    stonemanhero@gmail.com
                  </a>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-th-text-muted">GitHub:</span>
                  <button
                    type="button"
                    onClick={() =>
                      fetch(`${API_BASE}/api/open/chrome`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          projectName: "orchestrator",
                          chromeProfile: "Default",
                          urls: ["https://github.com/stonemanhero/orchestrator"],
                        }),
                      })
                    }
                    className="text-th-highlight hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>github.com/stonemanhero/orchestrator</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </button>
                </div>
                <div className="my-1 border-t border-th-border/60" />
                <div className="flex justify-between gap-2">
                  <span className="text-th-text-muted">Projects Root:</span>
                  <span className="text-th-highlight truncate">{projectsRoot}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-th-text-muted">Config Path:</span>
                  <span className="text-th-text-main">~/.config/orchestrator</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-th-text-muted">Total Projects:</span>
                  <span className="text-th-text-main">{projects.length}</span>
                </div>
              </div>
              <p>
                Manage Docker stacks, launch IDE windows, open project-specific browser profiles, connect via SSH, and run background container/host tasks in one click.
              </p>
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-th-border">
              <button
                type="button"
                onClick={() => setShowAboutModal(false)}
                className={`h-8 px-4 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_GREEN}`}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CUSTOM FRAMELESS WINDOW TITLEBAR */}
      <div
        data-tauri-drag-region
        onMouseDown={handleTitlebarMouseDown}
        className="h-9 bg-th-bg-input border-b border-th-border px-2.5 flex items-center justify-between shrink-0 select-none"
      >
        {/* Left: Menu Dropdown (Only Settings, About, Exit) */}
        <div ref={menuRef} className="relative flex items-center gap-2" data-no-drag>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className={`h-7 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              menuOpen
                ? "bg-th-accent/25 border-th-accent text-th-highlight"
                : "bg-th-bg-panel hover:bg-th-bg-card border-th-border text-th-text-main"
            }`}
          >
            <Menu className="w-3.5 h-3.5 text-th-highlight" />
            <span>Menu</span>
            <ChevronDown className="w-3 h-3 text-th-text-muted" />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-full mt-1 w-48 bg-th-bg-panel border border-th-border rounded-md shadow-2xl z-50 py-1">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setShowSettingsModal(true);
                }}
                className="w-full px-3 py-2 text-left text-xs text-th-text-main hover:bg-th-bg-card flex items-center gap-2.5 transition cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-th-highlight shrink-0" />
                <span>Settings</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setShowAboutModal(true);
                }}
                className="w-full px-3 py-2 text-left text-xs text-th-text-main hover:bg-th-bg-card flex items-center gap-2.5 transition cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 text-th-highlight shrink-0" />
                <span>About</span>
              </button>

              <div className="my-1 border-t border-th-border" />

              <button
                type="button"
                onClick={handleWindowClose}
                className="w-full px-3 py-2 text-left text-xs text-th-danger hover:bg-th-danger-border/20 flex items-center gap-2.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-th-danger shrink-0" />
                <span>Exit</span>
              </button>
            </div>
          )}
        </div>

        {/* Center: Draggable Title */}
        <div className="flex items-center gap-2 text-xs font-semibold text-th-text-muted pointer-events-none">
          <span className="w-2 h-2 rounded-full bg-th-highlight" />
          <span className="text-th-text-main tracking-tight">Orchestrator</span>
          {selectedProject && (
            <>
              <span className="text-th-border">/</span>
              <span className="text-th-highlight font-mono">{selectedProject.name}</span>
            </>
          )}
        </div>

        {/* Right: Minimize, Maximize, Close Window Controls */}
        <div className="flex items-center gap-1" data-no-drag>
          <button
            type="button"
            onClick={handleWindowMinimize}
            title="Minimize"
            className="w-7 h-7 rounded-md hover:bg-th-bg-card text-th-text-muted hover:text-th-text-main flex items-center justify-center transition cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleWindowToggleMaximize}
            title={isMaximized ? "Restore" : "Maximize"}
            className="w-7 h-7 rounded-md hover:bg-th-bg-card text-th-text-muted hover:text-th-text-main flex items-center justify-center transition cursor-pointer"
          >
            {isMaximized ? (
              <Copy className="w-3 h-3" />
            ) : (
              <Square className="w-3 h-3" />
            )}
          </button>
          <button
            type="button"
            onClick={handleWindowClose}
            title="Close"
            className="w-7 h-7 rounded-md hover:bg-th-danger-border/30 text-th-text-muted hover:text-th-danger flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* TOP BAR: Active Environment Banner + Search + Filters */}
      <header className="bg-th-bg-panel border-b border-th-border px-4 sm:px-5 py-3 flex flex-col gap-3 shrink-0">
        {/* Top Row: App Title & Changeable Projects Directory + Active Docker Status */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {selectedProject ? (
              <button
                onClick={() => setSelectedName(null)}
                disabled={isAnyBusy}
                className="h-8 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to All Projects</span>
              </button>
            ) : (
              <>
                {/* Changeable Projects Folder Path */}
                {!editingRoot ? (
                  <button
                    onClick={() => {
                      setRootInput(projectsRoot);
                      setEditingRoot(true);
                    }}
                    disabled={isAnyBusy}
                    title="Click to change your root Projects directory"
                    className="h-8 px-2.5 rounded-md bg-th-bg-input hover:bg-th-bg-card border border-th-border text-xs text-th-text-muted hover:text-th-text-main flex items-center gap-1.5 font-mono transition cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-th-highlight" />
                    <span>{projectsRoot}</span>
                    <span className="text-[11px] text-[#484f58]">({projects.length})</span>
                    <Edit3 className="w-3 h-3 text-th-text-muted ml-0.5" />
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      type="text"
                      value={rootInput}
                      onChange={(e) => setRootInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveProjectsRoot();
                      }}
                      placeholder="~/Projects"
                      className={`w-64 font-mono ${INPUT_BASE}`}
                      autoFocus
                    />
                    <button
                      onClick={handleSaveProjectsRoot}
                      className={`h-8 px-2.5 rounded-md text-xs font-medium cursor-pointer ${BTN_GREEN}`}
                    >
                      Save Folder
                    </button>
                    <button
                      onClick={() => {
                        setEditingRoot(false);
                        setRootError(null);
                      }}
                      className="h-8 px-2.5 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-muted cursor-pointer"
                    >
                      Cancel
                    </button>
                    {rootError && (
                      <span className="text-xs text-th-danger">{rootError}</span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Right side: Currently Running Docker Status + Task Logs Toggle + Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            {runningProjects.length > 0 ? (
              <div className="h-8 flex items-center gap-2 px-3 rounded-md bg-th-accent/15 border border-th-accent text-xs">
                <span className="w-2 h-2 rounded-full bg-th-highlight" />
                <span className="text-th-text-muted hidden sm:inline">Active Docker:</span>
                <span className="font-semibold text-th-highlight">
                  {runningProjects.map((p) => p.name).join(", ")}
                </span>
                <button
                  onClick={handleRequestStopAllDocker}
                  disabled={isAnyBusy}
                  className={`ml-1.5 px-2 py-0.5 rounded text-[11px] font-medium transition cursor-pointer ${BTN_RED}`}
                >
                  {stoppingAll ? "Stopping..." : "Stop All"}
                </button>
              </div>
            ) : (
              <div className="h-8 flex items-center px-3 rounded-md bg-th-bg-card border border-th-border text-xs text-th-text-muted">
                No Docker running
              </div>
            )}

            <button
              onClick={() => setShowLogsDrawer(!showLogsDrawer)}
              title="Show live terminal output from Docker Compose, WP-CLI, and npm run dev/build tasks"
              className={`h-8 flex items-center gap-1.5 px-3 rounded-md text-xs font-medium transition cursor-pointer ${
                showLogsDrawer
                  ? BTN_GREEN
                  : "bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main"
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>
                {activeProcessCount > 0
                  ? `Task Output (${activeProcessCount} running)`
                  : "Task Output"}
              </span>
            </button>

            <button
              onClick={() => fetchBootstrap(true)}
              disabled={isAnyBusy}
              title="Refresh projects, PhpStorm windows & Docker status"
              className="h-8 w-8 flex items-center justify-center rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-muted hover:text-th-text-main transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Second Row (Only on Main List View): Search Bar + Filter Buttons */}
        {!selectedProject && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-th-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="w-full h-9 pl-9 pr-16 bg-th-bg-input border border-th-border rounded-md text-sm text-th-text-main placeholder-th-text-muted focus:outline-none focus:border-th-accent"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-th-text-muted hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center bg-th-bg-input p-1 rounded-md border border-th-border text-xs overflow-x-auto gap-1">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "running", label: `Running (${runningProjects.length})` },
                  { id: "docker", label: "Docker" },
                  { id: "favorites", label: "Favorites" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilterMode(f.id)}
                  className={`px-3 py-1 rounded whitespace-nowrap transition cursor-pointer ${
                    filterMode === f.id
                      ? `${BTN_GREEN} font-medium`
                      : "text-th-text-muted hover:text-th-text-main border border-transparent"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* MAIN BODY */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!selectedProject ? (
          /* VIEW 1: CLEAN, RESPONSIVE PROJECT LIST */
          <div className="flex-1 overflow-y-auto">
            {/* Table Column Headers (Hidden on narrow screens) */}
            <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-2 bg-th-bg-panel/60 border-b border-th-border text-[11px] font-semibold uppercase tracking-wider text-th-text-muted sticky top-0 z-10 backdrop-blur">
              <div className="col-span-3">Project</div>
              <div className="col-span-3">Details</div>
              <div className="col-span-6 text-right">Actions</div>
            </div>

            {filteredProjects.length === 0 ? (
              <div className="p-12 text-center text-sm text-th-text-muted">
                No projects match "{search}"
              </div>
            ) : (
              <div className="divide-y divide-th-bg-card">
                {filteredProjects.map((proj) => {
                  const isBusy = busyProject === proj.name;
                  const projIde = getProjectIdeInfo(proj);
                  const projBrowser = getProjectBrowserInfo(proj);
                  const hasWeb = projectHasWeb(proj);
                  const activeProfile = chromeProfiles.find(
                    (c) => c.directory === (proj.config.chromeProfile || "Default")
                  );
                  const primaryUrl = hasWeb
                    ? (proj.config.urls && proj.config.urls[0]) ||
                      proj.detectedUrls[0] ||
                      null
                    : null;
                  const hasNotes = Boolean(proj.config.notes && proj.config.notes.trim().length > 0);
                  const switchSummary = getSwitchSummary(proj);

                  return (
                    <div
                      key={proj.name}
                      className={`flex flex-col md:grid md:grid-cols-12 gap-3 md:gap-4 md:items-center px-4 sm:px-5 py-3 transition ${
                        proj.isRunning
                          ? "bg-th-accent/10 hover:bg-th-accent/15"
                          : "hover:bg-th-bg-panel"
                      }`}
                    >
                      {/* Col 1: Favorite + Status Dot + Project Name + Hover Info Tooltip */}
                      <div className="md:col-span-3 flex items-center gap-3 min-w-0">
                        <button
                          onClick={() =>
                            updateProjectConfig(proj.name, {
                              favorite: !proj.config.favorite,
                            })
                          }
                          disabled={isAnyBusy}
                          title="Pin to top"
                          className={`shrink-0 cursor-pointer ${
                            proj.config.favorite
                              ? "text-th-highlight"
                              : "text-th-border hover:text-th-text-muted"
                          }`}
                        >
                          <Star className="w-4 h-4 fill-current" />
                        </button>

                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            proj.isRunning
                              ? "bg-th-highlight"
                              : proj.hasDockerCompose
                              ? "bg-[#484f58]"
                              : "bg-th-bg-card"
                          }`}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => setSelectedName(proj.name)}
                              disabled={isAnyBusy}
                              className="font-semibold text-sm text-th-text-main hover:text-th-highlight truncate text-left cursor-pointer"
                            >
                              {proj.name}
                            </button>

                            {/* Info icon with hover popover displaying the Activation flow */}
                            <div className="relative group/info shrink-0 flex items-center">
                              <span
                                title={`On Activate: ${switchSummary}`}
                                className="text-th-text-muted hover:text-th-text-main p-0.5 rounded transition cursor-help"
                              >
                                <Info className="w-3.5 h-3.5" />
                              </span>
                              <div className="hidden group-hover/info:block absolute left-0 top-full mt-1.5 z-30 w-max max-w-xs sm:max-w-sm px-3 py-2 rounded-md bg-th-bg-panel border border-th-border shadow-xl text-[11px] text-th-text-main pointer-events-none">
                                <div className="font-semibold text-th-highlight mb-0.5">
                                  On Activate
                                </div>
                                <div className="text-th-text-muted whitespace-normal leading-relaxed">
                                  {switchSummary}
                                </div>
                                {proj.isRunning && (
                                  <div className="mt-1 pt-1 border-t border-th-border text-th-highlight">
                                    Running:{" "}
                                    {proj.runningContainers
                                      .map((c) => c.composeService || c.name)
                                      .join(", ")}
                                  </div>
                                )}
                              </div>
                            </div>

                            {proj.isRunning && (
                              <span className="px-2 py-0.5 text-[10px] font-semibold bg-th-accent/20 text-th-highlight border border-th-accent rounded shrink-0">
                                ACTIVE ({proj.runningContainers.length})
                              </span>
                            )}
                          </div>
                          {proj.isRunning && (
                            <div className="text-[11px] text-th-text-muted truncate mt-0.5">
                              Running:{" "}
                              {proj.runningContainers
                                .map((c) => c.composeService || c.name)
                                .join(", ")}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Col 2: IDE/Browser Profile, Primary URL (Green), and Git Remote */}
                      <div className="md:col-span-3 min-w-0 text-xs pl-7 md:pl-0">
                        {primaryUrl ? (
                          <div className="truncate text-th-highlight font-mono">
                            {primaryUrl}
                          </div>
                        ) : (
                          <div className="text-[#484f58]">
                            {proj.config.browser === "none" ? "Desktop / CLI Project" : "No URL configured"}
                          </div>
                        )}
                        <div className="text-[11px] text-th-text-muted truncate mt-0.5">
                          {hasWeb
                            ? `IDE: ${projIde.shortLabel} • ${
                                projBrowser.supportsProfiles
                                  ? `${projBrowser.shortLabel} (${activeProfile?.name || "Default"})`
                                  : projBrowser.shortLabel
                              }`
                            : `IDE: ${projIde.shortLabel}`}
                        </div>
                        {proj.gitRemote && (
                          <div
                            title={proj.gitRemote}
                            className="flex items-center gap-1 text-[11px] text-th-text-muted font-mono truncate mt-0.5"
                          >
                            <GitBranch className="w-3 h-3 text-th-highlight shrink-0" />
                            <span className="truncate">{proj.gitRemote}</span>
                          </div>
                        )}
                      </div>

                      {/* Col 3: Action Buttons */}
                      <div className="md:col-span-6 flex flex-wrap items-center md:justify-end gap-1.5 pl-7 md:pl-0">
                        {proj.isRunning ? (
                          <button
                            onClick={() => handleRequestStopDocker(proj)}
                            disabled={isAnyBusy}
                            title="Stop Docker containers for this project"
                            className={`h-7 whitespace-nowrap shrink-0 flex items-center justify-center gap-1 px-2 rounded-md text-xs font-medium transition cursor-pointer ${BTN_RED}`}
                          >
                            {isBusy ? (
                              <RefreshCw className="w-3 h-3 shrink-0 animate-spin" />
                            ) : (
                              <Square className="w-3 h-3 shrink-0" />
                            )}
                            <span>{isBusy ? "Stopping..." : "Stop"}</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => handleSwitchProject(proj.name)}
                            disabled={isAnyBusy}
                            title={switchSummary}
                            className={`h-7 whitespace-nowrap shrink-0 flex items-center justify-center gap-1 px-2 rounded-md text-xs font-medium transition cursor-pointer ${BTN_GREEN}`}
                          >
                            {isBusy ? (
                              <RefreshCw className="w-3 h-3 shrink-0 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3 shrink-0" />
                            )}
                            <span>{isBusy ? "Starting..." : "Activate"}</span>
                          </button>
                        )}

                        <button
                          onClick={() => handleOpenPhpStorm(proj.name)}
                          disabled={proj.isPhpStormOpen || isAnyBusy}
                          title={
                            proj.isPhpStormOpen
                              ? `Already open in ${projIde.shortLabel}`
                              : `Open in ${projIde.shortLabel}`
                          }
                          className={`h-7 whitespace-nowrap shrink-0 px-2 rounded-md border text-xs font-medium flex items-center gap-1 transition ${
                            proj.isPhpStormOpen
                              ? "bg-th-bg-panel border-th-bg-card text-[#484f58] cursor-not-allowed"
                              : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
                          }`}
                        >
                          <Code2 className="w-3 h-3 shrink-0" />
                          <span>IDE</span>
                        </button>

                        <button
                          onClick={() => handleOpenChrome(proj)}
                          disabled={!hasWeb || isAnyBusy}
                          title={
                            !hasWeb
                              ? "No browser URL configured for this project"
                              : projBrowser.supportsProfiles
                              ? `Open ${projBrowser.shortLabel} (${activeProfile?.name || "Default"})`
                              : `Open ${projBrowser.shortLabel}`
                          }
                          className={`h-7 whitespace-nowrap shrink-0 px-2 rounded-md border text-xs font-medium flex items-center gap-1 transition ${
                            !hasWeb
                              ? "bg-th-bg-panel border-th-bg-card text-[#484f58] cursor-not-allowed"
                              : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
                          }`}
                        >
                          <Globe className="w-3 h-3 shrink-0" />
                          <span>Browser</span>
                        </button>

                        <button
                          onClick={() => handleOpenNotesModal(proj)}
                          disabled={isAnyBusy}
                          title={
                            hasNotes
                              ? `Notes: ${proj.config.notes}`
                              : "Add or view project notes"
                          }
                          className="h-7 whitespace-nowrap shrink-0 px-2 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium flex items-center gap-1 transition cursor-pointer"
                        >
                          <StickyNote
                            className={`w-3 h-3 shrink-0 ${
                              hasNotes ? "text-th-highlight" : "text-th-text-muted"
                            }`}
                          />
                          <span>Notes</span>
                        </button>

                        <button
                          onClick={() => setSelectedName(proj.name)}
                          disabled={isAnyBusy}
                          title="Configure startup steps, IDE, Browser, URLs, SSH sessions, and working directories for commands"
                          className="h-7 whitespace-nowrap shrink-0 px-2 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium flex items-center gap-1 transition cursor-pointer"
                        >
                          <Settings2 className="w-3 h-3 shrink-0 text-th-text-muted" />
                          <span>Manage</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* VIEW 2: FULL-WIDTH RESPONSIVE MANAGE PROJECT PAGE */
          (() => {
            const selectedProjIde = getProjectIdeInfo(selectedProject);
            const selectedProjBrowser = getProjectBrowserInfo(selectedProject);
            const selectedHasWeb = projectHasWeb(selectedProject);
            return (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6">
                <div className="w-full space-y-5">
                  {/* Project Status & Action Header Card */}
                  <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 flex flex-col gap-4">
                    <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h1 className="text-lg sm:text-xl font-bold text-white truncate">
                            {selectedProject.name}
                          </h1>
                          {selectedProject.isRunning ? (
                            <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-th-accent/20 text-th-highlight border border-th-accent shrink-0">
                              ACTIVE ({selectedProject.runningContainers.length} containers running)
                            </span>
                          ) : selectedProject.hasDockerCompose ? (
                            <span className="px-2.5 py-0.5 rounded text-xs bg-th-bg-card text-th-text-muted border border-th-border shrink-0">
                              Docker Stopped
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded text-xs bg-th-bg-card text-th-text-muted border border-th-border shrink-0">
                              No Docker Compose
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-th-text-muted font-mono mt-1 break-all">
                          {selectedProject.path}
                        </p>
                        {selectedProject.gitRemote && (
                          <p className="text-xs text-th-text-muted font-mono mt-1 flex items-center gap-1.5 break-all">
                            <GitBranch className="w-3.5 h-3.5 text-th-highlight shrink-0" />
                            <span>{selectedProject.gitRemote}</span>
                          </p>
                        )}
                        <p className="text-xs text-th-highlight mt-1.5">
                          <strong>On Activate:</strong> {getSwitchSummary(selectedProject)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {selectedProject.isRunning ? (
                          <>
                            <button
                              onClick={() => handleRequestStopDocker(selectedProject)}
                              disabled={isAnyBusy}
                              className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3.5 rounded-md text-xs font-medium transition cursor-pointer ${BTN_RED}`}
                            >
                              <Square className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {busyProject === selectedProject.name
                                  ? "Stopping..."
                                  : "Stop"}
                              </span>
                            </button>
                            <button
                              onClick={() => handleSwitchProject(selectedProject.name)}
                              disabled={isAnyBusy}
                              title={`Re-open ${selectedProjIde.shortLabel} (if not open)${
                                selectedHasWeb ? `, ${selectedProjBrowser.shortLabel} URLs,` : ""
                              } and run startup commands`}
                              className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3.5 rounded-md text-xs font-medium transition cursor-pointer ${BTN_GREEN}`}
                            >
                              <Play className="w-3.5 h-3.5 shrink-0" />
                              <span>{selectedHasWeb ? "Launch IDE & Browser" : "Launch IDE"}</span>
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => handleSwitchProject(selectedProject.name)}
                            disabled={isAnyBusy}
                            className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-4 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_GREEN}`}
                          >
                            <Play className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {busyProject === selectedProject.name
                                ? "Activating..."
                                : "Activate"}
                            </span>
                          </button>
                        )}

                        <button
                          onClick={() => handleOpenPhpStorm(selectedProject.name)}
                          disabled={selectedProject.isPhpStormOpen || isAnyBusy}
                          title={
                            selectedProject.isPhpStormOpen
                              ? `Already open in ${selectedProjIde.shortLabel}`
                              : `Open in ${selectedProjIde.shortLabel}`
                          }
                          className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md border text-xs font-medium transition ${
                            selectedProject.isPhpStormOpen
                              ? "bg-th-bg-panel border-th-bg-card text-[#484f58] cursor-not-allowed"
                              : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
                          }`}
                        >
                          <Code2 className="w-3.5 h-3.5 shrink-0" />
                          <span>IDE</span>
                        </button>

                        <button
                          onClick={() => handleOpenTerminal(selectedProject.name)}
                          disabled={isAnyBusy}
                          className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                        >
                          <Terminal className="w-3.5 h-3.5 shrink-0" />
                          <span>Host Terminal</span>
                        </button>

                        <button
                          onClick={() => handleOpenNotesModal(selectedProject)}
                          disabled={isAnyBusy}
                          title={
                            selectedProject.config.notes?.trim()
                              ? `Notes: ${selectedProject.config.notes}`
                              : "Add or view project notes"
                          }
                          className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                        >
                          <StickyNote
                            className={`w-3.5 h-3.5 shrink-0 ${
                              selectedProject.config.notes?.trim()
                                ? "text-th-highlight"
                                : "text-th-text-muted"
                            }`}
                          />
                          <span>Notes</span>
                        </button>

                        {/* SSH Access: Single button if 1 session, Dropdown menu if 2+ sessions */}
                        {(selectedProject.config.sshSessions || []).length === 1 && (
                          <button
                            onClick={() =>
                              handleOpenSsh(
                                selectedProject.name,
                                selectedProject.config.sshSessions![0]
                              )
                            }
                            disabled={isAnyBusy}
                            title={`Launch SSH: ${selectedProject.config.sshSessions![0].command}`}
                            className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                            <span>
                              {selectedProject.config.sshSessions![0].label
                                ? `SSH (${selectedProject.config.sshSessions![0].label})`
                                : "SSH Access"}
                            </span>
                          </button>
                        )}

                        {(selectedProject.config.sshSessions || []).length > 1 && (
                          <div ref={sshDropdownRef} className="relative shrink-0">
                            <button
                              type="button"
                              onClick={() => setSshDropdownOpen((prev) => !prev)}
                              disabled={isAnyBusy}
                              title="Choose an SSH session to launch"
                              className="h-8 whitespace-nowrap flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                              <span>
                                SSH Access ({(selectedProject.config.sshSessions || []).length})
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-th-text-muted transition-transform ${
                                  sshDropdownOpen ? "rotate-180" : ""
                                }`}
                              />
                            </button>

                            {sshDropdownOpen && (
                              <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-md bg-th-bg-panel border border-th-border shadow-2xl py-1 divide-y divide-th-bg-card">
                                {(selectedProject.config.sshSessions || []).map(
                                  (ssh, idx) => (
                                    <button
                                      key={ssh.id}
                                      type="button"
                                      onClick={() => {
                                        setSshDropdownOpen(false);
                                        handleOpenSsh(selectedProject.name, ssh);
                                      }}
                                      className="w-full px-3 py-2 text-left hover:bg-th-bg-card transition flex items-start gap-2.5 cursor-pointer"
                                    >
                                      <KeyRound className="w-3.5 h-3.5 text-th-highlight shrink-0 mt-0.5" />
                                      <div className="min-w-0 flex-1">
                                        <div className="text-xs font-semibold text-th-text-main truncate">
                                          {ssh.label || `SSH Session #${idx + 1}`}
                                        </div>
                                        <div className="text-[11px] text-th-text-muted font-mono truncate">
                                          {ssh.command}
                                        </div>
                                      </div>
                                    </button>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {(selectedProject.config.sshSessions || []).length === 0 &&
                          newSshCommand.trim().length > 0 && (
                            <button
                              onClick={() =>
                                handleOpenSsh(selectedProject.name, {
                                  label: newSshLabel.trim() || undefined,
                                  command: newSshCommand.trim(),
                                  password: newSshPassword,
                                })
                              }
                              disabled={isAnyBusy}
                              title={`Launch SSH: ${newSshCommand.trim()}`}
                              className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                              <span>SSH Access</span>
                            </button>
                          )}
                      </div>
                    </div>
                  </div>

                  {/* Responsive Two-Column Layout for Startup Steps + IDE & Browser Profile */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Card 1: Startup Steps & Per-Project IDE */}
                    <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
                      <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
                        1. Startup Steps & Project IDE
                      </h2>

                      <div className="space-y-3 text-xs">
                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedProject.config.stopOthersOnSwitch)}
                            onChange={(e) =>
                              updateProjectConfig(selectedProject.name, {
                                stopOthersOnSwitch: e.target.checked,
                              })
                            }
                            className="mt-0.5 w-4 h-4 accent-th-accent"
                          />
                          <div>
                            <div className="font-medium text-th-text-main">
                              Stop other running Docker projects first
                            </div>
                            <div className="text-th-text-muted">
                              Frees ports 80, 3306, 8080, 8081 before starting this project
                            </div>
                          </div>
                        </label>

                        {selectedProject.hasDockerCompose && (
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedProject.config.startDockerOnSwitch)}
                              onChange={(e) =>
                                updateProjectConfig(selectedProject.name, {
                                  startDockerOnSwitch: e.target.checked,
                                })
                              }
                              className="mt-0.5 w-4 h-4 accent-th-accent"
                            />
                            <div>
                              <div className="font-medium text-th-text-main">
                                Start Docker Compose containers
                              </div>
                              <div className="text-th-text-muted">
                                Runs <code>docker compose up -d</code>
                              </div>
                            </div>
                          </label>
                        )}

                        <label className="flex items-start gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(selectedProject.config.openPhpStormOnSwitch)}
                            onChange={(e) =>
                              updateProjectConfig(selectedProject.name, {
                                openPhpStormOnSwitch: e.target.checked,
                              })
                            }
                            className="mt-0.5 w-4 h-4 accent-th-accent"
                          />
                          <div>
                            <div className="font-medium text-th-text-main">
                              Open project in {selectedProjIde.shortLabel} (skipped if already open)
                            </div>
                          </div>
                        </label>

                        {selectedProject.config.browser !== "none" && (
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedProject.config.openChromeOnSwitch)}
                              onChange={(e) =>
                                updateProjectConfig(selectedProject.name, {
                                  openChromeOnSwitch: e.target.checked,
                                })
                              }
                              className="mt-0.5 w-4 h-4 accent-th-accent"
                            />
                            <div>
                              <div className="font-medium text-th-text-main">
                                {selectedProjBrowser.supportsProfiles
                                  ? `Open ${selectedProjBrowser.label} with selected profile & URLs`
                                  : `Open ${selectedProjBrowser.label} with project URLs`}
                              </div>
                            </div>
                          </label>
                        )}
                      </div>

                      {/* Per-Project IDE Override */}
                      <div className="pt-3 border-t border-th-border space-y-1.5">
                        <label className="text-xs text-th-text-muted flex items-center gap-1.5">
                          <Code2 className="w-3.5 h-3.5 text-th-highlight" />
                          <span>IDE / Code Editor for {selectedProject.name}</span>
                        </label>
                        <CustomSelect
                          value={selectedProject.config.ide || "default"}
                          onChange={(val) =>
                            updateProjectConfig(selectedProject.name, {
                              ide: val as IdeChoice | "default",
                            })
                          }
                          options={[
                            {
                              value: "default",
                              label: `Use Global Default (${currentIdeInfo.label})`,
                            },
                            ...IDE_OPTIONS.map((opt) => ({
                              value: opt.value,
                              label: opt.label,
                            })),
                          ]}
                        />
                        {selectedProject.config.ide === "custom" && (
                          <div className="pt-1 space-y-1">
                            <input
                              type="text"
                              value={selectedProject.config.ideCustomCommand || ""}
                              onChange={(e) =>
                                updateProjectConfig(selectedProject.name, {
                                  ideCustomCommand: e.target.value,
                                })
                              }
                              placeholder="e.g. /usr/local/bin/my-ide --new-window"
                              className={`w-full font-mono select-text ${INPUT_BASE}`}
                            />
                            <p className="text-[11px] text-th-text-muted">
                              The project path will be appended as the final argument.
                            </p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Card 2: Per-Project Browser, Profile & URLs */}
                    <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-th-border pb-2">
                        <h2 className="text-sm font-semibold text-white">
                          2. Project Browser & URLs
                        </h2>
                        {selectedHasWeb && (
                          <button
                            onClick={() => handleOpenChrome(selectedProject)}
                            disabled={isAnyBusy}
                            className="text-xs text-th-highlight hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open All in {selectedProjBrowser.shortLabel}</span>
                          </button>
                        )}
                      </div>

                      {/* Per-Project Web Browser Selector */}
                      <div className="space-y-1.5">
                        <label className="text-xs text-th-text-muted flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5 text-th-highlight" />
                          <span>Web Browser for {selectedProject.name}</span>
                        </label>
                        <CustomSelect
                          value={selectedProject.config.browser || "default"}
                          onChange={(val) =>
                            updateProjectConfig(selectedProject.name, {
                              browser: val as BrowserChoice | "default",
                            })
                          }
                          options={[
                            {
                              value: "default",
                              label: `Use Global Default (${currentBrowserInfo.label})`,
                            },
                            {
                              value: "none",
                              label: "No Browser (Desktop / CLI Project)",
                            },
                            ...BROWSER_OPTIONS.map((opt) => ({
                              value: opt.value,
                              label: opt.label,
                            })),
                          ]}
                        />
                        {selectedProject.config.browser === "custom" && (
                          <div className="pt-1 space-y-1">
                            <input
                              type="text"
                              value={selectedProject.config.browserCustomCommand || ""}
                              onChange={(e) =>
                                updateProjectConfig(selectedProject.name, {
                                  browserCustomCommand: e.target.value,
                                })
                              }
                              placeholder="e.g. /usr/bin/firefox --new-window"
                              className={`w-full font-mono select-text ${INPUT_BASE}`}
                            />
                            <p className="text-[11px] text-th-text-muted">
                              Project URLs will be appended as arguments.
                            </p>
                          </div>
                        )}
                      </div>

                      {selectedProject.config.browser === "none" ? (
                        <div className="p-3 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted">
                          Browser is disabled for this project (desktop app, library, or CLI tool). The <strong className="text-th-text-main">Browser</strong> button in the project list is disabled and no browser will open on Activate.
                        </div>
                      ) : (
                        <>
                          {selectedProjBrowser.supportsProfiles && (
                            <div>
                              <label className="block text-xs text-th-text-muted mb-1">
                                {selectedProjBrowser.label} Profile
                              </label>
                              <CustomSelect
                                value={selectedProject.config.chromeProfile || "Default"}
                                onChange={(val) =>
                                  updateProjectConfig(selectedProject.name, {
                                    chromeProfile: val,
                                  })
                                }
                                options={chromeProfiles.map((prof) => ({
                                  value: prof.directory,
                                  label: `${prof.name} (${prof.userName || prof.directory})`,
                                }))}
                              />
                            </div>
                          )}

                          <div className="space-y-2">
                            <label className="block text-xs text-th-text-muted">
                              URLs to open
                            </label>
                            {(selectedProject.config.urls || []).map((u, i) => (
                              <div key={i} className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={u}
                                  onChange={(e) => {
                                    const next = [...(selectedProject.config.urls || [])];
                                    next[i] = e.target.value;
                                    updateProjectConfig(selectedProject.name, { urls: next });
                                  }}
                                  className={`flex-1 min-w-0 font-mono !text-th-highlight ${INPUT_BASE}`}
                                />
                                <button
                                  onClick={() => handleOpenChrome(selectedProject, u)}
                                  disabled={isAnyBusy}
                                  title={`Open this URL in ${selectedProjBrowser.shortLabel}`}
                                  className="h-8 px-2.5 rounded bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-main shrink-0 cursor-pointer"
                                >
                                  Open
                                </button>
                                <button
                                  onClick={() => {
                                    const next = (selectedProject.config.urls || []).filter(
                                      (_, idx) => idx !== i
                                    );
                                    updateProjectConfig(selectedProject.name, { urls: next });
                                  }}
                                  disabled={isAnyBusy}
                                  className="p-1.5 text-th-text-muted hover:text-th-danger-border shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}

                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={newUrlInput}
                                onChange={(e) => setNewUrlInput(e.target.value)}
                                placeholder="http://localhost:8088"
                                className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                              />
                              <button
                                onClick={() => {
                                  if (!newUrlInput.trim()) return;
                                  const next = [
                                    ...(selectedProject.config.urls || []),
                                    newUrlInput.trim(),
                                  ];
                                  updateProjectConfig(selectedProject.name, { urls: next });
                                  setNewUrlInput("");
                                }}
                                disabled={isAnyBusy}
                                className={`h-8 px-3 rounded-md text-xs font-medium shrink-0 cursor-pointer ${BTN_GREEN}`}
                              >
                                + Add URL
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                </div>
              </div>

              {/* Card 3: Docker Containers & WP-CLI / One-off Container Runner */}
              {selectedProject.hasDockerCompose && (
                <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
                    3. Docker Containers ({selectedProject.composeFile})
                  </h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {selectedProject.composeServices.map((svc) => {
                      const runningContainer = selectedProject.runningContainers.find(
                        (c) =>
                          c.composeService === svc ||
                          c.name.endsWith(`_${svc}`) ||
                          c.name.includes(svc)
                      );
                      const isWpCli =
                        svc.toLowerCase().includes("wpcli") ||
                        svc.toLowerCase() === "wp";
                      const cmdInputVal =
                        serviceCommands[svc] ??
                        (isWpCli ? "plugin list" : "");

                      return (
                        <div
                          key={svc}
                          className="flex flex-col justify-between gap-2.5 p-3 rounded-md bg-th-bg-input border border-th-border"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-2 h-2 rounded-full ${
                                    runningContainer
                                      ? "bg-th-highlight"
                                      : isWpCli
                                      ? "bg-[#e3b341]"
                                      : "bg-[#484f58]"
                                  }`}
                                />
                                <span className="text-xs font-semibold text-th-text-main">
                                  {svc}
                                </span>
                                <span className="text-[11px] text-th-text-muted">
                                  {runningContainer
                                    ? runningContainer.status
                                    : isWpCli
                                    ? "On-Demand CLI (docker compose run)"
                                    : "Stopped"}
                                </span>
                              </div>
                              {runningContainer?.ports && (
                                <div className="text-[11px] text-th-text-muted font-mono mt-1 truncate">
                                  {runningContainer.ports}
                                </div>
                              )}
                            </div>

                            {runningContainer && (
                              <button
                                onClick={() =>
                                  handleOpenTerminal(selectedProject.name, svc)
                                }
                                disabled={isAnyBusy}
                                title={`Open interactive bash/sh terminal inside running ${svc} container`}
                                className="h-8 px-2.5 rounded bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-main flex items-center gap-1.5 shrink-0 cursor-pointer"
                              >
                                <Terminal className="w-3.5 h-3.5" />
                                <span>Container Shell</span>
                              </button>
                            )}
                          </div>

                          {(!runningContainer || isWpCli) && (
                            <div className="flex items-center gap-2 pt-1 border-t border-th-bg-card">
                              {isWpCli && (
                                <span className="text-xs font-mono text-th-highlight shrink-0">
                                  wp
                                </span>
                              )}
                              <input
                                type="text"
                                value={cmdInputVal}
                                onChange={(e) =>
                                  setServiceCommands((prev) => ({
                                    ...prev,
                                    [svc]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && cmdInputVal.trim() && !isAnyBusy) {
                                    handleRunCommand(selectedProject.name, {
                                      id: `svc-${svc}-${Date.now()}`,
                                      label: isWpCli
                                        ? `wp ${cmdInputVal.trim()}`
                                        : `${svc}: ${cmdInputVal.trim()}`,
                                      target: "container",
                                      service: svc,
                                      workingDir: ".",
                                      command: cmdInputVal.trim(),
                                    });
                                  }
                                }}
                                placeholder={
                                  isWpCli
                                    ? "e.g. cache flush, plugin list, search-replace..."
                                    : `Run command in ${svc}...`
                                }
                                className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                              />
                              <button
                                onClick={() => {
                                  if (!cmdInputVal.trim()) return;
                                  handleRunCommand(selectedProject.name, {
                                    id: `svc-${svc}-${Date.now()}`,
                                    label: isWpCli
                                      ? `wp ${cmdInputVal.trim()}`
                                      : `${svc}: ${cmdInputVal.trim()}`,
                                    target: "container",
                                    service: svc,
                                    workingDir: ".",
                                    command: cmdInputVal.trim(),
                                  });
                                }}
                                disabled={isAnyBusy}
                                className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer ${BTN_GREEN}`}
                              >
                                <Play className="w-3 h-3" />
                                <span>{isWpCli ? "Run WP-CLI" : "Run"}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Card 4: NPM / Build / Custom Commands with Working Directory support */}
              <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-th-border pb-2">
                  <h2 className="text-sm font-semibold text-white">
                    4. Container & Host Tasks (e.g. npm run dev / build)
                  </h2>
                  {selectedProject.packageJsonLocations.length > 0 && (
                    <span className="text-xs text-th-highlight">
                      Detected package.json in:{" "}
                      {selectedProject.packageJsonLocations
                        .map((l) => (l.relDir === "." ? ". (root)" : l.relDir))
                        .join(", ")}
                    </span>
                  )}
                </div>

                {/* Existing Commands List */}
                <div className="space-y-2.5">
                  {(selectedProject.config.commands || []).length === 0 && (
                    <div className="text-xs text-th-text-muted">
                      No commands configured yet. Add one below.
                    </div>
                  )}
                  {(selectedProject.config.commands || []).map((cmd, idx) => {
                    const dirDisplay =
                      !cmd.workingDir || cmd.workingDir === "."
                        ? ". (Project Root)"
                        : cmd.workingDir;
                    return (
                      <div
                        key={cmd.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md bg-th-bg-input border border-th-border"
                      >
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-th-text-main">
                              {cmd.label}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-th-bg-card text-th-text-muted border border-th-border">
                              {cmd.target === "container"
                                ? `Container: ${cmd.service}`
                                : "Host"}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-th-accent/20 text-th-highlight border border-th-accent font-mono flex items-center gap-1">
                              <FolderOpen className="w-3 h-3" />
                              {dirDisplay}
                            </span>
                          </div>

                          {/* Editable Working Dir & Command inline */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-th-text-muted shrink-0">
                                Folder:
                              </span>
                              <input
                                type="text"
                                value={cmd.workingDir || "."}
                                onChange={(e) => {
                                  const next = [
                                    ...(selectedProject.config.commands || []),
                                  ];
                                  next[idx] = {
                                    ...cmd,
                                    workingDir: e.target.value,
                                  };
                                  updateProjectConfig(selectedProject.name, {
                                    commands: next,
                                  });
                                }}
                                placeholder=". or wp-content/themes/my-theme"
                                className={`w-full font-mono ${INPUT_BASE}`}
                              />
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] text-th-text-muted shrink-0">
                                Cmd:
                              </span>
                              <input
                                type="text"
                                value={cmd.command}
                                onChange={(e) => {
                                  const next = [
                                    ...(selectedProject.config.commands || []),
                                  ];
                                  next[idx] = {
                                    ...cmd,
                                    command: e.target.value,
                                  };
                                  updateProjectConfig(selectedProject.name, {
                                    commands: next,
                                  });
                                }}
                                className={`w-full font-mono ${INPUT_BASE}`}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <label className="flex items-center gap-1.5 text-xs text-th-text-muted cursor-pointer whitespace-nowrap">
                            <input
                              type="checkbox"
                              checked={Boolean(cmd.autoRunOnSwitch)}
                              onChange={(e) => {
                                const next = [
                                  ...(selectedProject.config.commands || []),
                                ];
                                next[idx] = {
                                  ...cmd,
                                  autoRunOnSwitch: e.target.checked,
                                };
                                updateProjectConfig(selectedProject.name, {
                                  commands: next,
                                });
                              }}
                              className="accent-th-accent"
                            />
                            <span>Run on Activate</span>
                          </label>

                          <button
                            onClick={() =>
                              handleRunCommand(selectedProject.name, cmd)
                            }
                            disabled={isAnyBusy}
                            className={`h-8 px-3 rounded text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${BTN_GREEN}`}
                          >
                            <Play className="w-3 h-3" />
                            <span>Run Now</span>
                          </button>

                          <button
                            onClick={() => {
                              const next = (
                                selectedProject.config.commands || []
                              ).filter((_, i) => i !== idx);
                              updateProjectConfig(selectedProject.name, {
                                commands: next,
                              });
                            }}
                            disabled={isAnyBusy}
                            className="p-1.5 text-th-text-muted hover:text-th-danger-border cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Add New Task Form with Working Directory Picker & Uniform Height CustomSelect */}
                <div className="pt-3 border-t border-th-border space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-th-text-main">
                      Add New Task
                    </span>

                    {selectedProject.packageJsonLocations.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="text-th-text-muted">Quick select folder:</span>
                        {selectedProject.packageJsonLocations.map((loc) => (
                          <button
                            key={loc.relDir}
                            type="button"
                            onClick={() => setNewCmdWorkingDir(loc.relDir)}
                            disabled={isAnyBusy}
                            className={`px-2 py-0.5 rounded font-mono transition cursor-pointer ${
                              newCmdWorkingDir === loc.relDir
                                ? BTN_GREEN
                                : "bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
                            }`}
                          >
                            {loc.relDir === "." ? ". (root)" : loc.relDir}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
                    <div className="lg:col-span-3">
                      <label className="block text-[11px] text-th-text-muted mb-1">
                        Task Label
                      </label>
                      <input
                        type="text"
                        value={newCmdLabel}
                        onChange={(e) => setNewCmdLabel(e.target.value)}
                        placeholder="e.g. Theme Vite Dev"
                        className={`w-full ${INPUT_BASE}`}
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[11px] text-th-text-muted mb-1">
                        Environment
                      </label>
                      <div className="flex gap-1.5">
                        <CustomSelect
                          className="flex-1 min-w-0"
                          value={newCmdTarget}
                          onChange={(val) =>
                            setNewCmdTarget(val as "container" | "host")
                          }
                          options={[
                            { value: "host", label: "Host Machine" },
                            ...(selectedProject.hasDockerCompose
                              ? [{ value: "container", label: "Docker Container" }]
                              : []),
                          ]}
                        />

                        {newCmdTarget === "container" && (
                          <CustomSelect
                            className="flex-1 min-w-0"
                            value={newCmdService}
                            onChange={(val) => setNewCmdService(val)}
                            options={selectedProject.composeServices.map((s) => ({
                              value: s,
                              label: s,
                            }))}
                          />
                        )}
                      </div>
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[11px] text-th-text-muted mb-1">
                        Working Directory (relative to project)
                      </label>
                      <input
                        type="text"
                        value={newCmdWorkingDir}
                        onChange={(e) => setNewCmdWorkingDir(e.target.value)}
                        placeholder=". or wp-content/themes/my-theme"
                        className={`w-full font-mono !text-th-highlight ${INPUT_BASE}`}
                      />
                    </div>

                    <div className="lg:col-span-3">
                      <label className="block text-[11px] text-th-text-muted mb-1">
                        Command
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newCmdCommand}
                          onChange={(e) => setNewCmdCommand(e.target.value)}
                          placeholder="npm run dev"
                          className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                        />
                        <button
                          onClick={() => {
                            if (!newCmdCommand.trim()) return;
                            const cleanDir = newCmdWorkingDir.trim() || ".";
                            const dirTag = cleanDir === "." ? "root" : cleanDir;
                            const cmd: CustomCommand = {
                              id: `cmd-${Date.now()}`,
                              label:
                                newCmdLabel.trim() ||
                                `${newCmdCommand.trim()} (${dirTag})`,
                              target: newCmdTarget,
                              service:
                                newCmdTarget === "container"
                                  ? newCmdService
                                  : undefined,
                              workingDir: cleanDir,
                              command: newCmdCommand.trim(),
                              autoRunOnSwitch: false,
                            };
                            updateProjectConfig(selectedProject.name, {
                              commands: [
                                ...(selectedProject.config.commands || []),
                                cmd,
                              ],
                            });
                            setNewCmdLabel("");
                          }}
                          disabled={isAnyBusy}
                          className={`h-8 px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${BTN_GREEN}`}
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 5: SSH Sessions (Command & Optional Password) */}
              <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-th-border pb-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-th-highlight" />
                    <h2 className="text-sm font-semibold text-white">
                      5. SSH Sessions
                    </h2>
                  </div>
                  <span className="text-xs text-th-text-muted">
                    Opens an interactive terminal and auto-fills password if provided
                  </span>
                </div>

                {/* Saved SSH Sessions List */}
                <div className="space-y-2.5">
                  {(selectedProject.config.sshSessions || []).length === 0 && (
                    <div className="text-xs text-th-text-muted">
                      No saved SSH sessions for this project yet. Add one below.
                    </div>
                  )}

                  {(selectedProject.config.sshSessions || []).map((ssh, idx) => {
                    const isPassVisible = Boolean(visibleSshPasswords[ssh.id]);
                    const testState = sshTestStatus[ssh.id];
                    return (
                      <div
                        key={ssh.id}
                        className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-2"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 min-w-0">
                            <div className="sm:col-span-3">
                              <label className="block text-[10px] text-th-text-muted mb-0.5">
                                Label (Optional)
                              </label>
                              <input
                                type="text"
                                value={ssh.label || ""}
                                onChange={(e) => {
                                  const next = [
                                    ...(selectedProject.config.sshSessions || []),
                                  ];
                                  next[idx] = { ...ssh, label: e.target.value };
                                  updateProjectConfig(selectedProject.name, {
                                    sshSessions: next,
                                  });
                                }}
                                placeholder="e.g. Production / Staging"
                                className={`w-full ${INPUT_BASE}`}
                              />
                            </div>

                            <div className="sm:col-span-5">
                              <label className="block text-[10px] text-th-text-muted mb-0.5">
                                SSH Command
                              </label>
                              <input
                                type="text"
                                value={ssh.command}
                                onChange={(e) => {
                                  const next = [
                                    ...(selectedProject.config.sshSessions || []),
                                  ];
                                  next[idx] = { ...ssh, command: e.target.value };
                                  updateProjectConfig(selectedProject.name, {
                                    sshSessions: next,
                                  });
                                }}
                                placeholder="ssh user@server.com -p 22"
                                className={`w-full font-mono !text-th-highlight ${INPUT_BASE}`}
                              />
                            </div>

                            <div className="sm:col-span-4">
                              <label className="block text-[10px] text-th-text-muted mb-0.5">
                                Password (Optional — can be empty)
                              </label>
                              <div className="relative flex items-center">
                                <input
                                  type={isPassVisible ? "text" : "password"}
                                  value={ssh.password || ""}
                                  onChange={(e) => {
                                    const next = [
                                      ...(selectedProject.config.sshSessions || []),
                                    ];
                                    next[idx] = { ...ssh, password: e.target.value };
                                    updateProjectConfig(selectedProject.name, {
                                      sshSessions: next,
                                    });
                                  }}
                                  placeholder="Leave empty for SSH key / prompt"
                                  className={`w-full pr-8 font-mono ${INPUT_BASE}`}
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setVisibleSshPasswords((prev) => ({
                                      ...prev,
                                      [ssh.id]: !prev[ssh.id],
                                    }))
                                  }
                                  title={isPassVisible ? "Hide password" : "Show password"}
                                  className="absolute right-2 text-th-text-muted hover:text-th-text-main cursor-pointer"
                                >
                                  {isPassVisible ? (
                                    <EyeOff className="w-3.5 h-3.5" />
                                  ) : (
                                    <Eye className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 lg:pt-4">
                            <button
                              type="button"
                              disabled={testState?.testing || isAnyBusy}
                              onClick={() =>
                                handleTestSsh(ssh.id, selectedProject.name, ssh)
                              }
                              className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 text-th-highlight ${
                                  testState?.testing ? "animate-spin" : ""
                                }`}
                              />
                              <span>
                                {testState?.testing ? "Testing..." : "Test"}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={isAnyBusy}
                              onClick={() => handleOpenSsh(selectedProject.name, ssh)}
                              className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${BTN_GREEN}`}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>SSH Access</span>
                            </button>

                            <button
                              type="button"
                              disabled={isAnyBusy}
                              onClick={() => {
                                const next = (
                                  selectedProject.config.sshSessions || []
                                ).filter((_, i) => i !== idx);
                                updateProjectConfig(selectedProject.name, {
                                  sshSessions: next,
                                });
                              }}
                              title="Delete SSH session"
                              className="p-1.5 text-th-text-muted hover:text-th-danger-border cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {testState?.message && (
                          <div
                            className={`text-xs font-mono px-2.5 py-1.5 rounded border ${
                              testState.ok
                                ? "bg-th-accent/15 border-th-accent text-th-highlight"
                                : "bg-th-danger-border/15 border-th-danger-border text-th-danger"
                            }`}
                          >
                            {testState.ok ? "✓ " : "✗ "}
                            {testState.message}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add / Test New SSH Session */}
                <div className="pt-3 border-t border-th-border space-y-2.5">
                  <span className="block text-xs font-semibold text-th-text-main">
                    Add SSH Session
                  </span>

                  <div className="flex flex-col lg:flex-row lg:items-end gap-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 min-w-0">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] text-th-text-muted mb-1">
                          Label (Optional)
                        </label>
                        <input
                          type="text"
                          value={newSshLabel}
                          onChange={(e) => setNewSshLabel(e.target.value)}
                          placeholder="e.g. Production"
                          className={`w-full ${INPUT_BASE}`}
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[11px] text-th-text-muted mb-1">
                          SSH Command
                        </label>
                        <input
                          type="text"
                          value={newSshCommand}
                          onChange={(e) => {
                            setNewSshCommand(e.target.value);
                            if (sshTestStatus["new"]) {
                              setSshTestStatus((prev) => {
                                const copy = { ...prev };
                                delete copy["new"];
                                return copy;
                              });
                            }
                          }}
                          placeholder="ssh user@example.com -p 22"
                          className={`w-full font-mono !text-th-highlight ${INPUT_BASE}`}
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[11px] text-th-text-muted mb-1">
                          Password (Optional — can be empty)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type={showNewSshPass ? "text" : "password"}
                            value={newSshPassword}
                            onChange={(e) => {
                              setNewSshPassword(e.target.value);
                              if (sshTestStatus["new"]) {
                                setSshTestStatus((prev) => {
                                  const copy = { ...prev };
                                  delete copy["new"];
                                  return copy;
                                });
                              }
                            }}
                            placeholder="Optional password"
                            className={`w-full pr-8 font-mono ${INPUT_BASE}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewSshPass(!showNewSshPass)}
                            title={showNewSshPass ? "Hide password" : "Show password"}
                            className="absolute right-2 text-th-text-muted hover:text-th-text-main cursor-pointer"
                          >
                            {showNewSshPass ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={sshTestStatus["new"]?.testing || isAnyBusy}
                        onClick={() =>
                          handleTestSsh("new", selectedProject.name, {
                            label: newSshLabel.trim() || undefined,
                            command: newSshCommand.trim(),
                            password: newSshPassword,
                          })
                        }
                        title="Test if this SSH command and password can connect"
                        className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-th-highlight ${
                            sshTestStatus["new"]?.testing ? "animate-spin" : ""
                          }`}
                        />
                        <span>
                          {sshTestStatus["new"]?.testing
                            ? "Testing..."
                            : "Test"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isAnyBusy}
                        onClick={() => {
                          if (!newSshCommand.trim()) return;
                          const item: SshSessionConfig = {
                            id: `ssh-${Date.now()}`,
                            label: newSshLabel.trim() || undefined,
                            command: newSshCommand.trim(),
                            password: newSshPassword,
                          };
                          updateProjectConfig(selectedProject.name, {
                            sshSessions: [
                              ...(selectedProject.config.sshSessions || []),
                              item,
                            ],
                          });
                          setNewSshLabel("");
                          setNewSshCommand("");
                          setNewSshPassword("");
                          setSshTestStatus((prev) => {
                            const copy = { ...prev };
                            delete copy["new"];
                            return copy;
                          });
                        }}
                        className={`h-8 px-3.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${BTN_GREEN}`}
                      >
                        + Add SSH
                      </button>
                    </div>
                  </div>

                  {sshTestStatus["new"]?.message && (
                    <div
                      className={`text-xs font-mono px-2.5 py-1.5 rounded border ${
                        sshTestStatus["new"].ok
                          ? "bg-th-accent/15 border-th-accent text-th-highlight"
                          : "bg-th-danger-border/15 border-th-danger-border text-th-danger"
                      }`}
                    >
                      {sshTestStatus["new"].ok ? "✓ " : "✗ "}
                      {sshTestStatus["new"].message}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
            );
          })()
        )}

        {/* COLLAPSIBLE BOTTOM TASK OUTPUT DRAWER */}
        {showLogsDrawer && (
          <div className="h-56 bg-th-bg-input border-t border-th-border flex flex-col shrink-0">
            <div className="px-4 py-1.5 bg-th-bg-panel border-b border-th-border flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-th-text-main">
                  Task & Docker Output Log
                </span>
                {processes.map((proc) => (
                  <span
                    key={proc.id}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-th-bg-card border border-th-border text-[11px]"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        proc.running ? "bg-th-highlight" : "bg-[#484f58]"
                      }`}
                    />
                    <span>
                      {proc.project}
                      {proc.workingDir && proc.workingDir !== "."
                        ? ` (${proc.workingDir})`
                        : ""}
                      : {proc.command}
                    </span>
                    {proc.running && (
                      <button
                        onClick={() => handleKillProcess(proc.id)}
                        className="text-th-danger hover:underline ml-1 cursor-pointer"
                      >
                        Stop
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={async () => {
                    await fetch(`${API_BASE}/api/logs/clear`, { method: "POST" });
                    setLogs([]);
                  }}
                  className="text-th-text-muted hover:text-white cursor-pointer"
                >
                  Clear
                </button>
                <button
                  onClick={() => setShowLogsDrawer(false)}
                  className="text-th-text-muted hover:text-white cursor-pointer"
                >
                  Hide
                </button>
              </div>
            </div>
            <div
              ref={logsContainerRef}
              className="flex-1 p-3 overflow-y-auto font-mono text-xs space-y-1"
            >
              {logs.length === 0 ? (
                <div className="text-[#484f58]">
                  No output yet. When you run WP-CLI, npm run dev/build, or start/stop Docker, live output appears here.
                </div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2">
                    <span className="text-[#484f58] shrink-0">{entry.timestamp}</span>
                    <span className="text-th-highlight shrink-0">[{entry.project}]</span>
                    <span
                      className={
                        entry.stream === "stderr"
                          ? "text-th-danger break-all"
                          : entry.stream === "system"
                          ? "text-th-highlight break-all"
                          : "text-th-text-main break-all"
                      }
                    >
                      {entry.line}
                    </span>
                  </div>
                ))
              )}
              <div ref={logsEndRef} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
