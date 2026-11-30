import {
  Code2,
  GitBranch,
  Globe,
  Info,
  Play,
  RefreshCw,
  Settings2,
  Square,
  Star,
  StickyNote,
} from "lucide-react";
import { BTN_GREEN, BTN_RED } from "../../constants/options";
import type {
  BrowserOptionInfo,
  ChromeProfile,
  IdeOptionInfo,
  ProjectConfig,
  ProjectInfo,
} from "../../types";
import type { FilterMode } from "../layout/HeaderBar";

const ROW_ACTION_BTN =
  "h-7 w-[88px] whitespace-nowrap shrink-0 flex items-center justify-center gap-1 px-2 rounded-md text-xs font-medium transition";

function formatRunningSummary(proj: ProjectInfo): string {
  const parts: string[] = [];
  for (const c of proj.runningContainers) {
    parts.push(c.composeService || c.name);
  }
  for (const s of proj.runningServers || []) {
    parts.push(s.port ? `${s.name} :${s.port}` : s.name);
  }
  return parts.join(", ");
}

export function ProjectListView({
  filteredProjects,
  search,
  filterMode,
  onSetFilterMode,
  busyProject,
  isAnyBusy,
  isActionPending,
  chromeProfiles,
  getProjectIdeInfo,
  getProjectBrowserInfo,
  projectHasWeb,
  projectCanActivate,
  getSwitchSummary,
  onSelectProject,
  onToggleFavorite,
  onSwitchProject,
  onRequestStopDocker,
  onOpenPhpStorm,
  onOpenChrome,
  onOpenNotesModal,
}: {
  filteredProjects: ProjectInfo[];
  search: string;
  filterMode: FilterMode;
  onSetFilterMode: (mode: FilterMode) => void;
  busyProject: string | null;
  isAnyBusy: boolean;
  isActionPending: (key: string) => boolean;
  chromeProfiles: ChromeProfile[];
  getProjectIdeInfo: (proj: ProjectInfo) => IdeOptionInfo;
  getProjectBrowserInfo: (proj: ProjectInfo) => BrowserOptionInfo;
  projectHasWeb: (proj: ProjectInfo) => boolean;
  projectCanActivate: (proj: ProjectInfo) => boolean;
  getSwitchSummary: (proj: ProjectInfo) => string;
  onSelectProject: (name: string) => void;
  onToggleFavorite: (proj: ProjectInfo, patch: Partial<ProjectConfig>) => void;
  onSwitchProject: (name: string) => void;
  onRequestStopDocker: (proj: ProjectInfo) => void;
  onOpenPhpStorm: (name: string) => void;
  onOpenChrome: (proj: ProjectInfo, specificUrl?: string) => void;
  onOpenNotesModal: (proj: ProjectInfo) => void;
}) {
  return (
    <div className="flex-1 overflow-y-auto">
      {/* Solid, non-transparent Table Column Headers */}
      <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-2 bg-th-bg-panel border-b border-th-border text-[11px] font-semibold uppercase tracking-wider text-th-text-muted sticky top-0 z-10">
        <div className="col-span-3">Project</div>
        <div className="col-span-3">Details</div>
        <div className="col-span-6 text-right">Actions</div>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="p-12 text-center text-sm text-th-text-muted space-y-3">
          {search.trim() ? (
            <div>No projects match "{search}"</div>
          ) : filterMode === "favorites" ? (
            <>
              <div>No favorite projects yet.</div>
              <button
                type="button"
                onClick={() => onSetFilterMode("all")}
                className={`h-8 px-3.5 rounded-md text-xs font-medium cursor-pointer ${BTN_GREEN}`}
              >
                Show All Projects
              </button>
            </>
          ) : filterMode === "running" ? (
            <div>No active projects right now.</div>
          ) : (
            <div>No projects found in this filter.</div>
          )}
        </div>
      ) : (
        <div className="divide-y divide-th-bg-card">
          {filteredProjects.map((proj) => {
            const isActivating =
              busyProject === proj.name || isActionPending(`activate:${proj.name}`);
            const isStopping =
              busyProject === proj.name || isActionPending(`stop:${proj.name}`);
            const isOpeningIde = isActionPending(`ide:${proj.name}`);
            const isOpeningBrowser = isActionPending(`browser:${proj.name}`);
            const isTogglingFav = isActionPending(`favorite:${proj.name}`);
            const isOpeningNotes = isActionPending(`notes-open:${proj.name}`);
            const isOpeningManage = isActionPending(`manage:${proj.name}`);

            const projIde = getProjectIdeInfo(proj);
            const projBrowser = getProjectBrowserInfo(proj);
            const hasWeb = projectHasWeb(proj);
            const canActivate = projectCanActivate(proj);
            const activeProfile = chromeProfiles.find(
              (c) => c.directory === (proj.config.chromeProfile || "Default")
            );
            const primaryUrl = hasWeb
              ? (proj.config.urls && proj.config.urls[0]) ||
                proj.detectedUrls[0] ||
                null
              : null;
            const hasNotes = Boolean(
              proj.config.notes && proj.config.notes.trim().length > 0
            );
            const switchSummary = getSwitchSummary(proj);
            const runningCount =
              proj.runningContainers.length + (proj.runningServers?.length || 0);
            const runningSummary = formatRunningSummary(proj);

            return (
              <div
                key={proj.name}
                className={`flex flex-col md:grid md:grid-cols-12 gap-3 md:gap-4 md:items-center px-4 sm:px-5 py-3 transition ${
                  proj.isRunning
                    ? "bg-th-accent/10 hover:bg-th-accent/15"
                    : "hover:bg-th-bg-panel"
                }`}
              >
                {/* Col 1: Favorite + Status Dot + Project Name + Hover Info Tooltip */}
                <div className="md:col-span-3 flex items-center gap-3 min-w-0">
                  <button
                    onClick={() =>
                      onToggleFavorite(proj, {
                        favorite: !proj.config.favorite,
                      })
                    }
                    disabled={isTogglingFav}
                    title={proj.config.favorite ? "Remove from Favorites" : "Add to Favorites"}
                    className={`shrink-0 cursor-pointer ${
                      proj.config.favorite
                        ? "text-th-highlight"
                        : "text-th-border hover:text-th-text-muted"
                    }`}
                  >
                    {isTogglingFav ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-th-highlight" />
                    ) : (
                      <Star className="w-4 h-4 fill-current" />
                    )}
                  </button>

                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      proj.isRunning
                        ? "bg-th-highlight"
                        : proj.hasDockerCompose ||
                          proj.config.serverCommand?.trim() ||
                          proj.detectedServerCommand?.trim()
                        ? "bg-[#484f58]"
                        : "bg-th-bg-card"
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => onSelectProject(proj.name)}
                        className="font-semibold text-sm text-th-text-main hover:text-th-highlight truncate text-left cursor-pointer"
                      >
                        {proj.name}
                      </button>

                      {/* Info icon with hover popover displaying the Activation flow */}
                      <div className="relative group/info shrink-0 flex items-center">
                        <span
                          title={`On Activate: ${switchSummary}`}
                          className="text-th-text-muted hover:text-th-text-main p-0.5 rounded transition cursor-help"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </span>
                        <div className="hidden group-hover/info:block absolute left-0 top-full mt-1.5 z-30 w-max max-w-xs sm:max-w-sm px-3 py-2 rounded-md bg-th-bg-panel border border-th-border shadow-xl text-[11px] text-th-text-main pointer-events-none space-y-1.5">
                          <div>
                            <div className="font-semibold text-th-highlight mb-0.5">
                              On Activate
                            </div>
                            <div className="text-th-text-muted whitespace-normal leading-relaxed">
                              {switchSummary}
                            </div>
                          </div>
                          {proj.isRunning && runningSummary && (
                            <div className="pt-1 border-t border-th-border text-th-highlight">
                              Running: {runningSummary}
                            </div>
                          )}
                        </div>
                      </div>

                      {proj.isRunning && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-th-accent/20 text-th-highlight border border-th-accent rounded shrink-0">
                          {proj.isSelfApp ? "RUNNING" : `ACTIVE (${runningCount})`}
                        </span>
                      )}
                    </div>
                    {proj.isRunning && runningSummary && (
                      <div className="text-[11px] text-th-text-muted truncate mt-0.5">
                        Running: {runningSummary}
                      </div>
                    )}
                  </div>
                </div>

                {/* Col 2: Primary URL, IDE/Browser Profile, and Git Remote */}
                <div className="md:col-span-3 min-w-0 text-xs pl-7 md:pl-0">
                  {primaryUrl ? (
                    <div
                      title={primaryUrl}
                      className="truncate text-th-highlight font-mono"
                    >
                      {primaryUrl.startsWith("file://")
                        ? `${primaryUrl.split("/").pop() || "index.html"} (local HTML)`
                        : primaryUrl}
                    </div>
                  ) : (
                    <div className="text-[#484f58]">
                      {proj.config.browser === "none" || proj.isSelfApp
                        ? "Desktop / App Project"
                        : "No URL configured"}
                    </div>
                  )}
                  <div className="text-[11px] text-th-text-muted truncate mt-0.5">
                    {hasWeb
                      ? `IDE: ${projIde.shortLabel} • ${
                          projBrowser.supportsProfiles
                            ? `${projBrowser.shortLabel} (${activeProfile?.name || "Default"})`
                            : projBrowser.shortLabel
                        }`
                      : `IDE: ${projIde.shortLabel}`}
                  </div>
                  {proj.gitRemote && (
                    <div
                      title={proj.gitRemote}
                      className="flex items-center gap-1 text-[11px] text-th-text-muted font-mono truncate mt-0.5"
                    >
                      <GitBranch className="w-3 h-3 text-th-highlight shrink-0" />
                      <span className="truncate">{proj.gitRemote}</span>
                    </div>
                  )}
                </div>

                {/* Col 3: Uniform-Size Action Buttons */}
                <div className="md:col-span-6 flex flex-wrap items-center md:justify-end gap-1.5 pl-7 md:pl-0">
                  {proj.isRunning ? (
                    <button
                      onClick={() => onRequestStopDocker(proj)}
                      disabled={isAnyBusy || isStopping}
                      title="Stop running containers / servers for this project"
                      className={`${ROW_ACTION_BTN} cursor-pointer ${BTN_RED}`}
                    >
                      {isStopping ? (
                        <RefreshCw className="w-3 h-3 shrink-0 animate-spin" />
                      ) : (
                        <Square className="w-3 h-3 shrink-0" />
                      )}
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onSwitchProject(proj.name)}
                      disabled={!canActivate || isAnyBusy || isActivating}
                      title={switchSummary}
                      className={`${ROW_ACTION_BTN} ${
                        !canActivate
                          ? "bg-th-bg-panel border border-th-bg-card text-[#484f58] cursor-not-allowed"
                          : `cursor-pointer ${BTN_GREEN}`
                      }`}
                    >
                      {isActivating ? (
                        <RefreshCw className="w-3 h-3 shrink-0 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 shrink-0" />
                      )}
                      <span>Activate</span>
                    </button>
                  )}

                  <button
                    onClick={() => onOpenPhpStorm(proj.name)}
                    disabled={isOpeningIde}
                    title={`Open in ${projIde.shortLabel}`}
                    className={`${ROW_ACTION_BTN} border bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer`}
                  >
                    {isOpeningIde ? (
                      <RefreshCw className="w-3 h-3 shrink-0 animate-spin text-th-highlight" />
                    ) : (
                      <Code2 className="w-3 h-3 shrink-0" />
                    )}
                    <span>IDE</span>
                  </button>

                  <button
                    onClick={() => onOpenChrome(proj)}
                    disabled={!hasWeb || isOpeningBrowser}
                    title={
                      !hasWeb
                        ? "No browser URL configured for this project"
                        : projBrowser.supportsProfiles
                        ? `Open ${projBrowser.shortLabel} (${activeProfile?.name || "Default"})`
                        : `Open ${projBrowser.shortLabel}`
                    }
                    className={`${ROW_ACTION_BTN} border ${
                      !hasWeb
                        ? "bg-th-bg-panel border-th-bg-card text-[#484f58] cursor-not-allowed"
                        : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
                    }`}
                  >
                    {isOpeningBrowser ? (
                      <RefreshCw className="w-3 h-3 shrink-0 animate-spin text-th-highlight" />
                    ) : (
                      <Globe className="w-3 h-3 shrink-0" />
                    )}
                    <span>Browser</span>
                  </button>

                  <button
                    onClick={() => onOpenNotesModal(proj)}
                    disabled={isOpeningNotes}
                    title={
                      hasNotes
                        ? `Notes: ${proj.config.notes}`
                        : "Add or view project notes"
                    }
                    className={`${ROW_ACTION_BTN} bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main cursor-pointer`}
                  >
                    {isOpeningNotes ? (
                      <RefreshCw className="w-3 h-3 shrink-0 animate-spin text-th-highlight" />
                    ) : (
                      <StickyNote
                        className={`w-3 h-3 shrink-0 ${
                          hasNotes ? "text-th-highlight" : "text-th-text-muted"
                        }`}
                      />
                    )}
                    <span>Notes</span>
                  </button>

                  <button
                    onClick={() => onSelectProject(proj.name)}
                    disabled={isOpeningManage}
                    title="Configure startup, server, IDE, Browser, Docker, and SSH settings"
                    className={`${ROW_ACTION_BTN} bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main cursor-pointer`}
                  >
                    {isOpeningManage ? (
                      <RefreshCw className="w-3 h-3 shrink-0 animate-spin text-th-highlight" />
                    ) : (
                      <Settings2 className="w-3 h-3 shrink-0 text-th-text-muted" />
                    )}
                    <span>Manage</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
