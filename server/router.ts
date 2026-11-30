import { execFile } from "node:child_process";
import type { IncomingMessage, ServerResponse } from "node:http";
import { promisify } from "node:util";
import {
  loadSettings,
  saveProjectConfig,
  saveSettings,
} from "./config.ts";
import {
  startProjectDocker,
  stopOtherDockerProjects,
} from "./docker.ts";
import { getChromeProfiles } from "./ide-browser.ts";
import {
  openInChrome,
  openInPhpStorm,
  openInTerminal,
  openSshSession,
  runDockerServiceCommand,
  stopAllProjects,
  stopProject,
  switchProject,
  testSshConnection,
} from "./launchers.ts";
import {
  invalidateProjectStaticCache,
  invalidateScanCache,
  scanProjects,
} from "./scanner.ts";
import { state } from "./state.ts";

const execFileAsync = promisify(execFile);

async function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch (e) {
        reject(e);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(payload));
}

export async function handleApiRequest(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = req.url || "";
  if (!url.startsWith("/api/")) return false;

  try {
    if (req.method === "GET" && url.startsWith("/api/bootstrap")) {
      const force = url.includes("force=1");
      const settings = loadSettings();
      const [projects, chromeProfiles] = await Promise.all([
        scanProjects(force),
        Promise.resolve(getChromeProfiles()),
      ]);
      sendJson(res, 200, {
        settings,
        projects,
        chromeProfiles,
        logs: state.logs,
        processes: state.getProcessList(),
      });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/settings")) {
      const body = await readJsonBody(req);
      const settings = saveSettings(body);
      if (body.projectsRoot) {
        invalidateProjectStaticCache();
        state.addLog("system", "system", `Changed Projects root directory to ${settings.projectsRoot}`);
      } else {
        invalidateScanCache();
      }
      const projects = await scanProjects(Boolean(body.projectsRoot));
      const chromeProfiles = getChromeProfiles();
      sendJson(res, 200, { ok: true, settings, projects, chromeProfiles });
      return true;
    }

    if (req.method === "GET" && url.startsWith("/api/logs")) {
      sendJson(res, 200, {
        logs: state.logs,
        processes: state.getProcessList(),
      });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/logs/clear")) {
      state.logs = [];
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/project/config")) {
      const body = await readJsonBody(req);
      const { projectName, config } = body;
      saveProjectConfig(projectName, config);
      invalidateScanCache();
      const projects = await scanProjects();
      sendJson(res, 200, { ok: true, projects });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/project/switch")) {
      const body = await readJsonBody(req);
      await switchProject(body.projectName);
      invalidateScanCache();
      const projects = await scanProjects();
      sendJson(res, 200, { ok: true, projects });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/docker/start")) {
      const body = await readJsonBody(req);
      if (body.stopOthers) {
        await stopOtherDockerProjects(body.projectName);
      }
      await startProjectDocker(body.projectName);
      invalidateScanCache();
      const projects = await scanProjects();
      sendJson(res, 200, { ok: true, projects });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/docker/stop-all")) {
      await stopAllProjects();
      invalidateScanCache();
      const projects = await scanProjects();
      sendJson(res, 200, { ok: true, projects });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/docker/stop")) {
      const body = await readJsonBody(req);
      const { selfStopping } = await stopProject(body.projectName);
      if (selfStopping) {
        sendJson(res, 200, { ok: true, selfStopping: true });
        return true;
      }
      invalidateScanCache();
      const projects = await scanProjects();
      sendJson(res, 200, { ok: true, projects });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/docker/run-command")) {
      const body = await readJsonBody(req);
      const procId = runDockerServiceCommand(
        body.projectName,
        body.service,
        body.command
      );
      sendJson(res, 200, {
        ok: true,
        procId,
        processes: state.getProcessList(),
      });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/open/phpstorm")) {
      const body = await readJsonBody(req);
      openInPhpStorm(body.projectName);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/open/chrome")) {
      const body = await readJsonBody(req);
      openInChrome(body.projectName, body.chromeProfile, body.urls || []);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/open/terminal")) {
      const body = await readJsonBody(req);
      openInTerminal(body.projectName, body.service, body.workingDir);
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/open/ssh")) {
      const body = await readJsonBody(req);
      openSshSession(body.projectName, body.ssh || {});
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/ssh/test")) {
      const body = await readJsonBody(req);
      const result = await testSshConnection(body.projectName, body.ssh || {});
      sendJson(res, 200, result);
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/window/close")) {
      try {
        await execFileAsync("wmctrl", ["-c", "Orchestrator"]);
      } catch {
        // ignore if wmctrl not installed
      }
      sendJson(res, 200, { ok: true });
      return true;
    }

    if (req.method === "POST" && url.startsWith("/api/command/kill")) {
      const body = await readJsonBody(req);
      const item = state.processes.get(body.processId);
      if (item && item.info.running) {
        const pid = item.info.pid || item.proc.pid;
        if (pid) {
          try {
            process.kill(-pid, "SIGTERM");
          } catch {
            try {
              item.proc.kill("SIGTERM");
            } catch {
              // ignore
            }
          }
        } else {
          item.proc.kill("SIGTERM");
        }
        item.info.running = false;
        state.addLog(item.info.project, "system", `Stopped [${item.info.label}]`);
      }
      invalidateScanCache();
      const projects = await scanProjects();
      sendJson(res, 200, { ok: true, processes: state.getProcessList(), projects });
      return true;
    }

    sendJson(res, 404, { error: "API route not found" });
    return true;
  } catch (err: any) {
    console.error("API Error:", err);
    sendJson(res, 500, { error: err?.message || "Internal server error" });
    return true;
  }
}
