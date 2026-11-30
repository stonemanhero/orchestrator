import fs from "node:fs";
import path from "node:path";
import { getProjectsRoot, loadAiCache, loadSavedConfigs, loadSettings } from "./config.ts";
import { getRunningContainers } from "./docker.ts";
import { getOpenPhpStormProjectPaths, invalidateIdeLogCache } from "./ide-browser.ts";
import type {
  CustomCommand,
  PackageJsonLocation,
  ProjectConfig,
  ProjectInfo,
} from "./types.ts";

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

function detectUrlsForProject(
  projectName: string,
  _projectPath: string,
  env: Record<string, string>,
  composeContent: string
): string[] {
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

function buildDefaultConfig(
  _name: string,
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
      existing?.stopOthersOnSwitch ??
      (hasDockerCompose && (defStart.stopOthersOnSwitch ?? true)),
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
  packageJsonLocations: PackageJsonLocation[];
  detectedUrls: string[];
}

const projectStaticMetaCache = new Map<string, CachedProjectStaticMeta>();
let lastFullScanResult: { root: string; ts: number; projects: ProjectInfo[] } | null = null;

export function invalidateProjectStaticCache(projectPath?: string) {
  if (projectPath) {
    projectStaticMetaCache.delete(projectPath);
  } else {
    projectStaticMetaCache.clear();
  }
  lastFullScanResult = null;
}

export async function scanProjects(forceRefresh = false): Promise<ProjectInfo[]> {
  const projectsRoot = getProjectsRoot();
  if (forceRefresh) {
    invalidateProjectStaticCache();
    invalidateIdeLogCache();
  } else if (
    lastFullScanResult &&
    lastFullScanResult.root === projectsRoot &&
    Date.now() - lastFullScanResult.ts < 2000
  ) {
    return lastFullScanResult.projects;
  }

  const savedConfigs = loadSavedConfigs();
  const aiCache = loadAiCache();
  const runningContainers = await getRunningContainers();
  const openPhpStormPaths = getOpenPhpStormProjectPaths(projectsRoot);

  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(projectsRoot, { withFileTypes: true });
  } catch (e) {
    console.error("Failed reading projects directory:", e);
    return [];
  }

  const composeCandidates = [
    "docker-compose.yml",
    "docker-compose.yaml",
    "compose.yml",
    "compose.yaml",
  ];

  const projects: ProjectInfo[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const projectPath = path.join(projectsRoot, entry.name);

    let dirMtimeMs = 0;
    try {
      dirMtimeMs = fs.statSync(projectPath).mtimeMs;
    } catch {
      // ignore
    }

    let staticMeta = projectStaticMetaCache.get(projectPath);
    if (!staticMeta || staticMeta.mtimeMs !== dirMtimeMs) {
      let composeFile: string | null = null;
      let composeContent = "";
      let composeServices: string[] = [];

      for (const candidate of composeCandidates) {
        const full = path.join(projectPath, candidate);
        if (fs.existsSync(full)) {
          composeFile = candidate;
          try {
            composeContent = fs.readFileSync(full, "utf-8");
          } catch {
            // ignore
          }
          composeServices = parseComposeServices(full);
          break;
        }
      }

      const env = parseEnvFile(path.join(projectPath, ".env"));
      const packageJsonLocations = findPackageJsonLocations(projectPath);
      const detectedUrls = detectUrlsForProject(
        entry.name,
        projectPath,
        env,
        composeContent
      );
      const gitRemote = detectGitRemote(projectPath);
      const hasDockerCompose = composeFile !== null;

      staticMeta = {
        mtimeMs: dirMtimeMs,
        gitRemote,
        composeFile,
        hasDockerCompose,
        composeServices,
        packageJsonLocations,
        detectedUrls,
      };
      projectStaticMetaCache.set(projectPath, staticMeta);
    }

    const projectContainers = runningContainers.filter(
      (c) =>
        c.workingDir === projectPath ||
        c.composeProject.toLowerCase() === entry.name.toLowerCase() ||
        c.name.toLowerCase().startsWith(entry.name.toLowerCase() + "_") ||
        c.name.toLowerCase().startsWith(entry.name.toLowerCase() + "-")
    );

    const config = buildDefaultConfig(
      entry.name,
      staticMeta.hasDockerCompose,
      staticMeta.composeServices,
      staticMeta.packageJsonLocations,
      staticMeta.detectedUrls,
      savedConfigs[entry.name]
    );

    projects.push({
      name: entry.name,
      path: projectPath,
      gitRemote: staticMeta.gitRemote,
      hasDockerCompose: staticMeta.hasDockerCompose,
      composeFile: staticMeta.composeFile,
      composeServices: staticMeta.composeServices,
      packageJsonLocations: staticMeta.packageJsonLocations,
      detectedUrls: staticMeta.detectedUrls,
      runningContainers: projectContainers,
      isRunning: projectContainers.length > 0,
      isPhpStormOpen: openPhpStormPaths.has(path.resolve(projectPath)),
      config,
      aiAnalysis: aiCache[entry.name] || null,
    });
  }

  projects.sort((a, b) => {
    if (a.config.favorite && !b.config.favorite) return -1;
    if (!a.config.favorite && b.config.favorite) return 1;
    if (a.isRunning && !b.isRunning) return -1;
    if (!a.isRunning && b.isRunning) return 1;
    return a.name.localeCompare(b.name);
  });

  lastFullScanResult = {
    root: projectsRoot,
    ts: Date.now(),
    projects,
  };

  return projects;
}
