export interface CustomCommand {
  id: string;
  label: string;
  target: "container" | "host";
  service?: string;
  workingDir?: string;
  command: string;
  autoRunOnSwitch?: boolean;
}

export interface SshSessionConfig {
  id: string;
  label?: string;
  command: string;
  password?: string;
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
  packageJsonLocations: PackageJsonLocation[];
  detectedUrls: string[];
  runningContainers: RunningContainer[];
  isRunning: boolean;
  isPhpStormOpen: boolean;
  config: ProjectConfig;
  aiAnalysis?: ProjectAiAnalysis | null;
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

export type ConfirmAction =
  | { type: "stop-one"; project: ProjectInfo }
  | { type: "stop-all"; projectNames: string[] };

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

export interface IdeOptionInfo {
  value: IdeChoice;
  label: string;
  shortLabel: string;
  cmdHint: string;
}

export interface BrowserOptionInfo {
  value: BrowserChoice;
  label: string;
  shortLabel: string;
  supportsProfiles: boolean;
}
