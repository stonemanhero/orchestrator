import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  AI_CACHE_PATH,
  CONFIG_DIR,
  CONFIG_PATH,
  DEFAULT_PROJECTS_ROOT,
  SETTINGS_PATH,
  type AppSettings,
  type ProjectAiAnalysis,
  type ProjectConfig,
} from "./types.ts";

let cachedSettings: AppSettings | null = null;
let cachedSettingsMtime = 0;

let cachedProjectConfigs: Record<string, ProjectConfig> | null = null;
let cachedProjectConfigsMtime = 0;

let cachedAiAnalyses: Record<string, ProjectAiAnalysis> | null = null;
let cachedAiAnalysesMtime = 0;

export function ensureConfigDir() {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true });
  }
}

export function loadSettings(): AppSettings {
  ensureConfigDir();
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const stat = fs.statSync(SETTINGS_PATH);
      if (cachedSettings && stat.mtimeMs === cachedSettingsMtime) {
        return cachedSettings;
      }
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, "utf-8"));
      if (parsed && typeof parsed.projectsRoot === "string" && parsed.projectsRoot.trim()) {
        const resolved = parsed.projectsRoot.startsWith("~")
          ? path.join(os.homedir(), parsed.projectsRoot.slice(1))
          : path.resolve(parsed.projectsRoot);
        cachedSettings = {
          projectsRoot: resolved,
          ide: parsed.ide || "phpstorm",
          ideCustomCommand:
            typeof parsed.ideCustomCommand === "string" ? parsed.ideCustomCommand : "",
          browser: parsed.browser || "chrome",
          browserCustomCommand:
            typeof parsed.browserCustomCommand === "string" ? parsed.browserCustomCommand : "",
          terminal: parsed.terminal || "auto",
          terminalCustomCommand:
            typeof parsed.terminalCustomCommand === "string" ? parsed.terminalCustomCommand : "",
          defaultStartup: {
            stopOthersOnSwitch: parsed.defaultStartup?.stopOthersOnSwitch ?? true,
            startDockerOnSwitch: parsed.defaultStartup?.startDockerOnSwitch ?? true,
            openIdeOnSwitch: parsed.defaultStartup?.openIdeOnSwitch ?? true,
            openBrowserOnSwitch: parsed.defaultStartup?.openBrowserOnSwitch ?? true,
          },
          ai: {
            geminiApiKey:
              typeof parsed.ai?.geminiApiKey === "string" ? parsed.ai.geminiApiKey : "",
            geminiModel:
              typeof parsed.ai?.geminiModel === "string" && parsed.ai.geminiModel.trim()
                ? parsed.ai.geminiModel.trim()
                : "gemini-2.5-flash",
          },
          theme: parsed.theme && typeof parsed.theme === "object" ? parsed.theme : undefined,
          savedThemes: Array.isArray(parsed.savedThemes) ? parsed.savedThemes : [],
        };
        cachedSettingsMtime = stat.mtimeMs;
        return cachedSettings;
      }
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
    ai: {
      geminiApiKey: "",
      geminiModel: "gemini-2.5-flash",
    },
    savedThemes: [],
  };
}

export function saveSettings(patch: Partial<AppSettings>): AppSettings {
  ensureConfigDir();
  const current = loadSettings();
  let resolvedRoot = current.projectsRoot;

  if (typeof patch.projectsRoot === "string" && patch.projectsRoot.trim()) {
    const raw = patch.projectsRoot.trim();
    resolvedRoot = raw.startsWith("~")
      ? path.join(os.homedir(), raw.slice(1))
      : path.resolve(raw);

    if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
      throw new Error(`Directory does not exist: ${resolvedRoot}`);
    }
  }

  const nextTheme =
    patch.theme !== undefined
      ? { ...(current.theme || {}), ...patch.theme }
      : current.theme;

  const nextAi =
    patch.ai !== undefined
      ? { ...(current.ai || { geminiApiKey: "", geminiModel: "gemini-2.5-flash" }), ...patch.ai }
      : current.ai || { geminiApiKey: "", geminiModel: "gemini-2.5-flash" };

  const nextSettings: AppSettings = {
    projectsRoot: resolvedRoot,
    ide: patch.ide !== undefined ? patch.ide : current.ide || "phpstorm",
    ideCustomCommand:
      patch.ideCustomCommand !== undefined
        ? patch.ideCustomCommand
        : current.ideCustomCommand || "",
    browser: patch.browser !== undefined ? patch.browser : current.browser || "chrome",
    browserCustomCommand:
      patch.browserCustomCommand !== undefined
        ? patch.browserCustomCommand
        : current.browserCustomCommand || "",
    terminal: patch.terminal !== undefined ? patch.terminal : current.terminal || "auto",
    terminalCustomCommand:
      patch.terminalCustomCommand !== undefined
        ? patch.terminalCustomCommand
        : current.terminalCustomCommand || "",
    defaultStartup:
      patch.defaultStartup !== undefined
        ? { ...(current.defaultStartup || {}), ...patch.defaultStartup }
        : current.defaultStartup,
    ai: nextAi,
    theme: nextTheme,
    savedThemes:
      patch.savedThemes !== undefined ? patch.savedThemes : current.savedThemes || [],
  };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(nextSettings, null, 2), "utf-8");
  cachedSettings = nextSettings;
  try {
    cachedSettingsMtime = fs.statSync(SETTINGS_PATH).mtimeMs;
  } catch {
    cachedSettingsMtime = Date.now();
  }
  return nextSettings;
}

export function getProjectsRoot(): string {
  return loadSettings().projectsRoot;
}

export function loadSavedConfigs(): Record<string, ProjectConfig> {
  ensureConfigDir();
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const stat = fs.statSync(CONFIG_PATH);
      if (cachedProjectConfigs && stat.mtimeMs === cachedProjectConfigsMtime) {
        return cachedProjectConfigs;
      }
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
      cachedProjectConfigs = parsed;
      cachedProjectConfigsMtime = stat.mtimeMs;
      return parsed;
    }
  } catch (e) {
    console.error("Failed to load orchestrator config:", e);
  }
  return {};
}

export function saveProjectConfig(projectName: string, config: ProjectConfig) {
  const all = { ...loadSavedConfigs() };
  all[projectName] = { ...all[projectName], ...config };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(all, null, 2), "utf-8");
  cachedProjectConfigs = all;
  try {
    cachedProjectConfigsMtime = fs.statSync(CONFIG_PATH).mtimeMs;
  } catch {
    cachedProjectConfigsMtime = Date.now();
  }
}

export function loadAiCache(): Record<string, ProjectAiAnalysis> {
  ensureConfigDir();
  try {
    if (fs.existsSync(AI_CACHE_PATH)) {
      const stat = fs.statSync(AI_CACHE_PATH);
      if (cachedAiAnalyses && stat.mtimeMs === cachedAiAnalysesMtime) {
        return cachedAiAnalyses;
      }
      const parsed = JSON.parse(fs.readFileSync(AI_CACHE_PATH, "utf-8"));
      cachedAiAnalyses = parsed && typeof parsed === "object" ? parsed : {};
      cachedAiAnalysesMtime = stat.mtimeMs;
      return cachedAiAnalyses!;
    }
  } catch (e) {
    console.error("Failed to load AI analysis cache:", e);
  }
  return {};
}

export function saveProjectAiAnalysis(projectName: string, analysis: ProjectAiAnalysis) {
  ensureConfigDir();
  const all = { ...loadAiCache() };
  all[projectName] = analysis;
  fs.writeFileSync(AI_CACHE_PATH, JSON.stringify(all, null, 2), "utf-8");
  cachedAiAnalyses = all;
  try {
    cachedAiAnalysesMtime = fs.statSync(AI_CACHE_PATH).mtimeMs;
  } catch {
    cachedAiAnalysesMtime = Date.now();
  }
}

export function clearProjectAiAnalysis(projectName: string) {
  ensureConfigDir();
  const all = { ...loadAiCache() };
  delete all[projectName];
  fs.writeFileSync(AI_CACHE_PATH, JSON.stringify(all, null, 2), "utf-8");
  cachedAiAnalyses = all;
  try {
    cachedAiAnalysesMtime = fs.statSync(AI_CACHE_PATH).mtimeMs;
  } catch {
    cachedAiAnalysesMtime = Date.now();
  }
}
