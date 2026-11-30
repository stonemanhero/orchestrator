import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getProjectsRoot } from "./config.ts";
import { state } from "./state.ts";
import type { RunningContainer } from "./types.ts";

const execFileAsync = promisify(execFile);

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

export async function stopOtherDockerProjects(exceptProjectName?: string): Promise<string[]> {
  const running = await getRunningContainers();
  const dirsToStop = new Set<string>();
  const orphanIds: string[] = [];

  for (const c of running) {
    if (
      exceptProjectName &&
      (c.composeProject === exceptProjectName ||
        (c.workingDir && path.basename(c.workingDir) === exceptProjectName))
    ) {
      continue;
    }
    if (c.workingDir && fs.existsSync(c.workingDir)) {
      dirsToStop.add(c.workingDir);
    } else {
      orphanIds.push(c.id);
    }
  }

  const stoppedProjects: string[] = [];
  for (const dir of dirsToStop) {
    const projName = path.basename(dir);
    state.addLog(projName, "system", `Stopping Docker Compose in ${dir}...`);
    try {
      await execFileAsync("docker", ["compose", "down", "--remove-orphans"], { cwd: dir });
      stoppedProjects.push(projName);
      state.addLog(projName, "system", `Stopped ${projName} containers.`);
    } catch (e: any) {
      state.addLog(projName, "stderr", `Failed stopping ${projName}: ${e.message}`);
    }
  }

  if (orphanIds.length > 0) {
    try {
      await execFileAsync("docker", ["stop", ...orphanIds]);
      state.addLog("docker", "system", `Stopped standalone containers: ${orphanIds.join(", ")}`);
    } catch (e: any) {
      state.addLog("docker", "stderr", `Failed stopping containers: ${e.message}`);
    }
  }

  return stoppedProjects;
}

export async function startProjectDocker(projectName: string): Promise<void> {
  const projectPath = path.join(getProjectsRoot(), projectName);
  state.addLog(projectName, "system", `Running 'docker compose up -d' in ${projectPath}...`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawn("docker", ["compose", "up", "-d"], { cwd: projectPath });
    proc.stdout.on("data", (d) => state.addLog(projectName, "stdout", d.toString()));
    proc.stderr.on("data", (d) => state.addLog(projectName, "stderr", d.toString()));
    proc.on("close", (code) => {
      if (code === 0) {
        state.addLog(projectName, "system", `Docker containers started for ${projectName}.`);
        resolve();
      } else {
        state.addLog(projectName, "stderr", `docker compose up exited with code ${code}`);
        reject(new Error(`docker compose up exited with code ${code}`));
      }
    });
  });
}

export async function stopProjectDocker(projectName: string): Promise<void> {
  const projectPath = path.join(getProjectsRoot(), projectName);
  state.addLog(projectName, "system", `Running 'docker compose down' in ${projectPath}...`);
  await new Promise<void>((resolve, reject) => {
    const proc = spawn("docker", ["compose", "down", "--remove-orphans"], { cwd: projectPath });
    proc.stdout.on("data", (d) => state.addLog(projectName, "stdout", d.toString()));
    proc.stderr.on("data", (d) => state.addLog(projectName, "stderr", d.toString()));
    proc.on("close", (code) => {
      if (code === 0) {
        state.addLog(projectName, "system", `Docker containers stopped for ${projectName}.`);
        resolve();
      } else {
        reject(new Error(`docker compose down exited with code ${code}`));
      }
    });
  });
}
