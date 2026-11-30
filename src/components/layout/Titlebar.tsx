import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ChevronDown,
  Copy,
  Info,
  LogOut,
  Menu,
  Minus,
  Settings,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { API_BASE } from "../../constants/options";
import type { ProjectInfo } from "../../types";

export function Titlebar({
  selectedProject,
  onOpenSettings,
  onOpenAbout,
}: {
  selectedProject: ProjectInfo | null;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleWindowMinimize = async () => {
    try {
      await getCurrentWindow().minimize();
    } catch {
      // ignore if running in browser
    }
  };

  const handleWindowToggleMaximize = async () => {
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      const max = await win.isMaximized();
      setIsMaximized(max);
    } catch {
      // ignore if running in browser
    }
  };

  const handleWindowClose = async () => {
    setMenuOpen(false);
    try {
      await getCurrentWindow().close();
    } catch {
      try {
        await fetch(`${API_BASE}/api/window/close`, { method: "POST" });
      } catch {
        // ignore
      }
      window.close();
    }
  };

  const handleTitlebarMouseDown = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest("button, input, a, [data-no-drag]")) return;
    if (e.detail === 2) {
      await handleWindowToggleMaximize();
      return;
    }
    try {
      await getCurrentWindow().startDragging();
    } catch {
      // ignore if running in browser
    }
  };

  return (
    <div
      data-tauri-drag-region
      onMouseDown={handleTitlebarMouseDown}
      className="h-9 bg-th-bg-input border-b border-th-border px-2.5 flex items-center justify-between shrink-0 select-none"
    >
      {/* Left: Menu Dropdown (Only Settings, About, Exit) */}
      <div ref={menuRef} className="relative flex items-center gap-2" data-no-drag>
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`h-7 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
            menuOpen
              ? "bg-th-accent/25 border-th-accent text-th-highlight"
              : "bg-th-bg-panel hover:bg-th-bg-card border-th-border text-th-text-main"
          }`}
        >
          <Menu className="w-3.5 h-3.5 text-th-highlight" />
          <span>Menu</span>
          <ChevronDown className="w-3 h-3 text-th-text-muted" />
        </button>

        {menuOpen && (
          <div className="absolute left-0 top-full mt-1 w-48 bg-th-bg-panel border border-th-border rounded-md shadow-2xl z-50 py-1">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenSettings();
              }}
              className="w-full px-3 py-2 text-left text-xs text-th-text-main hover:bg-th-bg-card flex items-center gap-2.5 transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-th-highlight shrink-0" />
              <span>Settings</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenAbout();
              }}
              className="w-full px-3 py-2 text-left text-xs text-th-text-main hover:bg-th-bg-card flex items-center gap-2.5 transition cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-th-highlight shrink-0" />
              <span>About</span>
            </button>

            <div className="my-1 border-t border-th-border" />

            <button
              type="button"
              onClick={handleWindowClose}
              className="w-full px-3 py-2 text-left text-xs text-th-danger hover:bg-th-danger-border/20 flex items-center gap-2.5 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-th-danger shrink-0" />
              <span>Exit</span>
            </button>
          </div>
        )}
      </div>

      {/* Center: Draggable Title */}
      <div className="flex items-center gap-2 text-xs font-semibold text-th-text-muted pointer-events-none">
        <span className="w-2 h-2 rounded-full bg-th-highlight" />
        <span className="text-th-text-main tracking-tight">Orchestrator</span>
        {selectedProject && (
          <>
            <span className="text-th-border">/</span>
            <span className="text-th-highlight font-mono">{selectedProject.name}</span>
          </>
        )}
      </div>

      {/* Right: Minimize, Maximize, Close Window Controls */}
      <div className="flex items-center gap-1" data-no-drag>
        <button
          type="button"
          onClick={handleWindowMinimize}
          title="Minimize"
          className="w-7 h-7 rounded-md hover:bg-th-bg-card text-th-text-muted hover:text-th-text-main flex items-center justify-center transition cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleWindowToggleMaximize}
          title={isMaximized ? "Restore" : "Maximize"}
          className="w-7 h-7 rounded-md hover:bg-th-bg-card text-th-text-muted hover:text-th-text-main flex items-center justify-center transition cursor-pointer"
        >
          {isMaximized ? (
            <Copy className="w-3 h-3" />
          ) : (
            <Square className="w-3 h-3" />
          )}
        </button>
        <button
          type="button"
          onClick={handleWindowClose}
          title="Close"
          className="w-7 h-7 rounded-md hover:bg-th-danger-border/30 text-th-text-muted hover:text-th-danger flex items-center justify-center transition cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
