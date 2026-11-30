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
