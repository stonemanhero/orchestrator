import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import https from "node:https";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import type { IncomingMessage, ServerResponse } from "node:http";

const execFileAsync = promisify(execFile);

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
export const PHPSTORM_BIN = path.join(
  os.homedir(),
  ".local",
  "share",
  "JetBrains",
  "Toolbox",
  "scripts",
  "phpstorm"
);

export interface ThemeColors {
  highlight?: string;
  accent?: string;
  bgApp?: string;
  bgPanel?: string;
  bgCard?: string;
  bgInput?: string;
  border?: string;
  textMain?: string;
  textMuted?: string;
  danger?: string;
  dangerBorder?: string;
}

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

export interface AppSettings {
  projectsRoot: string;
  ide?: IdeChoice;
  ideCustomCommand?: string;
  browser?: BrowserChoice;
  browserCustomCommand?: string;
  terminal?: TerminalChoice;
  terminalCustomCommand?: string;
  defaultStartup?: DefaultStartupSettings;
  theme?: ThemeColors;
  savedThemes?: SavedTheme[];
}

export interface CustomCommand {
  id: string;
  label: string;
  target: "container" | "host";
  service?: string;
  workingDir?: string; // relative path from project root (e.g. "." or "wp-content/themes/certa")
  command: string;
  autoRunOnSwitch?: boolean;
}

export interface SshSessionConfig {
  id: string;
  label?: string;
  command: string; // e.g. "ssh user@1.2.3.4 -p 22"
  password?: string; // optional, can be empty
}

export interface ProjectConfig {
  favorite?: boolean;
  notes?: string;
  ide?: IdeChoice;
  ideCustomCommand?: string;
  browser?: BrowserChoice;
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
  relDir: string; // e.g. "." or "wp-content/themes/certa"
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

class OrchestratorState {
  logs: LogEntry[] = [];
  processes: Map<
    string,
    {
      info: ActiveProcessInfo;
      kill: () => void;
    }
  > = new Map();

  addLog(project: string, source: string, line: string, stream: "stdout" | "stderr" | "system" = "stdout") {
    const clean = line.replace(/\r$/, "");
    if (!clean.trim() && stream !== "system") return;
    const entry: LogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString(),
      project,
      source,
      line: clean,
      stream,
    };
    this.logs.push(entry);
    if (this.logs.length > 1500) {
      this.logs.splice(0, this.logs.length - 1500);
    }
  }
}

export const state = new OrchestratorState();

export function loadSettings(): AppSettings {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf-8"));
      return {
        projectsRoot:
          parsed.projectsRoot && typeof parsed.projectsRoot === "string"
            ? parsed.projectsRoot
            : DEFAULT_PROJECTS_ROOT,
        ide: typeof parsed.ide === "string" ? (parsed.ide as IdeChoice) : "phpstorm",
        ideCustomCommand:
          typeof parsed.ideCustomCommand === "string" ? parsed.ideCustomCommand : "",
        browser:
          typeof parsed.browser === "string" ? (parsed.browser as BrowserChoice) : "chrome",
        browserCustomCommand:
          typeof parsed.browserCustomCommand === "string" ? parsed.browserCustomCommand : "",
        terminal:
          typeof parsed.terminal === "string" ? (parsed.terminal as TerminalChoice) : "auto",
        terminalCustomCommand:
          typeof parsed.terminalCustomCommand === "string" ? parsed.terminalCustomCommand : "",
        defaultStartup:
          parsed.defaultStartup && typeof parsed.defaultStartup === "object"
            ? parsed.defaultStartup
            : {
                stopOthersOnSwitch: true,
                startDockerOnSwitch: true,
                openIdeOnSwitch: true,
                openBrowserOnSwitch: true,
              },
        theme: parsed.theme && typeof parsed.theme === "object" ? parsed.theme : undefined,
        savedThemes: Array.isArray(parsed.savedThemes) ? parsed.savedThemes : [],
      };
    }
  } catch (e) {
    console.error("Failed to load settings:", e);
  }
  return {
    projectsRoot: DEFAULT_PROJECTS_ROOT,
    ide: "phpstorm",
    ideCustomCommand: "",
    browser: "chrome",
    browserCustomCommand: "",
    terminal: "auto",
    terminalCustomCommand: "",
    defaultStartup: {
      stopOthersOnSwitch: true,
      startDockerOnSwitch: true,
      openIdeOnSwitch: true,
      openBrowserOnSwitch: true,
    },
    savedThemes: [],
  };
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  const next: AppSettings = {
    ...current,
    ...(patch.projectsRoot !== undefined ? { projectsRoot: patch.projectsRoot } : {}),
    ...(patch.ide !== undefined ? { ide: patch.ide } : {}),
    ...(patch.ideCustomCommand !== undefined
      ? { ideCustomCommand: patch.ideCustomCommand }
      : {}),
    ...(patch.browser !== undefined ? { browser: patch.browser } : {}),
    ...(patch.browserCustomCommand !== undefined
      ? { browserCustomCommand: patch.browserCustomCommand }
      : {}),
    ...(patch.terminal !== undefined ? { terminal: patch.terminal } : {}),
    ...(patch.terminalCustomCommand !== undefined
      ? { terminalCustomCommand: patch.terminalCustomCommand }
      : {}),
    ...(patch.defaultStartup !== undefined
      ? { defaultStartup: { ...current.defaultStartup, ...patch.defaultStartup } }
      : {}),
    ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
    ...(patch.savedThemes !== undefined ? { savedThemes: patch.savedThemes } : {}),
  };
  if (next.projectsRoot.startsWith("~")) {
    next.projectsRoot = path.join(os.homedir(), next.projectsRoot.slice(1));
  }
  next.projectsRoot = path.resolve(next.projectsRoot);

  if (!fs.existsSync(next.projectsRoot) || !fs.statSync(next.projectsRoot).isDirectory()) {
    throw new Error(`Directory does not exist: ${next.projectsRoot}`);
  }

  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2), "utf-8");
  return next;
}

export function getProjectsRoot(): string {
  return loadSettings().projectsRoot;
}

export function loadSavedConfigs(): Record<string, ProjectConfig> {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
    }
  } catch (e) {
    console.error("Failed to load config:", e);
  }
  return {};
}

export function saveProjectConfig(projectName: string, config: ProjectConfig): Record<string, ProjectConfig> {
  const all = loadSavedConfigs();
  all[projectName] = { ...(all[projectName] || {}), ...config };
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(all, null, 2), "utf-8");
  return all;
}

const recentPhpStormLaunches = new Map<string, number>();

export function markPhpStormLaunching(projectPath: string) {
  recentPhpStormLaunches.set(path.resolve(projectPath), Date.now());
}

let cachedIdeaLogState: {
  logPath: string;
  mtimeMs: number;
  size: number;
  xmlMtimeMs: number;
  openPaths: string[];
} | null = null;

/**
 * Detects which project paths are currently open in PhpStorm on Linux:
 * 1. Verifies the main PhpStorm IDE process is actually running (ignoring stale stdioMcpServer / helper processes).
 * 2. Reads ~/.config/JetBrains/PhpStorm<version>/options/recentProjects.xml for entries with opened="true".
 * 3. Replays live project open/close events from the tail of ~/.cache/JetBrains/PhpStorm<version>/log/idea.log
 *    (cached by file mtime & size so we never re-parse a 5+ MB log file unless it changed).
 */
export function getOpenPhpStormProjectPaths(): Set<string> {
  const settings = loadSettings();
  const ide = settings.ide || "phpstorm";

  const jetbrainsPrefixMap: Record<string, { bin: string; prefix: string }> = {
    phpstorm: { bin: "phpstorm", prefix: "PhpStorm" },
    goland: { bin: "goland", prefix: "GoLand" },
    clion: { bin: "clion", prefix: "CLion" },
    webstorm: { bin: "webstorm", prefix: "WebStorm" },
    intellij: { bin: "idea", prefix: "IntelliJIdea" },
    pycharm: { bin: "pycharm", prefix: "PyCharm" },
  };

  const jbInfo = jetbrainsPrefixMap[ide];
  const targetBin = jbInfo
    ? jbInfo.bin
    : ide === "vscode"
    ? "code"
    : ide === "subl"
    ? "subl"
    : ide;

  const cliOpenPaths = new Set<string>();
  const mainIdePids = new Set<string>();

  try {
    const procEntries = fs.readdirSync("/proc", { withFileTypes: true });
    for (const entry of procEntries) {
      if (!entry.isDirectory() || !/^\d+$/.test(entry.name)) continue;
      const pidDir = path.join("/proc", entry.name);
      try {
        const rawCmdline = fs.readFileSync(path.join(pidDir, "cmdline"), "utf-8");
        const args = rawCmdline.split("\0").filter(Boolean);
        if (args.length === 0) continue;

        const exe = args[0].toLowerCase();
        const fullCmd = args.join(" ").toLowerCase();

        const isTargetExe = jbInfo
          ? exe.endsWith(`/bin/${targetBin}`) ||
            exe.endsWith(`/${targetBin}64.vmoptions`) ||
            exe === targetBin
          : exe.endsWith(`/${targetBin}`) || exe === targetBin;

        if (
          isTargetExe &&
          !fullCmd.includes("stdiomcpserver") &&
          !fullCmd.includes("fsnotifier") &&
          !fullCmd.includes("--type=")
        ) {
          mainIdePids.add(entry.name);
          for (let i = 1; i < args.length; i++) {
            const arg = args[i];
            if (!arg.startsWith("-") && arg.startsWith("/")) {
              cliOpenPaths.add(path.resolve(arg));
            }
          }
        }
      } catch {
        // process may have exited
      }
    }
  } catch {
    // ignore
  }

  // If the main IDE is not running at all, no projects are open
  if (mainIdePids.size === 0) {
    recentPhpStormLaunches.clear();
    cachedIdeaLogState = null;
    return new Set<string>();
  }

  if (!jbInfo) {
    const now = Date.now();
    for (const [launchedPath, ts] of recentPhpStormLaunches.entries()) {
      if (now - ts < 12000) {
        cliOpenPaths.add(launchedPath);
      } else {
        recentPhpStormLaunches.delete(launchedPath);
      }
    }
    return cliOpenPaths;
  }

  let latestDir: string | undefined;
  let xmlPath = "";
  let xmlMtimeMs = 0;

  try {
    const jbBase = path.join(os.homedir(), ".config", "JetBrains");
    if (fs.existsSync(jbBase)) {
      const dirs = fs
        .readdirSync(jbBase)
        .filter((d) => d.startsWith(jbInfo.prefix))
        .sort()
        .reverse();
      latestDir = dirs[0];
      if (latestDir) {
        xmlPath = path.join(jbBase, latestDir, "options", "recentProjects.xml");
        if (fs.existsSync(xmlPath)) {
          xmlMtimeMs = fs.statSync(xmlPath).mtimeMs;
        }
      }
    }
  } catch {
    // ignore
  }

  let logPath = "";
  let logMtimeMs = 0;
  let logSize = 0;

  try {
    const cacheBase = path.join(os.homedir(), ".cache", "JetBrains");
    const cacheDir =
      latestDir && fs.existsSync(path.join(cacheBase, latestDir))
        ? latestDir
        : fs.existsSync(cacheBase)
        ? fs
            .readdirSync(cacheBase)
            .filter((d) => d.startsWith(jbInfo.prefix))
            .sort()
            .reverse()[0]
        : undefined;

    if (cacheDir) {
      logPath = path.join(cacheBase, cacheDir, "log", "idea.log");
      if (fs.existsSync(logPath)) {
        const st = fs.statSync(logPath);
        logMtimeMs = st.mtimeMs;
        logSize = st.size;
      }
    }
  } catch {
    // ignore
  }

  let openPaths: Set<string>;

  if (
    cachedIdeaLogState &&
    cachedIdeaLogState.logPath === logPath &&
    cachedIdeaLogState.mtimeMs === logMtimeMs &&
    cachedIdeaLogState.size === logSize &&
    cachedIdeaLogState.xmlMtimeMs === xmlMtimeMs
  ) {
    openPaths = new Set<string>([...cachedIdeaLogState.openPaths, ...cliOpenPaths]);
  } else {
    openPaths = new Set<string>(cliOpenPaths);

    // 1. Parse recentProjects.xml for opened="true"
    try {
      if (xmlPath && xmlMtimeMs > 0) {
        const xml = fs.readFileSync(xmlPath, "utf-8");
        const entryRegex =
          /<entry\s+key="([^"]+)">[\s\S]*?<RecentProjectMetaInfo([^>]*)>/g;
        let match;
        while ((match = entryRegex.exec(xml)) !== null) {
          const rawKey = match[1];
          const attrs = match[2];
          if (attrs.includes('opened="true"')) {
            const resolved = rawKey.replace("$USER_HOME$", os.homedir());
            openPaths.add(path.resolve(resolved));
          }
        }
      }
    } catch {
      // ignore
    }

    // 2. Parse only the last 512 KB of idea.log instead of the entire multi-megabyte file
    try {
      if (logPath && logSize > 0) {
        const MAX_TAIL_BYTES = 512 * 1024;
        const readSize = Math.min(logSize, MAX_TAIL_BYTES);
        const startOffset = Math.max(0, logSize - readSize);
        const fd = fs.openSync(logPath, "r");
        let logContent = "";
        try {
          const buf = Buffer.allocUnsafe(readSize);
          fs.readSync(fd, buf, 0, readSize, startOffset);
          logContent = buf.toString("utf-8");
        } finally {
          fs.closeSync(fd);
        }

        const nameToPath = new Map<string, string>();
        for (const p of openPaths) {
          nameToPath.set(path.basename(p), p);
        }

        for (const line of logContent.split("\n")) {
          if (line.includes("IDE STARTED") || line.includes("IDE SHUTDOWN")) {
            continue;
          }

          const storeMatch = line.match(
            /Project\(name=([^,\s)]+)[^)]*componentStore=([^)\s]+)\)/
          );
          if (storeMatch) {
            const projName = storeMatch[1].trim();
            const projPath = path.resolve(storeMatch[2].trim());
            nameToPath.set(projName, projPath);
            if (line.includes("ProjectFrameHelper")) {
              openPaths.add(projPath);
            }
          }

          const addRootMatch = line.match(
            /Add project root (\/[^\s]+) to project ([^\s(]+)/
          );
          if (addRootMatch) {
            const projPath = path.resolve(addRootMatch[1].trim());
            const projName = addRootMatch[2].trim();
            nameToPath.set(projName, projPath);
            openPaths.add(projPath);
          }

          const closedPathMatch = line.match(
            /reason=project_closed,\s*project=([^,\s]+),\s*path=(\/[^\s]+)/
          );
          if (closedPathMatch) {
            const projPath = path.resolve(closedPathMatch[2].trim());
            openPaths.delete(projPath);
            recentPhpStormLaunches.delete(projPath);
          }

          const disposedMatch = line.match(
            /Project ([^\s]+) is removed from the list of initializing and open projects/
          );
          if (disposedMatch) {
            const projName = disposedMatch[1].trim();
            const mapped = nameToPath.get(projName);
            if (mapped) {
              openPaths.delete(mapped);
              recentPhpStormLaunches.delete(mapped);
            }
          }
        }
      }
    } catch {
      // ignore
    }

    cachedIdeaLogState = {
      logPath,
      mtimeMs: logMtimeMs,
      size: logSize,
      xmlMtimeMs,
      openPaths: Array.from(openPaths),
    };
  }

  // 3. Include any project launched via Orchestrator within the last 12 seconds while PhpStorm window initializes
  const now = Date.now();
  for (const [launchedPath, ts] of recentPhpStormLaunches.entries()) {
    if (now - ts < 12000) {
      openPaths.add(launchedPath);
    } else {
      recentPhpStormLaunches.delete(launchedPath);
    }
  }

  return openPaths;
}

export function getChromeProfiles(): ChromeProfile[] {
  const settings = loadSettings();
  const browser = settings.browser || "chrome";
  const profiles: ChromeProfile[] = [];

  const browserStateMap: Record<string, string[]> = {
    chrome: [
      CHROME_LOCAL_STATE,
      path.join(os.homedir(), ".config", "google-chrome-beta", "Local State"),
    ],
    chromium: [
      path.join(os.homedir(), ".config", "chromium", "Local State"),
      path.join(os.homedir(), "snap", "chromium", "common", "chromium", "Local State"),
    ],
    brave: [
      path.join(os.homedir(), ".config", "BraveSoftware", "Brave-Browser", "Local State"),
      path.join(
        os.homedir(),
        "snap",
        "brave",
        "current",
        ".config",
        "BraveSoftware",
        "Brave-Browser",
        "Local State"
      ),
    ],
    vivaldi: [path.join(os.homedir(), ".config", "vivaldi", "Local State")],
    edge: [path.join(os.homedir(), ".config", "microsoft-edge", "Local State")],
  };

  const candidateStates = [
    ...(browserStateMap[browser] || []),
    CHROME_LOCAL_STATE,
    path.join(os.homedir(), ".config", "google-chrome-beta", "Local State"),
    path.join(os.homedir(), ".config", "chromium", "Local State"),
    path.join(os.homedir(), "snap", "chromium", "common", "chromium", "Local State"),
    path.join(os.homedir(), ".config", "BraveSoftware", "Brave-Browser", "Local State"),
  ];
  try {
    const stateFile = candidateStates.find((p) => fs.existsSync(p));
    if (stateFile) {
      const raw = JSON.parse(fs.readFileSync(stateFile, "utf-8"));
      const cache = raw?.profile?.info_cache || {};
      for (const [dir, info] of Object.entries<any>(cache)) {
        profiles.push({
          directory: dir,
          name: info?.name || dir,
          userName: info?.user_name || "",
        });
      }
    }
  } catch (e) {
    console.error("Error reading browser profiles:", e);
  }
  if (profiles.length === 0) {
    profiles.push({ directory: "Default", name: "Default", userName: "" });
  }
  return profiles;
}

function parseEnvFile(envPath: string): Record<string, string> {
  const res: Record<string, string> = {};
  try {
    if (!fs.existsSync(envPath)) return res;
    const content = fs.readFileSync(envPath, "utf-8");
    for (const rawLine of content.split("\n")) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx > 0) {
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        res[key] = val;
      }
    }
  } catch {
    // ignore
  }
  return res;
}

function parseComposeServices(composePath: string): string[] {
  const services: string[] = [];
  try {
    const content = fs.readFileSync(composePath, "utf-8");
    const lines = content.split("\n");
    let inServices = false;
    let serviceIndent: number | null = null;

    for (const rawLine of lines) {
      if (!rawLine.trim() || rawLine.trim().startsWith("#")) continue;
      const indent = rawLine.search(/\S/);
      const trimmed = rawLine.trim();

      if (indent === 0) {
        if (trimmed.startsWith("services:")) {
          inServices = true;
          serviceIndent = null;
          continue;
        } else {
          inServices = false;
        }
      } else if (inServices) {
        if (serviceIndent === null && trimmed.endsWith(":")) {
          serviceIndent = indent;
        }
        if (indent === serviceIndent && /^[a-zA-Z0-9._-]+:\s*(#.*)?$/.test(trimmed)) {
          const svcName = trimmed.split(":")[0].trim();
          services.push(svcName);
        }
      }
    }
  } catch {
    // ignore
  }
  return services;
}

/**
 * Finds package.json in root, wp-content/themes/*, wp-content/plugins/*, apps/*, packages/*, Modules/*
 */
function findPackageJsonLocations(projectPath: string): PackageJsonLocation[] {
  const locations: PackageJsonLocation[] = [];

  const readPkg = (relDir: string) => {
    const full = relDir === "." ? path.join(projectPath, "package.json") : path.join(projectPath, relDir, "package.json");
    try {
      if (fs.existsSync(full)) {
        const pkg = JSON.parse(fs.readFileSync(full, "utf-8"));
        locations.push({
          relDir,
          scripts: pkg.scripts || {},
        });
      }
    } catch {
      // ignore
    }
  };

  readPkg(".");

  const parentDirs = [
    "wp-content/themes",
    "wp-content/plugins",
    "src/wp-content/themes",
    "public/wp-content/themes",
    "apps",
    "packages",
    "Modules",
    "frontend",
    "client",
  ];

  for (const parentRel of parentDirs) {
    const fullParent = path.join(projectPath, parentRel);
    try {
      if (!fs.existsSync(fullParent) || !fs.statSync(fullParent).isDirectory()) continue;
      if (fs.existsSync(path.join(fullParent, "package.json"))) {
        readPkg(parentRel);
      }
      const children = fs.readdirSync(fullParent, { withFileTypes: true });
      for (const child of children) {
        if (child.isDirectory() && !child.name.startsWith(".")) {
          readPkg(path.join(parentRel, child.name));
        }
      }
    } catch {
      // ignore
    }
  }

  return locations;
}

function detectUrlsForProject(projectName: string, projectPath: string, env: Record<string, string>, composeContent: string): string[] {
  const urls = new Set<string>();

  if (env.APP_URL && env.APP_URL.startsWith("http")) {
    urls.add(env.APP_URL);
  }
  if (env.WP_SITEURL && env.WP_SITEURL.startsWith("http")) {
    urls.add(env.WP_SITEURL);
  }
  if (env.WP_PORT_HOST) {
    const port = env.WP_PORT_HOST;
    urls.add(port === "80" ? "http://localhost" : `http://localhost:${port}`);
  }
  if (env.HTTP_PORT) {
    urls.add(`http://localhost:${env.HTTP_PORT}`);
  }
  if (env.APP_PORT && env.APP_PORT !== "80") {
    urls.add(`http://localhost:${env.APP_PORT}`);
  }
  if (env.PMA_PORT_HOST) {
    urls.add(`http://localhost:${env.PMA_PORT_HOST}`);
  }
  if (env.FORWARD_PHPMYADMIN_PORT) {
    urls.add(`http://localhost:${env.FORWARD_PHPMYADMIN_PORT}`);
  }

  const portRegex = /["']?(\d{2,5}):80["']?/g;
  let match;
  while ((match = portRegex.exec(composeContent)) !== null) {
    const hostPort = match[1];
    urls.add(hostPort === "80" ? "http://localhost" : `http://localhost:${hostPort}`);
  }

  try {
    const hosts = fs.readFileSync("/etc/hosts", "utf-8");
    const cleanName = projectName.toLowerCase().replace(/[^a-z0-9-]/g, "");
    const hostMatches = hosts.match(new RegExp(`\\b([a-z0-9-]+\\.local)\\b`, "gi")) || [];
    for (const h of hostMatches) {
      const prefix = h.replace(/\.local$/i, "").toLowerCase();
      if (prefix === cleanName || (cleanName.length >= 4 && prefix.includes(cleanName))) {
        urls.add(`http://${h}`);
      }
    }
  } catch {
    // ignore
  }

  if (urls.size === 0 && composeContent) {
    urls.add("http://localhost");
  }

  return Array.from(urls);
}

export async function getRunningContainers(): Promise<RunningContainer[]> {
  try {
    const format =
      "{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}\t{{.Label \"com.docker.compose.project\"}}\t{{.Label \"com.docker.compose.service\"}}\t{{.Label \"com.docker.compose.project.working_dir\"}}";
    const { stdout } = await execFileAsync("docker", ["ps", "--format", format]);
    const list: RunningContainer[] = [];
    for (const line of stdout.split("\n")) {
      if (!line.trim()) continue;
      const [id, name, image, status, ports, composeProject, composeService, workingDir] =
        line.split("\t");
      list.push({
        id: id || "",
        name: name || "",
        image: image || "",
        status: status || "",
        ports: ports || "",
        composeProject: composeProject || "",
        composeService: composeService || "",
        workingDir: workingDir || "",
      });
    }
    return list;
  } catch (e) {
    console.error("Failed to list running docker containers:", e);
    return [];
  }
}

function buildDefaultConfig(
  name: string,
  hasDockerCompose: boolean,
  composeServices: string[],
  packageJsonLocations: PackageJsonLocation[],
  detectedUrls: string[],
  existing?: ProjectConfig
): ProjectConfig {
  const defaultCommands: CustomCommand[] = [];

  const primaryService =
    composeServices.find((s) =>
      ["laravel.test", "app", "wordpress", "web", "node", "frontend"].includes(s)
    ) ||
    composeServices.find(
      (s) =>
        !["db", "mysql", "mariadb", "postgres", "redis", "phpmyadmin", "mailhog", "wpcli"].includes(
          s
        )
    ) ||
    composeServices[0];

  for (const loc of packageJsonLocations) {
    const dirLabel = loc.relDir === "." ? "root" : loc.relDir;
    const scripts = loc.scripts;

    for (const scriptName of ["dev", "watch", "build"]) {
      if (!scripts[scriptName]) continue;
      defaultCommands.push({
        id: `npm-${scriptName}-host-${loc.relDir.replace(/[^a-z0-9]/gi, "-")}`,
        label: `npm run ${scriptName} (${dirLabel})`,
        target: "host",
        workingDir: loc.relDir,
        command: `npm run ${scriptName}`,
        autoRunOnSwitch: false,
      });

      if (
        hasDockerCompose &&
        primaryService &&
        loc.relDir === "." &&
        (primaryService.includes("laravel") ||
          primaryService === "app" ||
          primaryService.includes("local"))
      ) {
        defaultCommands.push({
          id: `npm-${scriptName}-container`,
          label: `Container (${primaryService}): npm run ${scriptName}`,
          target: "container",
          service: primaryService,
          workingDir: ".",
          command: `npm run ${scriptName}`,
          autoRunOnSwitch: false,
        });
      }
    }
  }

  const settings = loadSettings();
  const defStart = settings.defaultStartup || {};

  return {
    favorite: existing?.favorite ?? false,
    notes: existing?.notes ?? "",
    ide: existing?.ide,
    ideCustomCommand: existing?.ideCustomCommand ?? "",
    browser: existing?.browser,
    browserCustomCommand: existing?.browserCustomCommand ?? "",
    stopOthersOnSwitch:
      existing?.stopOthersOnSwitch ?? defStart.stopOthersOnSwitch ?? true,
    startDockerOnSwitch:
      existing?.startDockerOnSwitch ??
      (defStart.startDockerOnSwitch !== false && hasDockerCompose),
    openPhpStormOnSwitch:
      existing?.openPhpStormOnSwitch ?? defStart.openIdeOnSwitch ?? true,
    openChromeOnSwitch:
      existing?.openChromeOnSwitch ??
      (defStart.openBrowserOnSwitch !== false && detectedUrls.length > 0),
    chromeProfile: existing?.chromeProfile ?? "Default",
    urls: existing?.urls ?? detectedUrls,
    commands:
      existing?.commands && existing.commands.length > 0
        ? existing.commands
        : defaultCommands,
    sshSessions: existing?.sshSessions ?? [],
    lastOpenedAt: existing?.lastOpenedAt ?? 0,
  };
}

function detectGitRemote(projectPath: string): string | null {
  try {
    const gitConfigPath = path.join(projectPath, ".git", "config");
    if (!fs.existsSync(gitConfigPath)) return null;
    const content = fs.readFileSync(gitConfigPath, "utf-8");
    const match = content.match(/^\s*url\s*=\s*(.+)$/m);
    if (!match) return null;
    return match[1].trim();
  } catch {
    return null;
  }
}

interface CachedProjectStaticMeta {
  mtimeMs: number;
  gitRemote: string | null;
  composeFile: string | null;
  hasDockerCompose: boolean;
  composeServices: string[];
  hasPhpStorm: boolean;
  packageJsonLocations: PackageJsonLocation[];
  hasPackageJson: boolean;
  npmScripts: Record<string, string>;
  envVars: Record<string, string>;
  detectedUrls: string[];
}

const staticProjectCache = new Map<string, CachedProjectStaticMeta>();

export function invalidateProjectStaticCache() {
  staticProjectCache.clear();
  cachedIdeaLogState = null;
}

export async function scanProjects(forceRefresh = false): Promise<ProjectInfo[]> {
  if (forceRefresh) {
    invalidateProjectStaticCache();
  }

  const projectsRoot = getProjectsRoot();
  const savedConfigs = loadSavedConfigs();
  const runningContainers = await getRunningContainers();
  const openPhpStormPaths = getOpenPhpStormProjectPaths();

  if (!fs.existsSync(projectsRoot)) {
    return [];
  }

  const entries = fs.readdirSync(projectsRoot, { withFileTypes: true });
  const projects: ProjectInfo[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const projectPath = path.join(projectsRoot, entry.name);
    const resolvedProjectPath = path.resolve(projectPath);

    let dirMtimeMs = 0;
    try {
      dirMtimeMs = fs.statSync(projectPath).mtimeMs;
    } catch {
      continue;
    }

    let meta = staticProjectCache.get(resolvedProjectPath);
    if (!meta || meta.mtimeMs !== dirMtimeMs) {
      const gitRemote = detectGitRemote(projectPath);

      const composeCandidates = [
        "docker-compose.yml",
        "docker-compose.yaml",
        "compose.yaml",
        "compose.yml",
      ];
      let composeFile: string | null = null;
      for (const candidate of composeCandidates) {
        if (fs.existsSync(path.join(projectPath, candidate))) {
          composeFile = candidate;
          break;
        }
      }

      const hasDockerCompose = composeFile !== null;
      const composePath = composeFile ? path.join(projectPath, composeFile) : null;
      const composeServices = composePath ? parseComposeServices(composePath) : [];
      const composeContent = composePath ? fs.readFileSync(composePath, "utf-8") : "";
      const hasPhpStorm = fs.existsSync(path.join(projectPath, ".idea"));
      const packageJsonLocations = findPackageJsonLocations(projectPath);
      const hasPackageJson = packageJsonLocations.length > 0;
      const npmScripts = packageJsonLocations[0]?.scripts || {};
      const envVars = parseEnvFile(path.join(projectPath, ".env"));
      const detectedUrls = detectUrlsForProject(entry.name, projectPath, envVars, composeContent);

      meta = {
        mtimeMs: dirMtimeMs,
        gitRemote,
        composeFile,
        hasDockerCompose,
        composeServices,
        hasPhpStorm,
        packageJsonLocations,
        hasPackageJson,
        npmScripts,
        envVars,
        detectedUrls,
      };
      staticProjectCache.set(resolvedProjectPath, meta);
    }

    const isPhpStormOpen =
      openPhpStormPaths.has(resolvedProjectPath) ||
      Array.from(openPhpStormPaths).some((p) => p.startsWith(resolvedProjectPath + path.sep));

    const projectContainers = runningContainers.filter((c) => {
      if (c.workingDir && path.resolve(c.workingDir) === resolvedProjectPath) {
        return true;
      }
      if (c.composeProject && c.composeProject.toLowerCase() === entry.name.toLowerCase()) {
        return true;
      }
      if (meta!.envVars.PROJECT_NAME && c.name.startsWith(`${meta!.envVars.PROJECT_NAME}_`)) {
        return true;
      }
      return false;
    });

    const config = buildDefaultConfig(
      entry.name,
      meta.hasDockerCompose,
      meta.composeServices,
      meta.packageJsonLocations,
      meta.detectedUrls,
      savedConfigs[entry.name]
    );

    projects.push({
      name: entry.name,
      path: projectPath,
      gitRemote: meta.gitRemote,
      hasDockerCompose: meta.hasDockerCompose,
      composeFile: meta.composeFile,
      composeServices: meta.composeServices,
      hasPhpStorm: meta.hasPhpStorm,
      isPhpStormOpen,
      hasPackageJson: meta.hasPackageJson,
      npmScripts: meta.npmScripts,
      packageJsonLocations: meta.packageJsonLocations,
      detectedUrls: meta.detectedUrls,
      detectedEnvProjectName: meta.envVars.PROJECT_NAME || null,
      runningContainers: projectContainers,
      isRunning: projectContainers.length > 0,
      config,
    });
  }

  projects.sort((a, b) => {
    if (a.isRunning !== b.isRunning) return a.isRunning ? -1 : 1;
    if (Boolean(a.config.favorite) !== Boolean(b.config.favorite)) {
      return a.config.favorite ? -1 : 1;
    }
    if ((a.config.lastOpenedAt || 0) !== (b.config.lastOpenedAt || 0)) {
      return (b.config.lastOpenedAt || 0) - (a.config.lastOpenedAt || 0);
    }
    return a.name.localeCompare(b.name);
  });

  return projects;
}

export async function stopOtherDockerProjects(exceptProjectPath?: string, exceptProjectName?: string): Promise<string[]> {
  const containers = await getRunningContainers();
  const stopped: string[] = [];

  const workingDirs = new Map<string, RunningContainer[]>();
  const standaloneContainers: RunningContainer[] = [];

  for (const c of containers) {
    if (
      exceptProjectPath &&
      c.workingDir &&
      path.resolve(c.workingDir) === path.resolve(exceptProjectPath)
    ) {
      continue;
    }
    if (
      exceptProjectName &&
      c.composeProject &&
      c.composeProject.toLowerCase() === exceptProjectName.toLowerCase()
    ) {
      continue;
    }

    if (c.workingDir && fs.existsSync(c.workingDir)) {
      const list = workingDirs.get(c.workingDir) || [];
      list.push(c);
      workingDirs.set(c.workingDir, list);
    } else {
      standaloneContainers.push(c);
    }
  }

  for (const [dir, list] of workingDirs.entries()) {
    const projName = list[0]?.composeProject || path.basename(dir);
    state.addLog(projName, "docker", `Stopping project stack in ${dir}...`, "system");
    try {
      await execFileAsync("docker", ["compose", "stop"], { cwd: dir });
      stopped.push(projName);
      state.addLog(projName, "docker", `Stopped ${projName} stack.`, "system");
    } catch (e: any) {
      state.addLog(projName, "docker", `Fallback stopping containers for ${projName}: ${e.message}`, "stderr");
      for (const c of list) {
        await execFileAsync("docker", ["stop", c.id]).catch(() => {});
      }
      stopped.push(projName);
    }
  }

  if (standaloneContainers.length > 0) {
    for (const c of standaloneContainers) {
      state.addLog(c.composeProject || c.name, "docker", `Stopping container ${c.name}...`, "system");
      await execFileAsync("docker", ["stop", c.id]).catch(() => {});
      stopped.push(c.name);
    }
  }

  return stopped;
}

export function startProjectDocker(projectName: string, projectPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    state.addLog(projectName, "docker compose", `Starting Docker containers in ${projectPath}...`, "system");
    const proc = spawn("docker", ["compose", "up", "-d"], {
      cwd: projectPath,
      env: { ...process.env },
    });

    proc.stdout.on("data", (data) => {
      for (const line of data.toString().split("\n")) {
        state.addLog(projectName, "docker compose", line, "stdout");
      }
    });

    proc.stderr.on("data", (data) => {
      for (const line of data.toString().split("\n")) {
        state.addLog(projectName, "docker compose", line, "stdout");
      }
    });

    proc.on("close", (code) => {
      if (code === 0) {
        state.addLog(projectName, "docker compose", `Docker stack for ${projectName} is UP.`, "system");
        resolve();
      } else {
        state.addLog(projectName, "docker compose", `docker compose up exited with code ${code}`, "stderr");
        reject(new Error(`docker compose up exited with code ${code}`));
      }
    });
  });
}

export function stopProjectDocker(projectName: string, projectPath: string): Promise<void> {
  return new Promise((resolve) => {
    state.addLog(projectName, "docker compose", `Stopping Docker containers for ${projectName}...`, "system");
    const proc = spawn("docker", ["compose", "stop"], {
      cwd: projectPath,
      env: { ...process.env },
    });

    proc.stdout.on("data", (data) => {
      for (const line of data.toString().split("\n")) {
        state.addLog(projectName, "docker compose", line, "stdout");
      }
    });

    proc.stderr.on("data", (data) => {
      for (const line of data.toString().split("\n")) {
        state.addLog(projectName, "docker compose", line, "stdout");
      }
    });

    proc.on("close", (code) => {
      state.addLog(projectName, "docker compose", `Stopped Docker containers for ${projectName} (code ${code}).`, "system");
      resolve();
    });
  });
}

function findExecutable(names: string[], extraPaths: string[] = []): string | null {
  for (const fullPath of extraPaths) {
    try {
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        fs.accessSync(fullPath, fs.constants.X_OK);
        return fullPath;
      }
    } catch {
      // ignore
    }
  }

  const pathDirs = [
    ...(process.env.PATH || "").split(":").filter(Boolean),
    path.join(os.homedir(), ".local", "bin"),
    "/snap/bin",
    "/usr/local/bin",
    "/usr/bin",
  ];

  for (const name of names) {
    for (const dir of pathDirs) {
      const candidate = path.join(dir, name);
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          fs.accessSync(candidate, fs.constants.X_OK);
          return candidate;
        }
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function resolveJetBrainsBin(scriptName: string, appFolder: string): string {
  const toolboxScript = path.join(
    os.homedir(),
    ".local",
    "share",
    "JetBrains",
    "Toolbox",
    "scripts",
    scriptName
  );
  const found = findExecutable(
    [scriptName, `${scriptName}.sh`],
    [
      toolboxScript,
      path.join(
        os.homedir(),
        ".local",
        "share",
        "JetBrains",
        "Toolbox",
        "apps",
        appFolder,
        "bin",
        scriptName
      ),
      path.join(
        os.homedir(),
        ".local",
        "share",
        "JetBrains",
        "Toolbox",
        "apps",
        appFolder,
        "bin",
        `${scriptName}.sh`
      ),
      `/snap/bin/${scriptName}`,
      path.join(os.homedir(), ".local", "bin", scriptName),
      `/usr/local/bin/${scriptName}`,
      `/opt/${appFolder}/bin/${scriptName}`,
      `/opt/${appFolder}/bin/${scriptName}.sh`,
    ]
  );
  return found || scriptName;
}

function resolveIdeBin(
  overrideIde?: IdeChoice,
  overrideCustomCmd?: string
): { bin: string; isCustomShell?: boolean } {
  const settings = loadSettings();
  const ide = overrideIde || settings.ide || "phpstorm";
  const customCmd =
    overrideIde === "custom"
      ? overrideCustomCmd || settings.ideCustomCommand
      : settings.ideCustomCommand;

  if (ide === "custom" && customCmd?.trim()) {
    return { bin: customCmd.trim(), isCustomShell: true };
  }
  switch (ide) {
    case "vscode":
      return {
        bin:
          findExecutable(["code", "code-insiders", "codium"], ["/snap/bin/code", "/usr/bin/code"]) ||
          "code",
      };
    case "cursor":
      return {
        bin:
          findExecutable(
            ["cursor"],
            [path.join(os.homedir(), ".local", "bin", "cursor"), "/usr/local/bin/cursor"]
          ) || "cursor",
      };
    case "windsurf":
      return {
        bin:
          findExecutable(
            ["windsurf"],
            [path.join(os.homedir(), ".local", "bin", "windsurf"), "/usr/bin/windsurf"]
          ) || "windsurf",
      };
    case "zed":
      return {
        bin:
          findExecutable(
            ["zed", "zeditor"],
            [path.join(os.homedir(), ".local", "bin", "zed")]
          ) || "zed",
      };
    case "goland":
      return { bin: resolveJetBrainsBin("goland", "goland") };
    case "clion":
      return { bin: resolveJetBrainsBin("clion", "clion") };
    case "webstorm":
      return { bin: resolveJetBrainsBin("webstorm", "webstorm") };
    case "intellij":
      return { bin: resolveJetBrainsBin("idea", "intellij-idea-ultimate") };
    case "pycharm":
      return { bin: resolveJetBrainsBin("pycharm", "pycharm-professional") };
    case "antigravity":
      return {
        bin:
          findExecutable(
            ["antigravity", "agy"],
            [path.join(os.homedir(), ".local", "bin", "antigravity")]
          ) || "antigravity",
      };
    case "subl":
      return {
        bin: findExecutable(["subl", "sublime_text"], ["/snap/bin/subl", "/usr/bin/subl"]) || "subl",
      };
    case "phpstorm":
    default:
      return { bin: resolveJetBrainsBin("phpstorm", "phpstorm") };
  }
}

function resolveBrowserConfig(
  overrideBrowser?: BrowserChoice,
  overrideCustomCmd?: string
): {
  bin: string;
  supportsProfiles: boolean;
  isCustomShell?: boolean;
} {
  const settings = loadSettings();
  const browser = overrideBrowser || settings.browser || "chrome";
  const customCmd =
    overrideBrowser === "custom"
      ? overrideCustomCmd || settings.browserCustomCommand
      : settings.browserCustomCommand;

  if (browser === "custom" && customCmd?.trim()) {
    return {
      bin: customCmd.trim(),
      supportsProfiles: false,
      isCustomShell: true,
    };
  }
  switch (browser) {
    case "chromium":
      return {
        bin:
          findExecutable(
            ["chromium", "chromium-browser"],
            ["/snap/bin/chromium", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
          ) || "chromium",
        supportsProfiles: true,
      };
    case "brave":
      return {
        bin:
          findExecutable(
            ["brave-browser", "brave-browser-stable", "brave"],
            ["/snap/bin/brave", "/usr/bin/brave-browser"]
          ) || "brave-browser",
        supportsProfiles: true,
      };
    case "vivaldi":
      return {
        bin:
          findExecutable(["vivaldi", "vivaldi-stable"], ["/usr/bin/vivaldi"]) || "vivaldi",
        supportsProfiles: true,
      };
    case "edge":
      return {
        bin:
          findExecutable(
            ["microsoft-edge", "microsoft-edge-stable"],
            ["/usr/bin/microsoft-edge"]
          ) || "microsoft-edge",
        supportsProfiles: true,
      };
    case "opera":
      return {
        bin: findExecutable(["opera"], ["/snap/bin/opera", "/usr/bin/opera"]) || "opera",
        supportsProfiles: false,
      };
    case "firefox":
      return {
        bin:
          findExecutable(["firefox"], ["/snap/bin/firefox", "/usr/bin/firefox"]) || "firefox",
        supportsProfiles: false,
      };
    case "default":
      return {
        bin: findExecutable(["xdg-open"], ["/usr/bin/xdg-open"]) || "xdg-open",
        supportsProfiles: false,
      };
    case "chrome":
    default:
      return {
        bin:
          findExecutable([
            "google-chrome",
            "google-chrome-stable",
            "chromium",
            "chromium-browser",
          ]) || "google-chrome",
        supportsProfiles: true,
      };
  }
}

function spawnTerminalWindow(
  workDir: string,
  bashCommand?: string,
  extraEnv?: NodeJS.ProcessEnv
) {
  const safeWorkDir = fs.existsSync(workDir) ? workDir : os.homedir();
  const spawnOpts = {
    cwd: safeWorkDir,
    detached: true,
    stdio: "ignore" as const,
    env: extraEnv ? { ...process.env, ...extraEnv } : { ...process.env },
  };

  const settings = loadSettings();
  const termChoice = settings.terminal || "auto";

  if (termChoice === "custom" && settings.terminalCustomCommand?.trim()) {
    const customCmd = settings.terminalCustomCommand.trim();
    const fullCmd = bashCommand
      ? `${customCmd} bash -c ${JSON.stringify(bashCommand)}`
      : customCmd;
    const child = spawn("bash", ["-lc", fullCmd], spawnOpts);
    child.unref();
    return;
  }

  const candidateBins =
    termChoice !== "auto"
      ? [
          termChoice,
          "gnome-terminal",
          "ptyxis",
          "kgx",
          "xfce4-terminal",
          "konsole",
          "tilix",
          "kitty",
          "alacritty",
          "mate-terminal",
          "x-terminal-emulator",
        ]
      : [
          "gnome-terminal",
          "ptyxis",
          "kgx",
          "xfce4-terminal",
          "konsole",
          "tilix",
          "kitty",
          "alacritty",
          "mate-terminal",
          "x-terminal-emulator",
        ];

  const termBin = findExecutable(candidateBins) || "gnome-terminal";
  const termName = path.basename(termBin);

  let args: string[] = [];
  if (termName === "gnome-terminal") {
    args = bashCommand
      ? ["--working-directory", safeWorkDir, "--", "bash", "-c", bashCommand]
      : ["--working-directory", safeWorkDir];
  } else if (termName === "ptyxis") {
    args = bashCommand
      ? [`--working-directory=${safeWorkDir}`, "--", "bash", "-c", bashCommand]
      : [`--working-directory=${safeWorkDir}`];
  } else if (termName === "konsole") {
    args = bashCommand
      ? ["--workdir", safeWorkDir, "-e", "bash", "-c", bashCommand]
      : ["--workdir", safeWorkDir];
  } else if (termName === "kitty") {
    args = bashCommand
      ? ["--directory", safeWorkDir, "bash", "-c", bashCommand]
      : ["--directory", safeWorkDir];
  } else if (termName === "alacritty") {
    args = bashCommand
      ? ["--working-directory", safeWorkDir, "-e", "bash", "-c", bashCommand]
      : ["--working-directory", safeWorkDir];
  } else if (
    termName === "xfce4-terminal" ||
    termName === "mate-terminal" ||
    termName === "tilix" ||
    termName === "kgx"
  ) {
    args = bashCommand
      ? [`--working-directory=${safeWorkDir}`, "-e", `bash -c ${JSON.stringify(bashCommand)}`]
      : [`--working-directory=${safeWorkDir}`];
  } else {
    args = bashCommand ? ["-e", "bash", "-c", bashCommand] : [];
  }

  const child = spawn(termBin, args, spawnOpts);
  child.unref();
}

export function openInPhpStorm(projectName: string, projectPath: string) {
  markPhpStormLaunching(projectPath);
  const savedCfg = loadSavedConfigs()[projectName];
  const { bin, isCustomShell } = resolveIdeBin(savedCfg?.ide, savedCfg?.ideCustomCommand);
  state.addLog(projectName, "ide", `Launching IDE (${bin}) for ${projectPath}`, "system");
  if (isCustomShell) {
    const child = spawn("bash", ["-lc", `${bin} ${JSON.stringify(projectPath)}`], {
      cwd: projectPath,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    return;
  }
  const child = spawn(bin, [projectPath], {
    cwd: projectPath,
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export function openInTerminal(projectName: string, projectPath: string, containerService?: string, relDir?: string) {
  const targetHostDir =
    relDir && relDir !== "." ? path.join(projectPath, relDir) : projectPath;

  state.addLog(
    projectName,
    "terminal",
    containerService
      ? `Opening interactive terminal inside container service '${containerService}'`
      : `Opening host terminal at ${targetHostDir}`,
    "system"
  );

  if (containerService) {
    const cdCmd = relDir && relDir !== "." ? `cd "${relDir}" 2>/dev/null || true; ` : "";
    spawnTerminalWindow(
      projectPath,
      `docker compose exec ${containerService} bash -c '${cdCmd}exec bash' || docker compose exec ${containerService} sh; exec bash`
    );
  } else {
    spawnTerminalWindow(targetHostDir);
  }
}

function getSshHelperScript(): string {
  const baseDir =
    typeof import.meta.dirname === "string"
      ? import.meta.dirname
      : path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(baseDir, "ssh-helper.py"),
    path.resolve(baseDir, "server/ssh-helper.py"),
    path.resolve(baseDir, "../server/ssh-helper.py"),
  ];
  return (
    candidates.find((p) => fs.existsSync(p)) ||
    path.resolve(baseDir, "ssh-helper.py")
  );
}

export function openSshSession(
  projectName: string,
  projectPath: string,
  ssh: { command: string; password?: string; label?: string }
) {
  const cmd = (ssh.command || "").trim();
  if (!cmd) return;
  const helperScript = getSshHelperScript();
  state.addLog(
    projectName,
    "ssh",
    `Launching SSH session${ssh.label ? ` (${ssh.label})` : ""}: ${cmd}`,
    "system"
  );

  spawnTerminalWindow(
    fs.existsSync(projectPath) ? projectPath : os.homedir(),
    `python3 "${helperScript}"; echo ""; echo "SSH session ended."; exec bash`,
    {
      ORCHESTRATOR_SSH_CMD: cmd,
      ORCHESTRATOR_SSH_PASS: ssh.password || "",
    }
  );
}

export function testSshConnection(
  projectName: string,
  projectPath: string,
  ssh: { command: string; password?: string; label?: string }
): Promise<{ ok: boolean; message: string }> {
  return new Promise((resolve) => {
    const cmd = (ssh.command || "").trim();
    if (!cmd) {
      resolve({ ok: false, message: "No SSH command specified." });
      return;
    }

    const helperScript = getSshHelperScript();
    state.addLog(
      projectName,
      "ssh-test",
      `Testing SSH connection${ssh.label ? ` (${ssh.label})` : ""}: ${cmd}`,
      "system"
    );

    const child = spawn("python3", [helperScript, "--test"], {
      cwd: fs.existsSync(projectPath) ? projectPath : os.homedir(),
      env: {
        ...process.env,
        ORCHESTRATOR_SSH_CMD: cmd,
        ORCHESTRATOR_SSH_PASS: ssh.password || "",
      },
    });

    let output = "";
    child.stdout.on("data", (data) => {
      output += data.toString();
    });
    child.stderr.on("data", (data) => {
      output += data.toString();
    });

    child.on("close", (code) => {
      const msg =
        output.trim() ||
        (code === 0 ? "SSH connection verified." : `SSH test failed (code ${code})`);
      state.addLog(
        projectName,
        "ssh-test",
        msg,
        code === 0 ? "system" : "stderr"
      );
      resolve({ ok: code === 0, message: msg });
    });
  });
}

export function openInChrome(projectName: string, profileDir: string, urls: string[]) {
  const targetUrls = urls.filter((u) => u && u.trim().length > 0);
  const savedCfg = loadSavedConfigs()[projectName];
  if (savedCfg?.browser === "none" || targetUrls.length === 0) {
    return;
  }
  const { bin, supportsProfiles, isCustomShell } = resolveBrowserConfig(
    savedCfg?.browser,
    savedCfg?.browserCustomCommand
  );
  state.addLog(
    projectName,
    "browser",
    `Launching Browser (${bin}${supportsProfiles ? `, profile: ${profileDir || "Default"}` : ""}) -> ${targetUrls.join(", ") || "new window"}`,
    "system"
  );
  if (isCustomShell) {
    const quotedUrls = targetUrls.map((u) => JSON.stringify(u)).join(" ");
    const child = spawn("bash", ["-lc", `${bin} ${quotedUrls}`], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    return;
  }
  const args = supportsProfiles
    ? [`--profile-directory=${profileDir || "Default"}`, ...targetUrls]
    : [...targetUrls];
  const child = spawn(bin, args, {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export function spawnProjectCommand(projectName: string, projectPath: string, cmd: CustomCommand): ActiveProcessInfo {
  const procId = `${projectName}:${cmd.id}:${Date.now()}`;
  const relDir = (cmd.workingDir || ".").trim() || ".";
  const label =
    cmd.label ||
    `${cmd.target === "container" ? `container(${cmd.service})` : "host"} [${relDir}]: ${cmd.command}`;

  let binary = "bash";
  let args: string[] = [];
  let spawnCwd = projectPath;

  const enhancedPath = `${path.dirname(process.execPath)}:${process.env.PATH || ""}`;

  if (cmd.target === "container" && cmd.service) {
    binary = "docker";
    const isWpCli = cmd.service.toLowerCase().includes("wpcli") || cmd.service.toLowerCase() === "wp";

    if (isWpCli) {
      const cleanedWpArgs = cmd.command.trim().replace(/^wp\s+/i, "");
      args = [
        "compose",
        "run",
        "--rm",
        "--entrypoint",
        "sh",
        cmd.service,
        "-lc",
        `wp ${cleanedWpArgs}`,
      ];
      spawnCwd = projectPath;
      state.addLog(
        projectName,
        label,
        `$ docker compose run --rm ${cmd.service} wp ${cleanedWpArgs}`,
        "system"
      );
    } else {
      const innerCommand =
        relDir && relDir !== "."
          ? `cd "${relDir}" && ${cmd.command}`
          : cmd.command;
      args = [
        "compose",
        "exec",
        "-T",
        cmd.service,
        "sh",
        "-lc",
        innerCommand,
      ];
      spawnCwd = projectPath;
      state.addLog(
        projectName,
        label,
        `$ docker compose exec ${cmd.service} sh -lc '${innerCommand}'`,
        "system"
      );
    }
  } else {
    binary = "bash";
    args = ["-lc", cmd.command];
    const resolvedDir = path.resolve(projectPath, relDir);
    if (fs.existsSync(resolvedDir)) {
      spawnCwd = resolvedDir;
    }
    state.addLog(projectName, label, `[cwd: ${spawnCwd}] $ ${cmd.command}`, "system");
  }

  const child = spawn(binary, args, {
    cwd: spawnCwd,
    env: {
      ...process.env,
      PATH: enhancedPath,
      FORCE_COLOR: "1",
    },
  });

  const info: ActiveProcessInfo = {
    id: procId,
    project: projectName,
    label,
    command: cmd.command,
    workingDir: relDir,
    startedAt: new Date().toLocaleTimeString(),
    running: true,
    exitCode: null,
  };

  state.processes.set(procId, {
    info,
    kill: () => {
      try {
        child.kill("SIGTERM");
      } catch {
        // ignore
      }
    },
  });

  child.stdout.on("data", (data) => {
    for (const line of data.toString().split("\n")) {
      state.addLog(projectName, label, line, "stdout");
    }
  });

  child.stderr.on("data", (data) => {
    for (const line of data.toString().split("\n")) {
      state.addLog(projectName, label, line, "stderr");
    }
  });

  child.on("close", (code) => {
    info.running = false;
    info.exitCode = code;
    state.addLog(projectName, label, `Process exited with code ${code}`, code === 0 ? "system" : "stderr");
  });

  return info;
}

function probeUrlReadiness(targetUrl: string, timeoutMs = 2000): Promise<{ ready: boolean; status?: number }> {
  return new Promise((resolve) => {
    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
    } catch {
      resolve({ ready: true });
      return;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      resolve({ ready: true });
      return;
    }

    // Only wait on local/dev endpoints (localhost, 127.0.0.1, 0.0.0.0, *.local, *.test, *.localhost)
    const host = parsed.hostname.toLowerCase();
    const isLocalTarget =
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      host.endsWith(".test") ||
      host.endsWith(".localhost");

    if (!isLocalTarget) {
      resolve({ ready: true });
      return;
    }

    const client = parsed.protocol === "https:" ? https : http;
    const req = client.request(
      targetUrl,
      {
        method: "GET",
        timeout: timeoutMs,
        rejectUnauthorized: false,
      },
      (res) => {
        const code = res.statusCode || 0;
        res.resume();
        // 502/503/504 typically mean reverse proxy or PHP/DB backend is still booting
        const isBootingGateway = code === 502 || code === 503 || code === 504;
        resolve({ ready: code > 0 && !isBootingGateway, status: code });
      }
    );

    req.on("timeout", () => {
      req.destroy();
      resolve({ ready: false });
    });

    req.on("error", () => {
      resolve({ ready: false });
    });

    req.end();
  });
}

async function waitForProjectUrlsReady(
  projectName: string,
  urls: string[],
  maxWaitMs = 45000
): Promise<void> {
  const validUrls = urls.map((u) => u.trim()).filter(Boolean);
  if (validUrls.length === 0) return;

  const primaryUrl = validUrls[0];
  const initialCheck = await probeUrlReadiness(primaryUrl, 1200);
  if (initialCheck.ready) {
    return;
  }

  state.addLog(
    projectName,
    "browser",
    `Waiting for ${primaryUrl} to finish booting before opening browser...`,
    "system"
  );

  const startedAt = Date.now();
  let attempt = 0;

  while (Date.now() - startedAt < maxWaitMs) {
    attempt++;
    await new Promise((r) => setTimeout(r, 750));
    const check = await probeUrlReadiness(primaryUrl, 1500);
    if (check.ready) {
      // Brief settle delay once the port responds so DB/migrations finish
      await new Promise((r) => setTimeout(r, 400));
      state.addLog(
        projectName,
        "browser",
        `Service at ${primaryUrl} is ready (HTTP ${check.status || "OK"}). Launching browser.`,
        "system"
      );
      return;
    }
    if (attempt % 6 === 0) {
      const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
      state.addLog(
        projectName,
        "browser",
        `Still waiting for ${primaryUrl} to respond (${elapsedSec}s elapsed${
          check.status ? `, HTTP ${check.status}` : ""
        })...`,
        "system"
      );
    }
  }

  state.addLog(
    projectName,
    "browser",
    `Timed out after ${Math.round(maxWaitMs / 1000)}s waiting for ${primaryUrl}; opening browser anyway.`,
    "stderr"
  );
}

export async function switchProject(projectName: string, overrideOptions?: Partial<ProjectConfig>) {
  const projects = await scanProjects();
  const project = projects.find((p) => p.name === projectName);
  if (!project) {
    throw new Error(`Project '${projectName}' not found`);
  }

  const cfg: ProjectConfig = {
    ...project.config,
    ...(overrideOptions || {}),
    lastOpenedAt: Date.now(),
  };

  saveProjectConfig(projectName, cfg);

  state.addLog(projectName, "switch", `=== Activating project: ${projectName} ===`, "system");

  if (cfg.stopOthersOnSwitch) {
    await stopOtherDockerProjects(project.path, project.name);
  }

  if (cfg.startDockerOnSwitch && project.hasDockerCompose) {
    await startProjectDocker(project.name, project.path);
  }

  if (cfg.openPhpStormOnSwitch && !project.isPhpStormOpen) {
    openInPhpStorm(project.name, project.path);
  }

  if (cfg.commands && cfg.commands.length > 0) {
    for (const cmd of cfg.commands) {
      if (cmd.autoRunOnSwitch) {
        spawnProjectCommand(project.name, project.path, cmd);
      }
    }
  }

  const targetUrls = (
    cfg.urls && cfg.urls.length > 0 ? cfg.urls : project.detectedUrls || []
  ).filter((u) => u && u.trim().length > 0);

  if (cfg.browser !== "none" && cfg.openChromeOnSwitch && targetUrls.length > 0) {
    await waitForProjectUrlsReady(project.name, targetUrls);
    openInChrome(project.name, cfg.chromeProfile || "Default", targetUrls);
  }

  state.addLog(projectName, "switch", `=== Ready: ${projectName} is active ===`, "system");
  return scanProjects();
}

export async function handleApiRequest(req: IncomingMessage, res: ServerResponse, url: string) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }

  const sendJson = (status: number, data: any) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(data));
  };

  const readBody = (): Promise<any> =>
    new Promise((resolve) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        try {
          resolve(body ? JSON.parse(body) : {});
        } catch {
          resolve({});
        }
      });
    });

  try {
    if (req.method === "GET" && url === "/api/bootstrap") {
      const force = (req.url || "").includes("force=1");
      const settings = loadSettings();
      const [projects, chromeProfiles] = await Promise.all([
        scanProjects(force),
        Promise.resolve(getChromeProfiles()),
      ]);
      return sendJson(200, {
        settings,
        projects,
        chromeProfiles,
        logs: state.logs.slice(-400),
        processes: Array.from(state.processes.values()).map((p) => p.info),
      });
    }

    if (req.method === "POST" && url === "/api/settings") {
      const body = await readBody();
      const settings = saveSettings({
        ...(body.projectsRoot !== undefined ? { projectsRoot: body.projectsRoot } : {}),
        ...(body.ide !== undefined ? { ide: body.ide } : {}),
        ...(body.ideCustomCommand !== undefined
          ? { ideCustomCommand: body.ideCustomCommand }
          : {}),
        ...(body.browser !== undefined ? { browser: body.browser } : {}),
        ...(body.browserCustomCommand !== undefined
          ? { browserCustomCommand: body.browserCustomCommand }
          : {}),
        ...(body.terminal !== undefined ? { terminal: body.terminal } : {}),
        ...(body.terminalCustomCommand !== undefined
          ? { terminalCustomCommand: body.terminalCustomCommand }
          : {}),
        ...(body.defaultStartup !== undefined
          ? { defaultStartup: body.defaultStartup }
          : {}),
        ...(body.theme !== undefined ? { theme: body.theme } : {}),
        ...(body.savedThemes !== undefined ? { savedThemes: body.savedThemes } : {}),
      });
      const needsRescan =
        body.projectsRoot !== undefined ||
        body.ide !== undefined ||
        body.defaultStartup !== undefined;
      const projects = needsRescan
        ? await scanProjects(body.projectsRoot !== undefined)
        : undefined;
      const chromeProfiles =
        body.browser !== undefined ? getChromeProfiles() : undefined;
      return sendJson(200, {
        settings,
        ...(projects ? { projects } : {}),
        ...(chromeProfiles ? { chromeProfiles } : {}),
      });
    }

    if (req.method === "GET" && url === "/api/logs") {
      return sendJson(200, {
        logs: state.logs.slice(-400),
        processes: Array.from(state.processes.values()).map((p) => p.info),
      });
    }

    if (req.method === "POST" && url === "/api/logs/clear") {
      state.logs = [];
      return sendJson(200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/project/config") {
      const body = await readBody();
      saveProjectConfig(body.projectName, body.config);
      const projects = await scanProjects();
      return sendJson(200, { projects });
    }

    if (req.method === "POST" && url === "/api/project/switch") {
      const body = await readBody();
      const projects = await switchProject(body.projectName, body.overrideOptions);
      return sendJson(200, { projects });
    }

    if (req.method === "POST" && url === "/api/docker/start") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName);
      if (body.stopOthers) {
        await stopOtherDockerProjects(projectPath, body.projectName);
      }
      await startProjectDocker(body.projectName, projectPath);
      const projects = await scanProjects();
      return sendJson(200, { projects });
    }

    if (req.method === "POST" && url === "/api/docker/stop") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName);
      await stopProjectDocker(body.projectName, projectPath);
      const projects = await scanProjects();
      return sendJson(200, { projects });
    }

    if (req.method === "POST" && url === "/api/docker/stop-all") {
      await stopOtherDockerProjects();
      const projects = await scanProjects();
      return sendJson(200, { projects });
    }

    if (req.method === "POST" && url === "/api/open/phpstorm") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName);
      openInPhpStorm(body.projectName, projectPath);
      return sendJson(200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/open/chrome") {
      const body = await readBody();
      openInChrome(body.projectName, body.chromeProfile, body.urls || []);
      return sendJson(200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/open/terminal") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName);
      openInTerminal(body.projectName, projectPath, body.service, body.workingDir);
      return sendJson(200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/open/ssh") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName || "");
      openSshSession(body.projectName || "ssh", projectPath, body.ssh || {});
      return sendJson(200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/ssh/test") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName || "");
      const result = await testSshConnection(body.projectName || "ssh", projectPath, body.ssh || {});
      return sendJson(200, result);
    }

    if (req.method === "POST" && url === "/api/command/run") {
      const body = await readBody();
      const projectPath = path.join(getProjectsRoot(), body.projectName);
      const proc = spawnProjectCommand(body.projectName, projectPath, body.command);
      return sendJson(200, { process: proc });
    }

    if (req.method === "POST" && url === "/api/command/kill") {
      const body = await readBody();
      const entry = state.processes.get(body.processId);
      if (entry) {
        entry.kill();
      }
      return sendJson(200, { ok: true });
    }

    if (req.method === "POST" && url === "/api/window/close") {
      spawn("pkill", ["-f", "target/release/orchestrator"], { stdio: "ignore" });
      return sendJson(200, { ok: true });
    }

    sendJson(404, { error: "Not found" });
  } catch (e: any) {
    console.error("API error:", e);
    sendJson(500, { error: e?.message || "Internal server error" });
  }
}
