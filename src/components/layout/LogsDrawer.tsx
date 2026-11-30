import { useEffect, useRef } from "react";
import type { ActiveProcessInfo, LogEntry } from "../../types";

export function LogsDrawer({
  logs,
  processes,
  onKillProcess,
  onClearLogs,
  onHide,
}: {
  logs: LogEntry[];
  processes: ActiveProcessInfo[];
  onKillProcess: (processId: string) => void;
  onClearLogs: () => void;
  onHide: () => void;
}) {
  const logsContainerRef = useRef<HTMLDivElement>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logsContainerRef.current) {
      logsContainerRef.current.scrollTop = logsContainerRef.current.scrollHeight;
    }
    logsEndRef.current?.scrollIntoView({ block: "end" });
  }, [logs]);

  return (
    <div className="h-56 bg-th-bg-input border-t border-th-border flex flex-col shrink-0">
      <div className="px-4 py-1.5 bg-th-bg-panel border-b border-th-border flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-th-text-main">
            Task & Docker Output Log
          </span>
          {processes.map((proc) => (
            <span
              key={proc.id}
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-th-bg-card border border-th-border text-[11px]"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  proc.running ? "bg-th-highlight" : "bg-[#484f58]"
                }`}
              />
              <span>
                {proc.project}
                {proc.workingDir && proc.workingDir !== "."
                  ? ` (${proc.workingDir})`
                  : ""}
                : {proc.command}
              </span>
              {proc.running && (
                <button
                  onClick={() => onKillProcess(proc.id)}
                  className="text-th-danger hover:underline ml-1 cursor-pointer"
                >
                  Stop
                </button>
              )}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onClearLogs}
            className="text-th-text-muted hover:text-white cursor-pointer"
          >
            Clear
          </button>
          <button
            onClick={onHide}
            className="text-th-text-muted hover:text-white cursor-pointer"
          >
            Hide
          </button>
        </div>
      </div>
      <div
        ref={logsContainerRef}
        className="flex-1 p-3 overflow-y-auto font-mono text-xs space-y-1"
      >
        {logs.length === 0 ? (
          <div className="text-[#484f58]">
            No output yet. When you run WP-CLI, npm run dev/build, or start/stop Docker, live output appears here.
          </div>
        ) : (
          logs.map((entry) => (
            <div key={entry.id} className="flex items-start gap-2">
              <span className="text-[#484f58] shrink-0">{entry.timestamp}</span>
              <span className="text-th-highlight shrink-0">[{entry.project}]</span>
              <span
                className={
                  entry.stream === "stderr"
                    ? "text-th-danger break-all"
                    : entry.stream === "system"
                    ? "text-th-highlight break-all"
                    : "text-th-text-main break-all"
                }
              >
                {entry.line}
              </span>
            </div>
          ))
        )}
        <div ref={logsEndRef} />
      </div>
    </div>
  );
}
