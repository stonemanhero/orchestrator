import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { getProjectsRoot } from "./config.ts";
import { state } from "./state.ts";
import type { RunningServer } from "./types.ts";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SELF_APP_ROOT = path.resolve(__dirname, "..");

export function isSelfProjectPath(projectPath: string): boolean {
  return path.resolve(projectPath) === SELF_APP_ROOT;
}

export function getSelfProjectName(projectsRoot: string): string | null {
  return extractProjectNameFromPath(SELF_APP_ROOT, path.resolve(projectsRoot));
}

export function stopSelfApp() {
  const cliScript = path.join(SELF_APP_ROOT, "orchestrator");
  state.addLog(
    path.basename(SELF_APP_ROOT),
    "system",
    "Stopping Orchestrator app and daemon..."
  );

  setTimeout(() => {
    try {
      if (fs.existsSync(cliScript)) {
        const child = spawn("bash", [cliScript, "stop"], {
          cwd: SELF_APP_ROOT,
          detached: true,
          stdio: "ignore",
        });
        child.unref();
      } else {
        const child = spawn(
          "bash",
          [
            "-c",
            'pkill -f "target/release/orchestrator" 2>/dev/null || true; wmctrl -c "Orchestrator" 2>/dev/null || true',
          ],
          { detached: true, stdio: "ignore" }
        );
        child.unref();
      }
    } catch {
      // ignore
    }
    setTimeout(() => {
      process.exit(0);
    }, 250);
  }, 250);
}

const IGNORED_PROC_NAMES = new Set([
  "phpstorm",
  "webstorm",
  "idea",
  "pycharm",
  "goland",
  "clion",
  "rubymine",
  "rider",
  "rustrover",
  "code",
  "cursor",
  "windsurf",
  "zed",
  "zed-editor",
  "sublime_text",
  "agy_acp_server.",
  "agy_acp_server",
  "cef_server",
  "localharness_ex",
  "localharness",
  "docker-proxy",
  "containerd",
  "systemd",
  "sshd",
  "cupsd",
  "gnome-remote-de",
  "chrome",
  "google-chrome",
  "firefox",
  "brave",
  "chromium",
  "vivaldi",
  "orchestrator",
]);

function extractProjectNameFromPath(
  candidatePath: string,
  resolvedRoot: string
): string | null {
  if (!candidatePath) return null;
  const resolved = path.resolve(candidatePath);
  const prefix = resolvedRoot.endsWith(path.sep)
    ? resolvedRoot
    : resolvedRoot + path.sep;
  if (!resolved.startsWith(prefix)) return null;
  const rel = resolved.slice(prefix.length);
  const firstSeg = rel.split(path.sep)[0];
  return firstSeg || null;
}

/**
 * Scans running local servers belonging to projects inside `projectsRoot`:
 * 1. Managed server processes started by Orchestrator (`state.processes`).
 * 2. External listening TCP server processes (`ss -tlnp`) whose cwd or cmdline
 *    points inside a project directory (excluding IDEs).
 * 3. Orchestrator itself if its workspace sits inside `projectsRoot`.
 */
export async function getRunningProjectServers(
  projectsRoot: string
): Promise<Map<string, RunningServer[]>> {
  const result = new Map<string, RunningServer[]>();
  const seenPids = new Set<number>();
  const resolvedRoot = path.resolve(projectsRoot);

  const pushServer = (projectName: string, srv: RunningServer) => {
    let list = result.get(projectName);
    if (!list) {
      list = [];
      result.set(projectName, list);
    }
    list.push(srv);
  };

  // Include Orchestrator itself as running so the user can see its status and stop it
  const selfProjectName = getSelfProjectName(resolvedRoot);
  if (selfProjectName) {
    seenPids.add(process.pid);
    pushServer(selfProjectName, {
      pid: process.pid,
      name: "orchestrator-app",
      port: Number(process.env.PORT || 1420),
      command: "./orchestrator",
      managed: false,
    });
  }

  // 1. Include running managed server processes spawned by Orchestrator
  for (const [, entry] of state.processes.entries()) {
    if (!entry.info.running) continue;
    const pid = entry.info.pid || 0;
    if (pid > 0) seenPids.add(pid);
    pushServer(entry.info.project, {
      pid,
      name: entry.info.label || "Server",
      command: entry.info.command,
      managed: true,
      processId: entry.info.id,
    });
  }

  // 2. Scan listening TCP servers via `ss -tlnp`
  try {
    const { stdout } = await execFileAsync("ss", ["-tlnp"], { timeout: 2000 });
    const lines = stdout.split("\n");
    for (const line of lines) {
      if (!line.includes("users:(")) continue;

      // Parse local address port (4th whitespace-delimited column)
      const cols = line.trim().split(/\s+/);
      const localAddr = cols[3] || "";
      const portMatch = localAddr.match(/:(\d+)$/);
      const port = portMatch ? Number(portMatch[1]) : undefined;

      // Parse all ("proc",pid=123,fd=4) entries
      const procRegex = /\("([^"]+)",pid=(\d+)/g;
      let match: RegExpExecArray | null;
      while ((match = procRegex.exec(line)) !== null) {
        const procName = match[1];
        const pid = Number(match[2]);
        if (!pid || pid === process.pid || pid === process.ppid) continue;
        if (seenPids.has(pid)) continue;
        if (IGNORED_PROC_NAMES.has(procName.toLowerCase())) continue;

        let cwd = "";
        let cmdline = "";
        try {
          cwd = fs.readlinkSync(`/proc/${pid}/cwd`);
        } catch {
          // ignore
        }
        try {
          const raw = fs.readFileSync(`/proc/${pid}/cmdline`, "utf-8");
          cmdline = raw.split("\0").filter(Boolean).join(" ");
        } catch {
          // ignore
        }

        const lowerCmd = cmdline.toLowerCase();
        // Never treat Orchestrator itself or IDE / language servers as project servers
        if (
          lowerCmd.includes("prod-server") ||
          lowerCmd.includes("target/release/orchestrator") ||
          lowerCmd.includes("jetbrains") ||
          lowerCmd.includes("vscode-server") ||
          lowerCmd.includes("tsserver") ||
          lowerCmd.includes("eslint")
        ) {
          continue;
        }

        let matchedProject = extractProjectNameFromPath(cwd, resolvedRoot);
        if (!matchedProject && cmdline) {
          const args = cmdline.split(/\s+/);
          for (const arg of args) {
            if (arg.startsWith(resolvedRoot + path.sep)) {
              matchedProject = extractProjectNameFromPath(arg, resolvedRoot);
              if (matchedProject) break;
            }
          }
        }

        if (!matchedProject) continue;
        seenPids.add(pid);
        pushServer(matchedProject, {
          pid,
          name: procName,
          port,
          command: cmdline || procName,
          managed: false,
        });
      }
    }
  } catch {
    // ignore if `ss` is unavailable
  }

  return result;
}

export function spawnProjectServer(projectName: string, command: string): string {
  const projectPath = path.join(getProjectsRoot(), projectName);
  const procId = `server:${projectName}:${Date.now()}`;

  state.addLog(projectName, "system", `Starting server in ${projectPath}: ${command}`);

  const proc = spawn("bash", ["-c", command], {
    cwd: projectPath,
    detached: true,
  });

  const info = {
    id: procId,
    project: projectName,
    label: "Server",
    command,
    workingDir: ".",
    pid: proc.pid,
    running: true,
  };

  state.processes.set(procId, { proc, info });

  proc.stdout?.on("data", (d) =>
    state.addLog(projectName, "stdout", d.toString())
  );
  proc.stderr?.on("data", (d) =>
    state.addLog(projectName, "stderr", d.toString())
  );
  proc.on("close", (code) => {
    info.running = false;
    state.addLog(projectName, "system", `Server exited (code ${code})`);
  });

  return procId;
}

function killPidSafely(pid: number) {
  if (!pid || pid === process.pid || pid === process.ppid) return;
  try {
    // Try killing the whole process group first (for detached shells spawning child servers)
    process.kill(-pid, "SIGTERM");
  } catch {
    try {
      process.kill(pid, "SIGTERM");
    } catch {
      // already exited
    }
  }
}

export async function stopProjectServers(projectName: string): Promise<boolean> {
  let stoppedAny = false;

  // 1. Stop managed processes belonging to this project
  for (const [, entry] of state.processes.entries()) {
    if (entry.info.project === projectName && entry.info.running) {
      const pid = entry.info.pid || entry.proc.pid;
      if (pid) {
        killPidSafely(pid);
      } else {
        try {
          entry.proc.kill("SIGTERM");
        } catch {
          // ignore
        }
      }
      entry.info.running = false;
      stoppedAny = true;
      state.addLog(projectName, "system", `Stopped server: ${entry.info.command}`);
    }
  }

  // 2. Stop detected external listening server PIDs belonging to this project
  const runningMap = await getRunningProjectServers(getProjectsRoot());
  const detected = runningMap.get(projectName) || [];
  for (const srv of detected) {
    if (srv.pid) {
      killPidSafely(srv.pid);
      stoppedAny = true;
      state.addLog(
        projectName,
        "system",
        `Stopped server process ${srv.name} (PID ${srv.pid}${srv.port ? `, port ${srv.port}` : ""})`
      );
    }
  }

  if (stoppedAny) {
    await new Promise((r) => setTimeout(r, 350));
  }

  return stoppedAny;
}

export async function stopAllProjectServers(exceptProjectName?: string): Promise<void> {
  let stoppedAny = false;
  const selfProjectName = getSelfProjectName(getProjectsRoot());

  for (const [, entry] of state.processes.entries()) {
    if (!entry.info.running) continue;
    if (exceptProjectName && entry.info.project === exceptProjectName) continue;
    if (selfProjectName && entry.info.project === selfProjectName) continue;
    const pid = entry.info.pid || entry.proc.pid;
    if (pid) {
      killPidSafely(pid);
    } else {
      try {
        entry.proc.kill("SIGTERM");
      } catch {
        // ignore
      }
    }
    entry.info.running = false;
    stoppedAny = true;
    state.addLog(entry.info.project, "system", `Stopped server: ${entry.info.command}`);
  }

  const runningMap = await getRunningProjectServers(getProjectsRoot());
  for (const [projName, servers] of runningMap.entries()) {
    if (exceptProjectName && projName === exceptProjectName) continue;
    if (selfProjectName && projName === selfProjectName) continue;
    for (const srv of servers) {
      if (srv.pid && srv.pid !== process.pid && srv.pid !== process.ppid) {
        killPidSafely(srv.pid);
        stoppedAny = true;
        state.addLog(
          projName,
          "system",
          `Stopped server process ${srv.name} (PID ${srv.pid}${srv.port ? `, port ${srv.port}` : ""})`
        );
      }
    }
  }

  if (stoppedAny) {
    await new Promise((r) => setTimeout(r, 350));
  }
}
