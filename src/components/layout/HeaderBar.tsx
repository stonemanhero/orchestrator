import {
  ArrowLeft,
  Edit3,
  FolderOpen,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import type { RefObject } from "react";
import { BTN_GREEN, BTN_RED, INPUT_BASE } from "../../constants/options";
import type { ProjectInfo } from "../../types";

export type FilterMode = "favorites" | "all" | "running" | "docker";

export function HeaderBar({
  selectedProject,
  onClearSelection,
  isAnyBusy,
  isActionPending,
  editingRoot,
  setEditingRoot,
  projectsRoot,
  projectsCount,
  rootInput,
  setRootInput,
  rootError,
  setRootError,
  onSaveProjectsRoot,
  runningProjects,
  stoppingAll,
  onRequestStopAllDocker,
  showLogsDrawer,
  onToggleLogsDrawer,
  activeProcessCount,
  onRefresh,
  search,
  setSearch,
  searchInputRef,
  filterMode,
  setFilterMode,
}: {
  selectedProject: ProjectInfo | null;
  onClearSelection: () => void;
  isAnyBusy: boolean;
  isActionPending: (key: string) => boolean;
  editingRoot: boolean;
  setEditingRoot: (v: boolean) => void;
  projectsRoot: string;
  projectsCount: number;
  rootInput: string;
  setRootInput: (v: string) => void;
  rootError: string | null;
  setRootError: (v: string | null) => void;
  onSaveProjectsRoot: () => void;
  runningProjects: ProjectInfo[];
  stoppingAll: boolean;
  onRequestStopAllDocker: () => void;
  showLogsDrawer: boolean;
  onToggleLogsDrawer: () => void;
  activeProcessCount: number;
  onRefresh: () => void;
  search: string;
  setSearch: (v: string) => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  filterMode: FilterMode;
  setFilterMode: (m: FilterMode) => void;
}) {
  const isRefreshing = isActionPending("refresh");
  const isSavingRoot = isActionPending("save-root");

  return (
    <header className="bg-th-bg-panel border-b border-th-border px-4 sm:px-5 py-3 flex flex-col gap-3 shrink-0">
      {/* Top Row: Projects Directory + Active Project Status + Log + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedProject ? (
            <button
              onClick={onClearSelection}
              disabled={isAnyBusy}
              className="h-8 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Projects</span>
            </button>
          ) : (
            <>
              {!editingRoot ? (
                <button
                  onClick={() => {
                    setRootInput(projectsRoot);
                    setEditingRoot(true);
                  }}
                  disabled={isAnyBusy}
                  title="Click to change your root Projects directory"
                  className="h-8 px-2.5 rounded-md bg-th-bg-input hover:bg-th-bg-card border border-th-border text-xs text-th-text-muted hover:text-th-text-main flex items-center gap-1.5 font-mono transition cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-th-highlight" />
                  <span>{projectsRoot}</span>
                  <span className="text-[11px] text-[#484f58]">({projectsCount})</span>
                  <Edit3 className="w-3 h-3 text-th-text-muted ml-0.5" />
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={rootInput}
                    onChange={(e) => setRootInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onSaveProjectsRoot();
                    }}
                    placeholder="Projects directory"
                    className={`w-64 font-mono ${INPUT_BASE}`}
                    autoFocus
                  />
                  <button
                    onClick={onSaveProjectsRoot}
                    disabled={isSavingRoot}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer ${BTN_GREEN}`}
                  >
                    {isSavingRoot && <RefreshCw className="w-3 h-3 animate-spin" />}
                    <span>{isSavingRoot ? "Saving..." : "Save Folder"}</span>
                  </button>
                  <button
                    onClick={() => {
                      setEditingRoot(false);
                      setRootError(null);
                    }}
                    disabled={isSavingRoot}
                    className="h-8 px-2.5 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                  {rootError && (
                    <span className="text-xs text-th-danger">{rootError}</span>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right side: Active Project Status + Log Toggle + Refresh */}
        <div className="flex flex-wrap items-center gap-2">
          {runningProjects.length > 0 ? (
            <div className="h-8 flex items-center gap-2 px-3 rounded-md bg-th-accent/15 border border-th-accent text-xs">
              <span className="w-2 h-2 rounded-full bg-th-highlight" />
              <span className="text-th-text-muted">Active:</span>
              <span className="font-semibold text-th-highlight">
                {runningProjects.map((p) => p.name).join(", ")}
              </span>
              <button
                onClick={onRequestStopAllDocker}
                disabled={isAnyBusy}
                className={`ml-1.5 px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 transition cursor-pointer ${BTN_RED}`}
              >
                {stoppingAll && <RefreshCw className="w-3 h-3 animate-spin" />}
                <span>{stoppingAll ? "Stopping..." : "Stop All"}</span>
              </button>
            </div>
          ) : (
            <div className="h-8 flex items-center px-3 rounded-md bg-th-bg-card border border-th-border text-xs text-th-text-muted">
              No active project
            </div>
          )}

          <button
            onClick={onToggleLogsDrawer}
            title="Show live log output"
            className={`h-8 flex items-center gap-1.5 px-3 rounded-md text-xs font-medium transition cursor-pointer ${
              showLogsDrawer
                ? BTN_GREEN
                : "bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>
              {activeProcessCount > 0 ? `Log (${activeProcessCount})` : "Log"}
            </span>
          </button>

          <button
            onClick={onRefresh}
            disabled={isAnyBusy || isRefreshing}
            title={isRefreshing ? "Refreshing..." : "Refresh projects & server status"}
            className={`h-8 px-2.5 flex items-center justify-center gap-1.5 rounded-md border text-xs font-medium transition cursor-pointer ${
              isRefreshing
                ? "bg-th-accent/20 border-th-accent text-th-highlight"
                : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-muted hover:text-th-text-main"
            }`}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            {isRefreshing && <span>Refreshing...</span>}
          </button>
        </div>
      </div>

      {/* Second Row (Only on Main List View): Search Bar + Filter Buttons */}
      {!selectedProject && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-th-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search..."
              className="w-full h-9 pl-9 pr-16 bg-th-bg-input border border-th-border rounded-md text-sm text-th-text-main placeholder-th-text-muted focus:outline-none focus:border-th-accent"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-th-text-muted hover:text-white cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center bg-th-bg-input p-1 rounded-md border border-th-border text-xs overflow-x-auto gap-1">
            {(
              [
                { id: "favorites", label: "Favorites" },
                { id: "all", label: "All" },
                { id: "running", label: `Running (${runningProjects.length})` },
                { id: "docker", label: "Docker" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterMode(f.id)}
                className={`px-3 py-1 rounded whitespace-nowrap transition cursor-pointer ${
                  filterMode === f.id
                    ? `${BTN_GREEN} font-medium`
                    : "text-th-text-muted hover:text-th-text-main border border-transparent"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
