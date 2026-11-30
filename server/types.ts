import os from "node:os";
import path from "node:path";

export const DEFAULT_PROJECTS_ROOT = path.join(os.homedir(), "Projects");
export const CONFIG_DIR = path.join(os.homedir(), ".config", "orchestrator");
export const CONFIG_PATH = path.join(CONFIG_DIR, "projects.json");
export const SETTINGS_PATH = path.join(CONFIG_DIR, "settings.json");
export const AI_CACHE_PATH = path.join(CONFIG_DIR, "ai-cache.json");
export const CHROME_LOCAL_STATE = path.join(
  os.homedir(),
  ".config",
  "google-chrome",
  "Local State"
);
export const PHPSTORM_BIN = "/snap/bin/phpstorm";

export interface ThemeColors {
  bgApp: string;
  bgPanel: string;
  bgCard: string;
  bgInput: string;
  border: string;
  textMain: string;
  textMuted: string;
  accent: string;
  highlight: string;
  danger: string;
  dangerBorder: string;
}

export type IdeChoice =
  | "phpstorm"
  | "webstorm"
  | "idea"
  | "pycharm"
  | "goland"
  | "clion"
  | "rubymine"
  | "rider"
  | "rustrover"
  | "vscode"
  | "cursor"
  | "windsurf"
  | "zed"
  | "sublime"
  | "antigravity"
  | "custom";

export type BrowserChoice =
  | "chrome"
  | "brave"
  | "chromium"
  | "firefox"
  | "edge"
  | "vivaldi"
  | "opera"
  | "zen"
  | "default"
  | "none"
  | "custom";

export type TerminalChoice =
  | "auto"
  | "ptyxis"
  | "gnome-terminal"
  | "konsole"
  | "kitty"
  | "alacritty"
  | "wezterm"
  | "tilix"
  | "xfce4-terminal"
  | "xterm"
  | "custom";

export interface SavedTheme {
  id: string;
  name: string;
  colors: ThemeColors;
}

export interface DefaultStartupSettings {
  stopOthersOnSwitch: boolean;
  startDockerOnSwitch: boolean;
  openIdeOnSwitch: boolean;
  openBrowserOnSwitch: boolean;
}

export interface AiSettings {
  geminiApiKey?: string;
  geminiModel?: string;
}

export interface AppSettings {
  projectsRoot: string;
  ide?: IdeChoice;
  ideCustomCommand?: string;
  browser?: BrowserChoice;
  browserCustomCommand?: string;
  terminal?: TerminalChoice;
  terminalCustomCommand?: string;
  defaultStartup?: DefaultStartupSettings;
  ai?: AiSettings;
  theme?: Partial<ThemeColors>;
  savedThemes?: SavedTheme[];
}

export interface CustomCommand {
  id: string;
  label: string;
  target: "container" | "host";
  service?: string;
  /** Relative folder inside project (e.g. "." or "wp-content/themes/my-theme") */
  workingDir?: string;
  command: string;
  autoRunOnSwitch?: boolean;
}

export interface ProjectAiRecommendedCommand {
  label: string;
  target: "container" | "host";
  service?: string;
  workingDir: string;
  command: string;
  autoRunOnSwitch: boolean;
  reason?: string;
}

export interface ProjectAiAnalysis {
  analyzedAt: number;
  model: string;
  projectType: string;
  summary: string;
  techStack: string[];
  usageSteps: string[];
  openRecommendations: string[];
  closeRecommendations: string[];
  recommendedConfig: {
    needsBrowser: boolean;
    browser?: BrowserChoice | "default";
    ide?: IdeChoice | "default";
    urls?: string[];
    startDockerOnSwitch?: boolean;
    stopOthersOnSwitch?: boolean;
    openPhpStormOnSwitch?: boolean;
    openChromeOnSwitch?: boolean;
    commands?: ProjectAiRecommendedCommand[];
  };
}

export interface SshSessionConfig {
  id: string;
  label?: string;
  /** Full SSH command or host (e.g. "ssh root@1.2.3.4 -p 22") */
  command: string;
  /** Optional SSH password (can be empty string or omitted) */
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
  relDir: string; // "." or "wp-content/themes/foo"
  scripts: Record<string, string>;
}

export interface ProjectInfo {
  name: string;
  path: string;
  gitRemote: string | null;
  hasDockerCompose: boolean;
  composeFile: string | null;
  composeServices: string[];
  packageJsonLocations: PackageJsonLocation[];
  detectedUrls: string[];
  runningContainers: RunningContainer[];
  isRunning: boolean;
  isPhpStormOpen: boolean;
  config: ProjectConfig;
  aiAnalysis: ProjectAiAnalysis | null;
}

export interface ChromeProfile {
  directory: string;
  name: string;
  userName: string;
}

export interface LogEntry {
  id: number;
  timestamp: string;
  project: string;
  stream: "stdout" | "stderr" | "system";
  line: string;
}

export interface ActiveProcessInfo {
  id: string;
  project: string;
  label: string;
  command: string;
  workingDir: string;
  pid?: number;
  running: boolean;
}
