import { RefreshCw, StickyNote, X } from "lucide-react";
import { BTN_GREEN } from "../../constants/options";

export function NotesModal({
  projectName,
  notesDraft,
  setNotesDraft,
  saving,
  onSave,
  onClose,
}: {
  projectName: string;
  notesDraft: string;
  setNotesDraft: (val: string) => void;
  saving?: boolean;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-3 border-b border-th-border pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-th-accent/20 border border-th-accent text-th-highlight shrink-0">
              <StickyNote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Notes — {projectName}
              </h3>
              <p className="text-[11px] text-th-text-muted">
                Saved locally in ~/.config/orchestrator/projects.json
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-th-text-muted hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <textarea
          value={notesDraft}
          onChange={(e) => setNotesDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              onSave();
            } else if (e.key === "Escape") {
              onClose();
            }
          }}
          placeholder="Write project notes, credentials, test accounts, URLs, or reminders..."
          rows={9}
          autoFocus
          className="w-full p-3 rounded-md bg-th-bg-input border border-th-border text-xs font-mono text-th-text-main placeholder-[#484f58] focus:outline-none focus:border-th-accent resize-y select-text"
        />

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-th-border">
          <span className="text-[11px] text-[#484f58]">
            Tip: Press Ctrl+Enter to save
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className={`h-8 px-3.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${BTN_GREEN}`}
            >
              {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{saving ? "Saving..." : "Save Notes"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
