import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadSavedConfigs, loadSettings } from "./config.ts";
import {
  CHROME_LOCAL_STATE,
  PHPSTORM_BIN,
  type BrowserChoice,
  type ChromeProfile,
  type IdeChoice,
} from "./types.ts";

/**
 * Tracks projects recently launched via Orchestrator so they appear as "IDE Open"
 * immediately while PhpStorm's splash/window is still initializing.
 */
const recentPhpStormLaunches = new Map<string, number>();

export function markPhpStormLaunching(projectPath: string) {
  recentPhpStormLaunches.set(path.resolve(projectPath), Date.now());
}

/**
 * Cache for parsed JetBrains idea.log state so we only re-read idea.log when its mtime or size changes.
 */
let cachedIdeaLogState: {
  logPath: string;
  mtimeMs: number;
  size: number;
  xmlMtimeMs: number;
  openPaths: string[];
} | null = null;

export function invalidateIdeLogCache() {
  cachedIdeaLogState = null;
}

/**
 * Detects which project paths are currently open in the configured IDE.
 *
 * Supports JetBrains IDEs (PhpStorm, WebStorm, IntelliJ IDEA, PyCharm, GoLand, CLion, RubyMine, Rider, RustRover)
 * as well as VS Code, Cursor, Windsurf, Zed, Sublime Text, Antigravity, and custom IDE binaries.
 */
export function getOpenPhpStormProjectPaths(projectsRoot: string): Set<string> {
  const settings = loadSettings();
  const ide = settings.ide || "phpstorm";

  const jetbrainsMap: Record<string, { prefix: string; binTokens: string[] }> = {
    phpstorm: { prefix: "PhpStorm", binTokens: ["phpstorm"] },
    webstorm: { prefix: "WebStorm", binTokens: ["webstorm"] },
    idea: { prefix: "IntelliJIdea", binTokens: ["idea", "intellij"] },
    pycharm: { prefix: "PyCharm", binTokens: ["pycharm"] },
    goland: { prefix: "GoLand", binTokens: ["goland"] },
    clion: { prefix: "CLion", binTokens: ["clion"] },
    rubymine: { prefix: "RubyMine", binTokens: ["rubymine"] },
    rider: { prefix: "Rider", binTokens: ["rider"] },
    rustrover: { prefix: "RustRover", binTokens: ["rustrover"] },
  };

  const otherIdeTokens: Record<string, string[]> = {
    vscode: ["/code", "vscode", "visual-studio-code"],
    cursor: ["cursor"],
    windsurf: ["windsurf"],
    zed: ["zed-editor", "/zed"],
    sublime: ["sublime_text", "subl"],
    antigravity: ["antigravity"],
    custom: settings.ideCustomCommand
      ? [settings.ideCustomCommand.trim().split(/\s+/)[0]]
      : ["phpstorm"],
  };

  const jbInfo = jetbrainsMap[ide];
  const matchTokens = jbInfo ? jbInfo.binTokens : otherIdeTokens[ide] || [ide];

  const mainIdePids = new Set<string>();
  const cliOpenPaths = new Set<string>();
  const resolvedRoot = path.resolve(projectsRoot);

  try {
    const procEntries = fs.readdirSync("/proc");
    for (const entry of procEntries) {
      if (!/^\d+$/.test(entry)) continue;
      try {
        const rawCmd = fs.readFileSync(`/proc/${entry}/cmdline`, "utf-8");
        if (!rawCmd) continue;
        const lowerCmd = rawCmd.toLowerCase();

        const isMatchedIde =
          matchTokens.some((tok) => tok && lowerCmd.includes(tok.toLowerCase())) ||
          (jbInfo && lowerCmd.includes(jbInfo.prefix.toLowerCase()));

        if (!isMatchedIde) continue;
        if (rawCmd.includes("fsnotifier") || rawCmd.includes("jetbrains-toolbox")) continue;

        const args = rawCmd.split("\0").filter(Boolean);
        const exe = (args[0] || "").toLowerCase();

        if (
          matchTokens.some((tok) => tok && exe.includes(tok.toLowerCase())) ||
          (jbInfo &&
            (exe.endsWith("/java") ||
              rawCmd.includes("com.intellij.idea.Main") ||
              rawCmd.includes(`jetbrains.${jbInfo.prefix.toLowerCase()}`)))
        ) {
          mainIdePids.add(entry);
        }

        for (let i = 1; i < args.length; i++) {
          const arg = args[i];
          if (arg.startsWith("-")) continue;
          const resolvedArg = path.resolve(arg);
          if (
            resolvedArg.startsWith(resolvedRoot + path.sep) &&
            fs.existsSync(resolvedArg)
          ) {
            cliOpenPaths.add(resolvedArg);
          }
        }
      } catch {
        // ignore permission or transient pid errors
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

export function findExecutable(candidates: string[]): string {
  for (const c of candidates) {
    if (c.startsWith("/") && fs.existsSync(c)) {
      return c;
    }
  }
  return candidates[candidates.length - 1];
}

export function resolveJetBrainsBin(binName: string, appFolderMatch: string): string {
  const candidates: string[] = [
    `/snap/bin/${binName}`,
    path.join(os.homedir(), ".local", "share", "JetBrains", "Toolbox", "scripts", binName),
    `/usr/local/bin/${binName}`,
    `/usr/bin/${binName}`,
  ];
  const toolboxAppsDir = path.join(os.homedir(), ".local", "share", "JetBrains", "Toolbox", "apps");
  try {
    if (fs.existsSync(toolboxAppsDir)) {
      for (const entry of fs.readdirSync(toolboxAppsDir)) {
        if (entry.toLowerCase().includes(appFolderMatch.toLowerCase())) {
          const directBin = path.join(toolboxAppsDir, entry, "bin", `${binName}.sh`);
          const directBinNoExt = path.join(toolboxAppsDir, entry, "bin", binName);
          if (fs.existsSync(directBin)) candidates.unshift(directBin);
          if (fs.existsSync(directBinNoExt)) candidates.unshift(directBinNoExt);
        }
      }
    }
  } catch {
    // ignore
  }
  candidates.push(binName);
  return findExecutable(candidates);
}

export function resolveIdeBin(
  overrideIde?: IdeChoice | "default",
  overrideCustomCmd?: string
): { bin: string; extraArgs: string[]; label: string } {
  const settings = loadSettings();
  const ide: IdeChoice =
    overrideIde && overrideIde !== "default" ? overrideIde : settings.ide || "phpstorm";
  const customCommand =
    overrideIde === "custom" && overrideCustomCmd?.trim()
      ? overrideCustomCmd.trim()
      : settings.ideCustomCommand?.trim() || "";

  switch (ide) {
    case "phpstorm":
      return {
        bin: fs.existsSync(PHPSTORM_BIN)
          ? PHPSTORM_BIN
          : resolveJetBrainsBin("phpstorm", "phpstorm"),
        extraArgs: [],
        label: "PhpStorm",
      };
    case "webstorm":
      return {
        bin: resolveJetBrainsBin("webstorm", "webstorm"),
        extraArgs: [],
        label: "WebStorm",
      };
    case "idea":
      return {
        bin: resolveJetBrainsBin("idea", "idea"),
        extraArgs: [],
        label: "IntelliJ IDEA",
      };
    case "pycharm":
      return {
        bin: resolveJetBrainsBin("pycharm", "pycharm"),
        extraArgs: [],
        label: "PyCharm",
      };
    case "goland":
      return {
        bin: resolveJetBrainsBin("goland", "goland"),
        extraArgs: [],
        label: "GoLand",
      };
    case "clion":
      return {
        bin: resolveJetBrainsBin("clion", "clion"),
        extraArgs: [],
        label: "CLion",
      };
    case "rubymine":
      return {
        bin: resolveJetBrainsBin("rubymine", "rubymine"),
        extraArgs: [],
        label: "RubyMine",
      };
    case "rider":
      return {
        bin: resolveJetBrainsBin("rider", "rider"),
        extraArgs: [],
        label: "Rider",
      };
    case "rustrover":
      return {
        bin: resolveJetBrainsBin("rustrover", "rustrover"),
        extraArgs: [],
        label: "RustRover",
      };
    case "vscode":
      return {
        bin: findExecutable(["/usr/bin/code", "/snap/bin/code", "/usr/local/bin/code", "code"]),
        extraArgs: [],
        label: "VS Code",
      };
    case "cursor":
      return {
        bin: findExecutable([
          "/usr/bin/cursor",
          "/usr/local/bin/cursor",
          path.join(os.homedir(), ".local", "bin", "cursor"),
          "cursor",
        ]),
        extraArgs: [],
        label: "Cursor",
      };
    case "windsurf":
      return {
        bin: findExecutable([
          "/usr/bin/windsurf",
          "/usr/local/bin/windsurf",
          path.join(os.homedir(), ".local", "bin", "windsurf"),
          "windsurf",
        ]),
        extraArgs: [],
        label: "Windsurf",
      };
    case "zed":
      return {
        bin: findExecutable([
          path.join(os.homedir(), ".local", "bin", "zed"),
          "/usr/bin/zed",
          "/usr/bin/zed-editor",
          "zed",
        ]),
        extraArgs: [],
        label: "Zed",
      };
    case "sublime":
      return {
        bin: findExecutable(["/usr/bin/subl", "/snap/bin/subl", "/opt/sublime_text/sublime_text", "subl"]),
        extraArgs: [],
        label: "Sublime Text",
      };
    case "antigravity":
      return {
        bin: findExecutable([
          path.join(os.homedir(), ".local", "bin", "antigravity"),
          "/usr/local/bin/antigravity",
          "/usr/bin/antigravity",
          "antigravity",
        ]),
        extraArgs: [],
        label: "Antigravity",
      };
    case "custom": {
      const parts = customCommand.split(/\s+/).filter(Boolean);
      const bin = parts[0] || "phpstorm";
      return {
        bin,
        extraArgs: parts.slice(1),
        label: path.basename(bin) || "Custom IDE",
      };
    }
    default:
      return {
        bin: fs.existsSync(PHPSTORM_BIN) ? PHPSTORM_BIN : "phpstorm",
        extraArgs: [],
        label: "PhpStorm",
      };
  }
}

export function resolveBrowserConfig(
  projectName?: string
): {
  bin: string;
  extraArgs: string[];
  supportsProfiles: boolean;
  label: string;
  disabled?: boolean;
} {
  const settings = loadSettings();
  const projectConfig = projectName ? loadSavedConfigs()[projectName] : undefined;

  if (projectConfig?.browser === "none") {
    return {
      bin: "",
      extraArgs: [],
      supportsProfiles: false,
      label: "No Browser",
      disabled: true,
    };
  }

  const browser: BrowserChoice =
    projectConfig?.browser && projectConfig.browser !== "default"
      ? projectConfig.browser
      : settings.browser || "chrome";
  const customCmd =
    projectConfig?.browser === "custom" && projectConfig.browserCustomCommand?.trim()
      ? projectConfig.browserCustomCommand.trim()
      : settings.browserCustomCommand?.trim() || "";

  switch (browser) {
    case "none":
      return {
        bin: "",
        extraArgs: [],
        supportsProfiles: false,
        label: "No Browser",
        disabled: true,
      };
    case "chrome":
      return {
        bin: findExecutable([
          "/usr/bin/google-chrome",
          "/usr/bin/google-chrome-stable",
          "google-chrome",
        ]),
        extraArgs: [],
        supportsProfiles: true,
        label: "Google Chrome",
      };
    case "brave":
      return {
        bin: findExecutable([
          "/usr/bin/brave-browser",
          "/usr/bin/brave-browser-stable",
          "/snap/bin/brave",
          "brave-browser",
        ]),
        extraArgs: [],
        supportsProfiles: true,
        label: "Brave",
      };
    case "chromium":
      return {
        bin: findExecutable([
          "/usr/bin/chromium-browser",
          "/usr/bin/chromium",
          "/snap/bin/chromium",
          "chromium",
        ]),
        extraArgs: [],
        supportsProfiles: true,
        label: "Chromium",
      };
    case "vivaldi":
      return {
        bin: findExecutable([
          "/usr/bin/vivaldi",
          "/usr/bin/vivaldi-stable",
          "vivaldi",
        ]),
        extraArgs: [],
        supportsProfiles: true,
        label: "Vivaldi",
      };
    case "edge":
      return {
        bin: findExecutable([
          "/usr/bin/microsoft-edge",
          "/usr/bin/microsoft-edge-stable",
          "microsoft-edge",
        ]),
        extraArgs: [],
        supportsProfiles: true,
        label: "Microsoft Edge",
      };
    case "firefox":
      return {
        bin: findExecutable(["/usr/bin/firefox", "/snap/bin/firefox", "firefox"]),
        extraArgs: [],
        supportsProfiles: false,
        label: "Firefox",
      };
    case "opera":
      return {
        bin: findExecutable(["/usr/bin/opera", "/snap/bin/opera", "opera"]),
        extraArgs: [],
        supportsProfiles: false,
        label: "Opera",
      };
    case "zen":
      return {
        bin: findExecutable([
          path.join(os.homedir(), ".local", "bin", "zen"),
          "/usr/bin/zen",
          "zen",
        ]),
        extraArgs: [],
        supportsProfiles: false,
        label: "Zen Browser",
      };
    case "default":
      return {
        bin: "/usr/bin/xdg-open",
        extraArgs: [],
        supportsProfiles: false,
        label: "System Default Browser",
      };
    case "custom": {
      const parts = customCmd.split(/\s+/).filter(Boolean);
      const bin = parts[0] || "xdg-open";
      return {
        bin,
        extraArgs: parts.slice(1),
        supportsProfiles: false,
        label: path.basename(bin) || "Custom Browser",
      };
    }
    default:
      return {
        bin: findExecutable(["/usr/bin/google-chrome", "google-chrome"]),
        extraArgs: [],
        supportsProfiles: true,
        label: "Google Chrome",
      };
  }
}
