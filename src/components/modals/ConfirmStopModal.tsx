import { AlertTriangle } from "lucide-react";
import { BTN_RED } from "../../constants/options";
import type { ConfirmAction } from "../../types";

export function ConfirmStopModal({
  confirmAction,
  onCancel,
  onConfirm,
}: {
  confirmAction: ConfirmAction;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      onClick={onCancel}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-md bg-th-danger-border/20 border border-th-danger-border text-th-danger shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-white">Are you sure?</h3>
            {confirmAction.type === "stop-one" ? (
              confirmAction.project.isSelfApp ? (
                <p className="text-xs text-th-text-muted leading-relaxed">
                  Stop{" "}
                  <span className="font-semibold text-white">
                    {confirmAction.project.name}
                  </span>
                  ? This will close the Orchestrator app window and shut down its
                  background daemon.
                </p>
              ) : (
                <p className="text-xs text-th-text-muted leading-relaxed">
                  Stop all running containers and servers for{" "}
                  <span className="font-semibold text-white">
                    {confirmAction.project.name}
                  </span>
                  ?
                </p>
              )
            ) : (
              <p className="text-xs text-th-text-muted leading-relaxed">
                Stop all running containers and servers across{" "}
                <span className="font-semibold text-white">
                  {confirmAction.projectNames.join(", ")}
                </span>
                ?
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-th-border">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`h-8 px-3.5 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_RED}`}
          >
            {confirmAction.type === "stop-one"
              ? `Yes, Stop ${confirmAction.project.name}`
              : "Yes, Stop All"}
          </button>
        </div>
      </div>
    </div>
  );
}
