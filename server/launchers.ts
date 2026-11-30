import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { getProjectsRoot, loadSavedConfigs, loadSettings, saveProjectConfig } from "./config.ts";
import {
  startProjectDocker,
  stopOtherDockerProjects,
  stopProjectDocker,
} from "./docker.ts";
import {
  findExecutable,
  resolveBrowserConfig,
  resolveIdeBin,
} from "./ide-browser.ts";
import { invalidateScanCache, scanProjects } from "./scanner.ts";
import {
  isSelfProjectPath,
  spawnProjectServer,
  stopAllProjectServers,
  stopProjectServers,
  stopSelfApp,
} from "./servers.ts";
import { state } from "./state.ts";
import type { TerminalChoice } from "./types.ts";

export function spawnTerminalWindow(cwd: string, bashCommand: string) {
  const settings = loadSettings();
  const terminal: TerminalChoice = settings.terminal || "auto";

  const launch = (bin: string, args: string[]) => {
    const child = spawn(bin, args, {
      cwd,
      detached: true,
      stdio: "ignore",
    });
    child.unref();
  };

  if (terminal === "custom" && settings.terminalCustomCommand?.trim()) {
    const parts = settings.terminalCustomCommand.trim().split(/\s+/).filter(Boolean);
    const bin = parts[0];
    if (bin) {
      launch(bin, [...parts.slice(1), "bash", "-c", bashCommand]);
      return;
    }
  }

  if (terminal !== "auto") {
    switch (terminal) {
      case "ptyxis": {
        const bin = findExecutable(["/usr/bin/ptyxis", "ptyxis"]);
        launch(bin, ["--new-window", "--working-directory", cwd, "--", "bash", "-c", bashCommand]);
        return;
      }
      case "gnome-terminal": {
        const bin = findExecutable(["/usr/bin/gnome-terminal", "gnome-terminal"]);
        launch(bin, ["--working-directory", cwd, "--", "bash", "-c", bashCommand]);
        return;
      }
      case "konsole": {
        const bin = findExecutable(["/usr/bin/konsole", "konsole"]);
        launch(bin, ["--workdir", cwd, "-e", "bash", "-c", bashCommand]);
        return;
      }
      case "kitty": {
        const bin = findExecutable(["/usr/bin/kitty", path.join(os.homedir(), ".local", "bin", "kitty"), "kitty"]);
        launch(bin, ["--directory", cwd, "bash", "-c", bashCommand]);
        return;
      }
      case "alacritty": {
        const bin = findExecutable(["/usr/bin/alacritty", "/snap/bin/alacritty", "alacritty"]);
        launch(bin, ["--working-directory", cwd, "-e", "bash", "-c", bashCommand]);
        return;
      }
      case "wezterm": {
        const bin = findExecutable(["/usr/bin/wezterm", "wezterm"]);
        launch(bin, ["start", "--cwd", cwd, "--", "bash", "-c", bashCommand]);
        return;
      }
      case "tilix": {
        const bin = findExecutable(["/usr/bin/tilix", "tilix"]);
        launch(bin, ["--working-directory", cwd, "-e", `bash -c ${JSON.stringify(bashCommand)}`]);
        return;
      }
      case "xfce4-terminal": {
        const bin = findExecutable(["/usr/bin/xfce4-terminal", "xfce4-terminal"]);
        launch(bin, ["--working-directory", cwd, "-x", "bash", "-c", bashCommand]);
        return;
      }
      case "xterm": {
        const bin = findExecutable(["/usr/bin/xterm", "xterm"]);
        launch(bin, ["-e", "bash", "-c", bashCommand]);
        return;
      }
    }
  }

  // Auto-detect installed Ubuntu terminal emulator
  if (fs.existsSync("/usr/bin/ptyxis")) {
    launch("/usr/bin/ptyxis", ["--new-window", "--working-directory", cwd, "--", "bash", "-c", bashCommand]);
  } else if (fs.existsSync("/usr/bin/gnome-terminal")) {
    launch("/usr/bin/gnome-terminal", ["--working-directory", cwd, "--", "bash", "-c", bashCommand]);
  } else if (fs.existsSync("/usr/bin/konsole")) {
    launch("/usr/bin/konsole", ["--workdir", cwd, "-e", "bash", "-c", bashCommand]);
  } else if (fs.existsSync("/usr/bin/kitty")) {
    launch("/usr/bin/kitty", ["--directory", cwd, "bash", "-c", bashCommand]);
  } else if (fs.existsSync("/usr/bin/alacritty")) {
    launch("/usr/bin/alacritty", ["--working-directory", cwd, "-e", "bash", "-c", bashCommand]);
  } else {
    launch("x-terminal-emulator", ["-e", `bash -c ${JSON.stringify(bashCommand)}`]);
  }
}

export function openInPhpStorm(projectName: string) {
  const projectPath = path.join(getProjectsRoot(), projectName);
  const projectConfig = loadSavedConfigs()[projectName];
  const { bin, extraArgs, label } = resolveIdeBin(
    projectConfig?.ide,
    projectConfig?.ideCustomCommand
  );
  state.addLog(projectName, "system", `Opening ${label} at ${projectPath}...`);
  const child = spawn(bin, [...extraArgs, projectPath], {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export function openInTerminal(projectName: string, service?: string, workingDir?: string) {
  const projectPath = path.join(getProjectsRoot(), projectName);
  const targetCwd =
    workingDir && workingDir !== "." ? path.join(projectPath, workingDir) : projectPath;

  const bashCmd = service
    ? `cd ${JSON.stringify(projectPath)} && docker compose exec ${service} sh -c "command -v bash >/dev/null && exec bash || exec sh"; exec bash`
    : `cd ${JSON.stringify(targetCwd)} && exec bash`;

  spawnTerminalWindow(targetCwd, bashCmd);

  state.addLog(
    projectName,
    "system",
    service
      ? `Opened terminal shell in container '${service}'`
      : `Opened terminal at ${targetCwd}`
  );
}

export function openSshSession(
  projectName: string,
  sshConfig: { command: string; password?: string; label?: string }
) {
  const projectPath = path.join(getProjectsRoot(), projectName);
  const rawCmd = (sshConfig.command || "").trim();
  if (!rawCmd) return;

  const sshCmd = /^ssh\b/i.test(rawCmd) ? rawCmd : `ssh ${rawCmd}`;
  const password = sshConfig.password || "";
  const titleLabel = sshConfig.label ? `${sshConfig.label} (${sshCmd})` : sshCmd;

  // Temp script ensures password isn't leaked in terminal process arguments and auto-cleans up
  const scriptId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpScript = path.join(os.tmpdir(), `orchestrator-ssh-${scriptId}.sh`);

  let scriptBody = `#!/usr/bin/env bash
rm -f -- "$0"
echo -e "\\033[1;32m==> [${projectName}] Connecting via SSH: ${titleLabel.replace(/"/g, '\\"')}\\033[0m"
`;

  if (password.length > 0) {
    const escapedPassForExpect = JSON.stringify(password);
    scriptBody += `export ORCH_SSH_PASS=${escapedPassForExpect}
if command -v sshpass >/dev/null 2>&1; then
  sshpass -e ${sshCmd}
elif command -v expect >/dev/null 2>&1; then
  expect -c '
    set timeout -1
    spawn ${sshCmd.replace(/'/g, "'\\''")}
    expect {
      "Are you sure you want to continue connecting" {
        send "yes\\r"
        exp_continue
      }
      -nocase "*password:*" {
        send "$env(ORCH_SSH_PASS)\\r"
        interact
      }
      eof
    }
  '
else
  echo -e "\\033[1;33mNote: Install sshpass or expect for automatic password entry. Password copied to prompt fallback.\\033[0m"
  ${sshCmd}
fi
unset ORCH_SSH_PASS
`;
  } else {
    scriptBody += `${sshCmd}\n`;
  }

  scriptBody += `echo ""
echo -e "\\033[1;30m[SSH session ended. Press Enter to close or continue in local shell]\\033[0m"
exec bash
`;

  fs.writeFileSync(tmpScript, scriptBody, { mode: 0o700 });

  spawnTerminalWindow(projectPath, `bash ${JSON.stringify(tmpScript)}`);

  state.addLog(projectName, "system", `Launched SSH terminal: ${titleLabel}`);
}

export async function testSshConnection(
  projectName: string,
  sshConfig: { command: string; password?: string; label?: string }
): Promise<{ ok: boolean; message: string }> {
  const rawCmd = (sshConfig.command || "").trim();
  if (!rawCmd) {
    return { ok: false, message: "SSH command is empty." };
  }

  const sshBase = /^ssh\b/i.test(rawCmd) ? rawCmd : `ssh ${rawCmd}`;
  const password = sshConfig.password || "";
  const testTitle = sshConfig.label ? `${sshConfig.label} (${sshBase})` : sshBase;

  state.addLog(projectName, "system", `Testing SSH connection: ${testTitle}...`);

  const scriptId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tmpScript = path.join(os.tmpdir(), `orchestrator-ssh-test-${scriptId}.sh`);

  let scriptBody = `#!/usr/bin/env bash
rm -f -- "$0"
`;

  if (password.length > 0) {
    scriptBody += `export ORCH_SSH_PASS=${JSON.stringify(password)}
if command -v sshpass >/dev/null 2>&1; then
  sshpass -e ${sshBase} -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "echo ORCHESTRATOR_SSH_OK"
elif command -v expect >/dev/null 2>&1; then
  expect -c '
    set timeout 10
    spawn ${sshBase.replace(/'/g, "'\\''")} -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "echo ORCHESTRATOR_SSH_OK"
    expect {
      "Are you sure you want to continue connecting" {
        send "yes\\r"
        exp_continue
      }
      -nocase "*password:*" {
        send "$env(ORCH_SSH_PASS)\\r"
        exp_continue
      }
      "ORCHESTRATOR_SSH_OK" {
        exit 0
      }
      timeout {
        puts "Connection timed out"
        exit 1
      }
      eof {
        catch wait result
        exit [lindex $result 3]
      }
    }
  '
else
  ${sshBase} -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "echo ORCHESTRATOR_SSH_OK"
fi
`;
  } else {
    scriptBody += `${sshBase} -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new "echo ORCHESTRATOR_SSH_OK"\n`;
  }

  fs.writeFileSync(tmpScript, scriptBody, { mode: 0o700 });

  return await new Promise<{ ok: boolean; message: string }>((resolve) => {
    const proc = spawn("bash", [tmpScript]);
    let output = "";

    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {
        // ignore
      }
      state.addLog(projectName, "stderr", `SSH test timed out for ${testTitle}`);
      resolve({ ok: false, message: "Connection timed out after 12s." });
    }, 12000);

    proc.stdout.on("data", (d) => {
      output += d.toString();
    });
    proc.stderr.on("data", (d) => {
      output += d.toString();
    });

    proc.on("close", (code) => {
      clearTimeout(timer);
      try {
        if (fs.existsSync(tmpScript)) fs.unlinkSync(tmpScript);
      } catch {
        // ignore
      }

      const cleaned = output
        .replace(/spawn ssh[^\r\n]*/g, "")
        .replace(/[^\r\n]*password:[^\r\n]*/gi, "")
        .replace(/ORCHESTRATOR_SSH_OK/g, "")
        .trim();

      if (code === 0 || output.includes("ORCHESTRATOR_SSH_OK")) {
        const msg = "SSH connection verified.";
        state.addLog(projectName, "system", `SSH test succeeded: ${testTitle}`);
        resolve({ ok: true, message: msg });
      } else {
        const errLine =
          cleaned
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(-1)[0] || `Exited with code ${code}`;
        state.addLog(projectName, "stderr", `SSH test failed (${testTitle}): ${errLine}`);
        resolve({ ok: false, message: errLine });
      }
    });
  });
}

export function openInChrome(projectName: string, profileDirectory: string, urls: string[]) {
  const cleanUrls = urls.filter((u) => u && u.trim().length > 0);
  if (cleanUrls.length === 0) return;

  const { bin, extraArgs, supportsProfiles, label, disabled } =
    resolveBrowserConfig(projectName);

  if (disabled || !bin) {
    state.addLog(
      projectName,
      "system",
      `Browser launch skipped for ${projectName} (configured as No Browser).`
    );
    return;
  }

  state.addLog(
    projectName,
    "system",
    supportsProfiles
      ? `Opening ${label} (profile: ${profileDirectory}) -> ${cleanUrls.join(", ")}`
      : `Opening ${label} -> ${cleanUrls.join(", ")}`
  );

  if (bin.endsWith("xdg-open")) {
    for (const url of cleanUrls) {
      const child = spawn(bin, [url], {
        detached: true,
        stdio: "ignore",
      });
      child.unref();
    }
    return;
  }

  const args = supportsProfiles
    ? [...extraArgs, `--profile-directory=${profileDirectory || "Default"}`, "--new-window", ...cleanUrls]
    : [...extraArgs, ...cleanUrls];
  const child = spawn(bin, args, {
    detached: true,
    stdio: "ignore",
  });
  child.unref();
}

export function runDockerServiceCommand(
  projectName: string,
  service: string,
  command: string
): string {
  const projectPath = path.join(getProjectsRoot(), projectName);
  const cleanCmd = (command || "").trim();
  const procId = `${projectName}:docker-${service}:${Date.now()}`;
  const isWpCliService =
    service.toLowerCase().includes("wpcli") || service.toLowerCase() === "wp";

  const label = isWpCliService ? `wp ${cleanCmd}` : `${service}: ${cleanCmd}`;
  let spawnArgs: string[];

  if (isWpCliService) {
    const cleanWpArgs = cleanCmd.replace(/^wp\s+/i, "");
    spawnArgs = [
      "compose",
      "run",
      "--rm",
      "-T",
      service,
      "sh",
      "-c",
      `wp ${cleanWpArgs}`,
    ];
  } else {
    spawnArgs = [
      "compose",
      "exec",
      "-T",
      service,
      "sh",
      "-c",
      `${cleanCmd} || exit $?`,
    ];
  }

  state.addLog(projectName, "system", `Running [${label}]...`);

  const proc = spawn("docker", spawnArgs, { cwd: projectPath });
  const info = {
    id: procId,
    project: projectName,
    label,
    command: cleanCmd,
    workingDir: ".",
    pid: proc.pid,
    running: true,
  };

  state.processes.set(procId, { proc, info });

  proc.stdout.on("data", (d) =>
    state.addLog(projectName, "stdout", `[${label}] ${d.toString()}`)
  );
  proc.stderr.on("data", (d) =>
    state.addLog(projectName, "stderr", `[${label}] ${d.toString()}`)
  );
  proc.on("close", (code) => {
    info.running = false;
    state.addLog(projectName, "system", `[${label}] finished (exit code ${code})`);
  });

  return procId;
}

/**
 * Checks whether an HTTP(S) URL is accepting connections and returning a non-502/503/504 response.
 */
function probeUrlReadiness(targetUrl: string, timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    let parsed: URL;
    try {
      parsed = new URL(targetUrl);
    } catch {
      resolve(true);
      return;
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      resolve(true);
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
        res.resume();
        const status = res.statusCode || 0;
        if (status === 502 || status === 503 || status === 504) {
          resolve(false);
        } else {
          resolve(status > 0);
        }
      }
    );

    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });

    req.on("error", () => {
      resolve(false);
    });

    req.end();
  });
}

/**
 * Waits for the primary project URL(s) to respond before launching the browser,
 * preventing "Connection Refused" or 502 pages while Docker containers or dev servers are still booting.
 */
async function waitForProjectUrlsReady(
  projectName: string,
  urls: string[],
  maxWaitMs = 25000
): Promise<void> {
  const cleanUrls = urls
    .map((u) => u?.trim())
    .filter((u): u is string => Boolean(u && /^https?:\/\//i.test(u)));
  if (cleanUrls.length === 0) return;

  const primaryUrl = cleanUrls[0];
  if (await probeUrlReadiness(primaryUrl, 1200)) {
    return;
  }

  state.addLog(
    projectName,
    "system",
    `Waiting for service at ${primaryUrl} to become ready before opening browser...`
  );

  const startedAt = Date.now();
  while (Date.now() - startedAt < maxWaitMs) {
    await new Promise((r) => setTimeout(r, 750));
    if (await probeUrlReadiness(primaryUrl, 1500)) {
      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      state.addLog(
        projectName,
        "system",
        `Service at ${primaryUrl} is ready (${elapsedSec}s).`
      );
      return;
    }
  }

  state.addLog(
    projectName,
    "system",
    `Timed out waiting for ${primaryUrl} after ${Math.round(maxWaitMs / 1000)}s — opening browser anyway.`
  );
}

export async function switchProject(projectName: string) {
  invalidateScanCache();
  const projects = await scanProjects();
  const project = projects.find((p) => p.name === projectName);
  if (!project) {
    throw new Error(`Project ${projectName} not found`);
  }

  const cfg = project.config;
  state.addLog(projectName, "system", `=== Activating ${projectName} ===`);

  if (project.hasDockerCompose && cfg.stopOthersOnSwitch) {
    await stopOtherDockerProjects(projectName);
  }

  let startedServices = false;
  let waitedForUrls = false;

  if (
    project.hasDockerCompose &&
    cfg.startDockerOnSwitch &&
    project.runningContainers.length === 0
  ) {
    await startProjectDocker(projectName);
    startedServices = true;
  }

  const effectiveServerCmd = (
    cfg.serverCommand ||
    project.detectedServerCommand ||
    ""
  ).trim();

  if (effectiveServerCmd && project.runningServers.length === 0) {
    spawnProjectServer(projectName, effectiveServerCmd);
    startedServices = true;
  }

  if (cfg.openPhpStormOnSwitch) {
    openInPhpStorm(projectName);
  }

  if (cfg.openChromeOnSwitch && cfg.browser !== "none") {
    const urls = (cfg.urls && cfg.urls.length > 0 ? cfg.urls : project.detectedUrls).filter(
      (u) => u && u.trim().length > 0
    );
    if (urls.length > 0) {
      if (startedServices || project.hasDockerCompose) {
        await waitForProjectUrlsReady(projectName, urls);
        waitedForUrls = true;
      }
      openInChrome(projectName, cfg.chromeProfile || "Default", urls);
    }
  }

  if (startedServices && !waitedForUrls) {
    await new Promise((r) => setTimeout(r, 350));
  }

  saveProjectConfig(projectName, { ...cfg, lastOpenedAt: Date.now() });
}

export async function stopProject(
  projectName: string
): Promise<{ selfStopping: boolean }> {
  const projectPath = path.join(getProjectsRoot(), projectName);
  if (isSelfProjectPath(projectPath)) {
    stopSelfApp();
    return { selfStopping: true };
  }

  invalidateScanCache();
  const projects = await scanProjects();
  const project = projects.find((p) => p.name === projectName);

  if (project && project.runningContainers.length > 0) {
    await stopProjectDocker(projectName);
  }
  await stopProjectServers(projectName);
  return { selfStopping: false };
}

export async function stopAllProjects() {
  await stopOtherDockerProjects();
  await stopAllProjectServers();
}
