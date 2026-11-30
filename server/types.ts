import os from "node:os";
import path from "node:path";

export const DEFAULT_PROJECTS_ROOT = path.join(os.homedir(), "Projects");
export const CONFIG_DIR = path.join(os.homedir(), ".config", "orchestrator");
export const CONFIG_PATH = path.join(CONFIG_DIR, "projects.json");
export const SETTINGS_PATH = path.join(CONFIG_DIR, "settings.json");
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

export interface AppSettings {
  projectsRoot: string;
  ide?: IdeChoice;
  ideCustomCommand?: string;
  browser?: BrowserChoice;
  browserCustomCommand?: string;
  terminal?: TerminalChoice;
  terminalCustomCommand?: string;
  defaultStartup?: DefaultStartupSettings;
  theme?: Partial<ThemeColors>;
  savedThemes?: SavedTheme[];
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
  /** Optional local server start command for non-Docker or hybrid projects (e.g. "npm run dev") */
  serverCommand?: string;
  stopOthersOnSwitch?: boolean;
  startDockerOnSwitch?: boolean;
  openPhpStormOnSwitch?: boolean;
  openChromeOnSwitch?: boolean;
  chromeProfile?: string;
  urls?: string[];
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

export interface RunningServer {
  pid: number;
  name: string;
  port?: number;
  command: string;
  managed: boolean;
  processId?: string;
}

export interface ProjectInfo {
  name: string;
  path: string;
  gitRemote: string | null;
  hasDockerCompose: boolean;
  composeFile: string | null;
  composeServices: string[];
  detectedUrls: string[];
  detectedServerCommand: string;
  isSelfApp?: boolean;
  runningContainers: RunningContainer[];
  runningServers: RunningServer[];
  isRunning: boolean;
  config: ProjectConfig;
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
