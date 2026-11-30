import { ChildProcess } from "node:child_process";
import type { ActiveProcessInfo, LogEntry } from "./types.ts";

export class OrchestratorState {
  logs: LogEntry[] = [];
  nextLogId = 1;
  processes = new Map<string, { proc: ChildProcess; info: ActiveProcessInfo }>();

  addLog(project: string, stream: "stdout" | "stderr" | "system", text: string) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    for (const line of lines) {
      this.logs.push({
        id: this.nextLogId++,
        timestamp: new Date().toLocaleTimeString(),
        project,
        stream,
        line,
      });
    }
    if (this.logs.length > 500) {
      this.logs = this.logs.slice(-500);
    }
  }

  getProcessList(): ActiveProcessInfo[] {
    return Array.from(this.processes.values()).map((p) => p.info);
  }
}

export const state = new OrchestratorState();
