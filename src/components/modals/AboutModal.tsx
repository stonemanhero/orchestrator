import { ExternalLink, Info, X } from "lucide-react";
import { API_BASE, BTN_GREEN } from "../../constants/options";

export function AboutModal({
  projectsRoot,
  projectsCount,
  onClose,
}: {
  projectsRoot: string;
  projectsCount: number;
  onClose: () => void;
}) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3 border-b border-th-border pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-md bg-th-accent/20 border border-th-accent text-th-highlight shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-th-text-main">
                Orchestrator
              </h3>
              <p className="text-[11px] text-th-text-muted font-mono">
                Version 1.0.0
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-th-text-muted hover:text-th-text-main transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-th-text-muted leading-relaxed">
          <p className="text-th-text-main">
            Local development project switcher & Docker Compose orchestrator for Ubuntu.
          </p>
          <div className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-1.5 font-mono text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-th-text-muted">Author:</span>
              <span className="text-th-text-main font-semibold">stone</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-th-text-muted">Email:</span>
              <a
                href="mailto:stonemanhero@gmail.com"
                className="text-th-highlight hover:underline select-text"
              >
                stonemanhero@gmail.com
              </a>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-th-text-muted">GitHub:</span>
              <button
                type="button"
                onClick={() =>
                  fetch(`${API_BASE}/api/open/chrome`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      projectName: "orchestrator",
                      chromeProfile: "Default",
                      urls: ["https://github.com/stonemanhero/orchestrator"],
                    }),
                  })
                }
                className="text-th-highlight hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>github.com/stonemanhero/orchestrator</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </button>
            </div>
            <div className="my-1 border-t border-th-border/60" />
            <div className="flex justify-between gap-2">
              <span className="text-th-text-muted">Projects Root:</span>
              <span className="text-th-highlight truncate">{projectsRoot}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-th-text-muted">Config Path:</span>
              <span className="text-th-text-main">~/.config/orchestrator</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-th-text-muted">Total Projects:</span>
              <span className="text-th-text-main">{projectsCount}</span>
            </div>
          </div>
          <p>
            Manage Docker stacks, launch IDE windows, open project-specific browser profiles, connect via SSH, and run background container/host tasks in one click.
          </p>
        </div>

        <div className="flex items-center justify-end pt-2 border-t border-th-border">
          <button
            type="button"
            onClick={onClose}
            className={`h-8 px-4 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_GREEN}`}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
