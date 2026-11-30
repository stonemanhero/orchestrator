import fs from "node:fs";
import path from "node:path";
import { loadSettings, saveProjectAiAnalysis } from "./config.ts";
import { invalidateProjectStaticCache, scanProjects } from "./scanner.ts";
import { state } from "./state.ts";
import type {
  BrowserChoice,
  IdeChoice,
  ProjectAiAnalysis,
  ProjectAiRecommendedCommand,
  ProjectInfo,
} from "./types.ts";

const IGNORED_DIRS = new Set([
  "node_modules",
  "vendor",
  ".git",
  "target",
  "dist",
  "build",
  ".next",
  ".nuxt",
  ".cache",
  ".idea",
  ".vscode",
  "__pycache__",
  ".venv",
  "venv",
  "storage",
]);

const SAFE_ENV_VALUE_KEYS = new Set([
  "APP_URL",
  "APP_NAME",
  "APP_ENV",
  "APP_PORT",
  "HTTP_PORT",
  "HTTPS_PORT",
  "WP_SITEURL",
  "WP_HOME",
  "WP_PORT_HOST",
  "PMA_PORT_HOST",
  "FORWARD_PHPMYADMIN_PORT",
  "FORWARD_DB_PORT",
  "FORWARD_REDIS_PORT",
  "FORWARD_MAILPIT_PORT",
  "FORWARD_MAILPIT_DASHBOARD_PORT",
  "VITE_PORT",
  "PORT",
  "DB_CONNECTION",
  "DB_HOST",
  "DB_PORT",
  "COMPOSE_PROJECT_NAME",
]);

function readTruncated(filePath: string, maxChars = 3500): string | null {
  try {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
    const raw = fs.readFileSync(filePath, "utf-8");
    return raw.length > maxChars ? raw.slice(0, maxChars) + "\n...[truncated]" : raw;
  } catch {
    return null;
  }
}

function redactComposeSecrets(content: string): string {
  return content
    .split("\n")
    .map((line) => {
      if (/(password|secret|token|api_key|apikey|private_key|access_key)\s*[:=]/i.test(line)) {
        return line.replace(/([:=]\s*)(.+)$/, "$1<REDACTED>");
      }
      return line;
    })
    .join("\n");
}

function summarizeEnvSafely(filePath: string): string | null {
  try {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
    const raw = fs.readFileSync(filePath, "utf-8");
    const safeLines: string[] = [];
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (SAFE_ENV_VALUE_KEYS.has(key)) {
        safeLines.push(`${key}=${val}`);
      } else {
        safeLines.push(`${key}=<REDACTED>`);
      }
    }
    return safeLines.length > 0 ? safeLines.slice(0, 80).join("\n") : null;
  } catch {
    return null;
  }
}

function collectDirectoryTree(rootDir: string, maxDepth = 2): string[] {
  const result: string[] = [];

  const walk = (dir: string, prefix: string, depth: number) => {
    if (depth > maxDepth || result.length > 120) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (result.length > 120) break;
      if (entry.name.startsWith(".") && !entry.name.startsWith(".env")) continue;
      if (entry.isDirectory() && IGNORED_DIRS.has(entry.name)) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      result.push(entry.isDirectory() ? `${rel}/` : rel);
      if (entry.isDirectory() && depth < maxDepth) {
        walk(path.join(dir, entry.name), rel, depth + 1);
      }
    }
  };

  walk(rootDir, "", 1);
  return result;
}

function collectProjectContext(
  project: ProjectInfo,
  allProjects: ProjectInfo[]
): string {
  const sections: string[] = [];
  const p = project.path;

  const otherRunning = allProjects
    .filter((other) => other.isRunning && other.name !== project.name)
    .map((other) => ({
      name: other.name,
      containers: other.runningContainers.map((c) => `${c.composeService || c.name} (${c.ports || "no ports"})`),
    }));

  sections.push(
    JSON.stringify(
      {
        projectName: project.name,
        gitRemote: project.gitRemote,
        hasDockerCompose: project.hasDockerCompose,
        composeFile: project.composeFile,
        composeServices: project.composeServices,
        isCurrentlyRunningDocker: project.isRunning,
        isCurrentlyOpenInIde: project.isPhpStormOpen,
        detectedUrls: project.detectedUrls,
        packageJsonLocations: project.packageJsonLocations,
        otherCurrentlyRunningDockerProjects: otherRunning,
        currentOrchestratorConfig: {
          ide: project.config.ide || "default",
          browser: project.config.browser || "default",
          urls: project.config.urls || [],
          startDockerOnSwitch: project.config.startDockerOnSwitch,
          stopOthersOnSwitch: project.config.stopOthersOnSwitch,
          openPhpStormOnSwitch: project.config.openPhpStormOnSwitch,
          openChromeOnSwitch: project.config.openChromeOnSwitch,
        },
      },
      null,
      2
    )
  );

  const tree = collectDirectoryTree(p, 2);
  sections.push(`## Directory Tree (top 2 levels)\n${tree.join("\n")}`);

  const keyFiles: { label: string; rel: string; maxChars: number; redact?: boolean }[] = [
    { label: "README.md", rel: "README.md", maxChars: 4000 },
    { label: "readme.md", rel: "readme.md", maxChars: 4000 },
    { label: "package.json", rel: "package.json", maxChars: 3000 },
    { label: "composer.json", rel: "composer.json", maxChars: 2500 },
    { label: "Cargo.toml", rel: "Cargo.toml", maxChars: 2000 },
    { label: "src-tauri/tauri.conf.json", rel: "src-tauri/tauri.conf.json", maxChars: 2000 },
    { label: "Makefile", rel: "Makefile", maxChars: 2000 },
    { label: "Dockerfile", rel: "Dockerfile", maxChars: 2000 },
    { label: "pyproject.toml", rel: "pyproject.toml", maxChars: 2000 },
    { label: "go.mod", rel: "go.mod", maxChars: 1500 },
  ];

  if (project.composeFile) {
    keyFiles.unshift({
      label: project.composeFile,
      rel: project.composeFile,
      maxChars: 4000,
      redact: true,
    });
  }

  for (const kf of keyFiles) {
    const content = readTruncated(path.join(p, kf.rel), kf.maxChars);
    if (content) {
      sections.push(
        `## ${kf.label}\n${kf.redact ? redactComposeSecrets(content) : content}`
      );
    }
  }

  const envSafe =
    summarizeEnvSafely(path.join(p, ".env")) ||
    summarizeEnvSafely(path.join(p, ".env.example"));
  if (envSafe) {
    sections.push(`## Environment Variables (Secrets Redacted)\n${envSafe}`);
  }

  return sections.join("\n\n");
}

const VALID_IDE_CHOICES = new Set<string>([
  "default",
  "phpstorm",
  "webstorm",
  "idea",
  "pycharm",
  "goland",
  "clion",
  "rubymine",
  "rider",
  "rustrover",
  "vscode",
  "cursor",
  "windsurf",
  "zed",
  "sublime",
  "antigravity",
  "custom",
]);

const VALID_BROWSER_CHOICES = new Set<string>([
  "default",
  "none",
  "chrome",
  "brave",
  "chromium",
  "firefox",
  "edge",
  "vivaldi",
  "opera",
  "zen",
  "custom",
]);

async function callGeminiJson(
  apiKey: string,
  model: string,
  prompt: string
): Promise<any> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
      },
    }),
  });

  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      data?.error?.message || `Gemini API returned HTTP ${res.status}`;
    throw new Error(errMsg);
  }

  const text: string =
    data?.candidates?.[0]?.content?.parts
      ?.map((part: any) => part?.text || "")
      .join("") || "";

  if (!text.trim()) {
    throw new Error("Gemini returned an empty response.");
  }

  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  return JSON.parse(cleaned);
}

export async function testGeminiApiKey(
  apiKey?: string,
  model?: string
): Promise<{ ok: boolean; message: string }> {
  const settings = loadSettings();
  const key = (apiKey ?? settings.ai?.geminiApiKey ?? "").trim();
  const targetModel = (model ?? settings.ai?.geminiModel ?? "gemini-2.5-flash").trim();

  if (!key) {
    return { ok: false, message: "Please enter a Google Gemini API key first." };
  }

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent?key=${encodeURIComponent(key)}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "Reply with the single word OK." }] }],
        generationConfig: { maxOutputTokens: 16, temperature: 0 },
      }),
    });

    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        message: data?.error?.message || `Gemini API error (HTTP ${res.status})`,
      };
    }

    return {
      ok: true,
      message: `Connected successfully to ${targetModel}.`,
    };
  } catch (e: any) {
    return {
      ok: false,
      message: e?.message || "Failed to reach Gemini API.",
    };
  }
}

export async function analyzeProjectWithGemini(
  projectName: string
): Promise<{ analysis: ProjectAiAnalysis; projects: ProjectInfo[] }> {
  const settings = loadSettings();
  const apiKey = (settings.ai?.geminiApiKey || "").trim();
  const model = (settings.ai?.geminiModel || "gemini-2.5-flash").trim();

  if (!apiKey) {
    throw new Error(
      "Google Gemini API key is not configured. Open Menu -> Settings -> AI (Gemini) to add your key."
    );
  }

  const allProjects = await scanProjects(false);
  const project = allProjects.find((p) => p.name === projectName);
  if (!project) {
    throw new Error(`Project '${projectName}' not found.`);
  }

  state.addLog(
    projectName,
    "system",
    `Analyzing project '${projectName}' with Gemini (${model})...`
  );

  const contextText = collectProjectContext(project, allProjects);

  const prompt = `You are a senior DevOps and full-stack software architect integrated inside "Orchestrator", a Linux desktop app that manages local projects (Docker Compose stacks, IDEs, browsers/URLs, and host/container dev tasks).

Analyze the following project metadata and return ONLY a valid JSON object matching this exact structure:
{
  "projectType": "Short 2-4 word classification (e.g. 'WordPress Docker Site', 'Laravel App', 'Tauri Desktop App', 'CLI Script', 'Frontend SPA', 'PHP Plugin', 'Utility / Repo')",
  "summary": "1-2 concise sentences explaining what this project is and what it does.",
  "techStack": ["Array of 2-7 key technologies/frameworks/services detected"],
  "usageSteps": [
    "3-6 clear, actionable bullet strings explaining how a developer runs, builds, accesses, or uses this project day-to-day (include actual npm/composer/wp/docker commands or local URLs if relevant)"
  ],
  "openRecommendations": [
    "2-4 concise bullet strings explaining exactly what needs to be OPENED or STARTED to work on this project (e.g. Docker Compose stack, PhpStorm, Chrome at http://..., npm run dev in theme folder, or 'Only IDE needed — no browser or Docker')"
  ],
  "closeRecommendations": [
    "1-3 concise bullet strings explaining what should be CLOSED or STOPPED (e.g. mention any other currently running Docker projects that might conflict on ports 80/3306/8080, or state 'No conflicting Docker stacks need to be stopped — safe to run alongside other projects' if it doesn't use Docker/conflicting ports)"
  ],
  "recommendedConfig": {
    "needsBrowser": true or false (FALSE for desktop apps, CLI tools, scripts, libraries, plugins without a standalone web server, or repos with no local web URL),
    "browser": "default" if needsBrowser is true, or "none" if needsBrowser is false,
    "ide": one of ["default", "phpstorm", "webstorm", "idea", "pycharm", "goland", "clion", "rubymine", "rider", "rustrover", "vscode", "cursor", "windsurf", "zed", "sublime", "antigravity"] (prefer "default" unless a specific IDE is strongly indicated, or "phpstorm" for PHP/WordPress/Laravel),
    "urls": ["Array of local HTTP URLs to open if needsBrowser is true, otherwise empty array []"],
    "startDockerOnSwitch": true or false (true only if project has docker-compose),
    "stopOthersOnSwitch": true or false (true only if project has docker-compose and binds common ports like 80/443/3306/8080),
    "openPhpStormOnSwitch": true,
    "openChromeOnSwitch": true or false (must be false if needsBrowser is false),
    "commands": [
      {
        "label": "Human readable task label (e.g. 'Theme Vite Dev')",
        "target": "host" or "container",
        "service": "docker compose service name ONLY if target is 'container', otherwise omit",
        "workingDir": "relative path from project root, e.g. '.' or 'wp-content/themes/my-theme'",
        "command": "exact command to run, e.g. 'npm run dev'",
        "autoRunOnSwitch": true or false (true only for long-running dev watchers like vite/npm run dev that are needed during development),
        "reason": "Short explanation of why this command is useful"
      }
    ]
  }
}

Rules:
- Be accurate and grounded ONLY in the provided project files and metadata. Do not invent URLs, services, or scripts that do not exist.
- If a project is a desktop app (e.g. Tauri/Electron), CLI tool, scraper, or library with no web frontend URL, set "needsBrowser": false, "browser": "none", "openChromeOnSwitch": false, and "urls": [].
- For "commands", include at most 3 of the most useful dev/build commands found in package.json or project files (or [] if none apply).
- Keep all strings concise, developer-friendly, and direct.

PROJECT METADATA & FILES:
${contextText}`;

  const raw = await callGeminiJson(apiKey, model, prompt);

  const needsBrowser = Boolean(raw?.recommendedConfig?.needsBrowser);
  const rawIde = String(raw?.recommendedConfig?.ide || "default");
  const rawBrowser = String(
    raw?.recommendedConfig?.browser || (needsBrowser ? "default" : "none")
  );

  const normalizedCommands: ProjectAiRecommendedCommand[] = Array.isArray(
    raw?.recommendedConfig?.commands
  )
    ? raw.recommendedConfig.commands
        .filter((c: any) => c && typeof c.command === "string" && c.command.trim())
        .slice(0, 5)
        .map((c: any) => ({
          label: String(c.label || c.command).trim(),
          target:
            c.target === "container" && project.hasDockerCompose && c.service
              ? "container"
              : "host",
          service:
            c.target === "container" && project.hasDockerCompose && c.service
              ? String(c.service).trim()
              : undefined,
          workingDir:
            typeof c.workingDir === "string" && c.workingDir.trim()
              ? c.workingDir.trim()
              : ".",
          command: String(c.command).trim(),
          autoRunOnSwitch: Boolean(c.autoRunOnSwitch),
          reason: typeof c.reason === "string" ? c.reason.trim() : undefined,
        }))
    : [];

  const analysis: ProjectAiAnalysis = {
    analyzedAt: Date.now(),
    model,
    projectType:
      typeof raw?.projectType === "string" && raw.projectType.trim()
        ? raw.projectType.trim()
        : "Software Project",
    summary:
      typeof raw?.summary === "string" && raw.summary.trim()
        ? raw.summary.trim()
        : "Project analyzed by Gemini AI.",
    techStack: Array.isArray(raw?.techStack)
      ? raw.techStack.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 8)
      : [],
    usageSteps: Array.isArray(raw?.usageSteps)
      ? raw.usageSteps.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 8)
      : [],
    openRecommendations: Array.isArray(raw?.openRecommendations)
      ? raw.openRecommendations.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 6)
      : [],
    closeRecommendations: Array.isArray(raw?.closeRecommendations)
      ? raw.closeRecommendations.map((s: any) => String(s).trim()).filter(Boolean).slice(0, 6)
      : [],
    recommendedConfig: {
      needsBrowser,
      browser: (VALID_BROWSER_CHOICES.has(rawBrowser)
        ? rawBrowser
        : needsBrowser
        ? "default"
        : "none") as BrowserChoice | "default",
      ide: (VALID_IDE_CHOICES.has(rawIde) ? rawIde : "default") as
        | IdeChoice
        | "default",
      urls: needsBrowser && Array.isArray(raw?.recommendedConfig?.urls)
        ? raw.recommendedConfig.urls
            .map((u: any) => String(u).trim())
            .filter((u: string) => /^https?:\/\//i.test(u))
        : [],
      startDockerOnSwitch: project.hasDockerCompose
        ? Boolean(raw?.recommendedConfig?.startDockerOnSwitch ?? true)
        : false,
      stopOthersOnSwitch: project.hasDockerCompose
        ? Boolean(raw?.recommendedConfig?.stopOthersOnSwitch ?? true)
        : false,
      openPhpStormOnSwitch: Boolean(
        raw?.recommendedConfig?.openPhpStormOnSwitch ?? true
      ),
      openChromeOnSwitch: needsBrowser
        ? Boolean(raw?.recommendedConfig?.openChromeOnSwitch ?? true)
        : false,
      commands: normalizedCommands,
    },
  };

  saveProjectAiAnalysis(projectName, analysis);
  invalidateProjectStaticCache(project.path);

  state.addLog(
    projectName,
    "system",
    `AI analysis complete for '${projectName}': ${analysis.projectType}`
  );

  const projects = await scanProjects(false);
  return { analysis, projects };
}
