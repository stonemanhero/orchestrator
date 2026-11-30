import {
  ChevronDown,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  Play,
  RefreshCw,
  Square,
  StickyNote,
  Terminal,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  BROWSER_OPTIONS,
  BTN_GREEN,
  BTN_RED,
  IDE_OPTIONS,
  INPUT_BASE,
} from "../../constants/options";
import type {
  BrowserChoice,
  BrowserOptionInfo,
  ChromeProfile,
  CustomCommand,
  IdeChoice,
  IdeOptionInfo,
  ProjectAiAnalysis,
  ProjectConfig,
  ProjectInfo,
  SshSessionConfig,
} from "../../types";
import { CustomSelect } from "../ui/CustomSelect";
import { ProjectAiCard } from "./ProjectAiCard";

export function ProjectManageView({
  selectedProject,
  busyProject,
  isAnyBusy,
  currentIdeInfo,
  currentBrowserInfo,
  selectedProjIde,
  selectedProjBrowser,
  selectedHasWeb,
  selectedCanActivate,
  chromeProfiles,
  hasGeminiApiKey,
  analyzingProject,
  aiError,
  aiAppliedProject,
  getSwitchSummary,
  onUpdateProjectConfig,
  onSwitchProject,
  onRequestStopDocker,
  onOpenPhpStorm,
  onOpenChrome,
  onOpenTerminal,
  onOpenNotesModal,
  onOpenSsh,
  onTestSsh,
  sshTestStatus,
  setSshTestStatus,
  onRunCommand,
  onAnalyzeProject,
  onClearAiAnalysis,
  onApplyAiRecommendations,
  onOpenAiSettings,
}: {
  selectedProject: ProjectInfo;
  busyProject: string | null;
  isAnyBusy: boolean;
  currentIdeInfo: IdeOptionInfo;
  currentBrowserInfo: BrowserOptionInfo;
  selectedProjIde: IdeOptionInfo;
  selectedProjBrowser: BrowserOptionInfo;
  selectedHasWeb: boolean;
  selectedCanActivate: boolean;
  chromeProfiles: ChromeProfile[];
  hasGeminiApiKey: boolean;
  analyzingProject: string | null;
  aiError: string | null;
  aiAppliedProject: string | null;
  getSwitchSummary: (proj: ProjectInfo) => string;
  onUpdateProjectConfig: (name: string, patch: Partial<ProjectConfig>) => void;
  onSwitchProject: (name: string) => void;
  onRequestStopDocker: (proj: ProjectInfo) => void;
  onOpenPhpStorm: (name: string) => void;
  onOpenChrome: (proj: ProjectInfo, specificUrl?: string) => void;
  onOpenTerminal: (name: string, service?: string, workingDir?: string) => void;
  onOpenNotesModal: (proj: ProjectInfo) => void;
  onOpenSsh: (
    projectName: string,
    ssh: { command: string; password?: string; label?: string }
  ) => void;
  onTestSsh: (
    key: string,
    projectName: string,
    ssh: { command: string; password?: string; label?: string }
  ) => void;
  sshTestStatus: Record<string, { testing: boolean; ok?: boolean; message?: string }>;
  setSshTestStatus: React.Dispatch<
    React.SetStateAction<
      Record<string, { testing: boolean; ok?: boolean; message?: string }>
    >
  >;
  onRunCommand: (projectName: string, command: CustomCommand) => void;
  onAnalyzeProject: (projectName: string) => void;
  onClearAiAnalysis: (projectName: string) => void;
  onApplyAiRecommendations: (project: ProjectInfo, analysis: ProjectAiAnalysis) => void;
  onOpenAiSettings: () => void;
}) {
  const [newUrlInput, setNewUrlInput] = useState("");
  const [newCmdLabel, setNewCmdLabel] = useState("");
  const [newCmdTarget, setNewCmdTarget] = useState<"container" | "host">("host");
  const [newCmdService, setNewCmdService] = useState("");
  const [newCmdWorkingDir, setNewCmdWorkingDir] = useState(".");
  const [newCmdCommand, setNewCmdCommand] = useState("npm run dev");
  const [serviceCommands, setServiceCommands] = useState<Record<string, string>>({});

  const [newSshLabel, setNewSshLabel] = useState("");
  const [newSshCommand, setNewSshCommand] = useState("");
  const [newSshPassword, setNewSshPassword] = useState("");
  const [showNewSshPass, setShowNewSshPass] = useState(false);
  const [visibleSshPasswords, setVisibleSshPasswords] = useState<
    Record<string, boolean>
  >({});
  const [sshDropdownOpen, setSshDropdownOpen] = useState(false);
  const sshDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSshDropdownOpen(false);
    if (selectedProject.composeServices.length > 0) {
      const defaultSvc =
        selectedProject.composeServices.find((s) =>
          ["laravel.test", "app", "wordpress", "web", "node"].includes(s)
        ) || selectedProject.composeServices[0];
      setNewCmdService(defaultSvc);
    }
    if (
      selectedProject.packageJsonLocations &&
      selectedProject.packageJsonLocations.length > 0
    ) {
      setNewCmdWorkingDir(selectedProject.packageJsonLocations[0].relDir);
    } else {
      setNewCmdWorkingDir(".");
    }
    setNewCmdTarget("host");
  }, [selectedProject.name]);

  useEffect(() => {
    if (!sshDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        sshDropdownRef.current &&
        !sshDropdownRef.current.contains(e.target as Node)
      ) {
        setSshDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [sshDropdownOpen]);

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="w-full space-y-5">
        {/* Project Status & Action Header Card */}
        <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-lg sm:text-xl font-bold text-white truncate">
                  {selectedProject.name}
                </h1>
                {selectedProject.isRunning ? (
                  <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-th-accent/20 text-th-highlight border border-th-accent shrink-0">
                    ACTIVE ({selectedProject.runningContainers.length} containers running)
                  </span>
                ) : selectedProject.hasDockerCompose ? (
                  <span className="px-2.5 py-0.5 rounded text-xs bg-th-bg-card text-th-text-muted border border-th-border shrink-0">
                    Docker Stopped
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded text-xs bg-th-bg-card text-th-text-muted border border-th-border shrink-0">
                    No Docker Compose
                  </span>
                )}
              </div>
              <p className="text-xs text-th-text-muted font-mono mt-1 break-all">
                {selectedProject.path}
              </p>
              {selectedProject.gitRemote && (
                <p className="text-xs text-th-text-muted font-mono mt-1 flex items-center gap-1.5 break-all">
                  <GitBranch className="w-3.5 h-3.5 text-th-highlight shrink-0" />
                  <span>{selectedProject.gitRemote}</span>
                </p>
              )}
              <p className="text-xs text-th-highlight mt-1.5">
                <strong>On Activate:</strong> {getSwitchSummary(selectedProject)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedProject.isRunning ? (
                <>
                  <button
                    onClick={() => onRequestStopDocker(selectedProject)}
                    disabled={isAnyBusy}
                    className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3.5 rounded-md text-xs font-medium transition cursor-pointer ${BTN_RED}`}
                  >
                    <Square className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {busyProject === selectedProject.name
                        ? "Stopping..."
                        : "Stop"}
                    </span>
                  </button>
                  <button
                    onClick={() => onSwitchProject(selectedProject.name)}
                    disabled={!selectedCanActivate || isAnyBusy}
                    title={`Re-open ${selectedProjIde.shortLabel} (if not open)${
                      selectedHasWeb ? `, ${selectedProjBrowser.shortLabel} URLs,` : ""
                    } and run startup commands`}
                    className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3.5 rounded-md text-xs font-medium transition ${
                      !selectedCanActivate
                        ? "bg-th-bg-panel border border-th-bg-card text-[#484f58] cursor-not-allowed"
                        : `cursor-pointer ${BTN_GREEN}`
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 shrink-0" />
                    <span>{selectedHasWeb ? "Launch IDE & Browser" : "Launch IDE"}</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => onSwitchProject(selectedProject.name)}
                  disabled={!selectedCanActivate || isAnyBusy}
                  title={getSwitchSummary(selectedProject)}
                  className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-4 rounded-md text-xs font-semibold transition ${
                    !selectedCanActivate
                      ? "bg-th-bg-panel border border-th-bg-card text-[#484f58] cursor-not-allowed"
                      : `cursor-pointer ${BTN_GREEN}`
                  }`}
                >
                  <Play className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {busyProject === selectedProject.name
                      ? "Activating..."
                      : "Activate"}
                  </span>
                </button>
              )}

              <button
                onClick={() => onOpenPhpStorm(selectedProject.name)}
                disabled={selectedProject.isPhpStormOpen || isAnyBusy}
                title={
                  selectedProject.isPhpStormOpen
                    ? `Already open in ${selectedProjIde.shortLabel}`
                    : `Open in ${selectedProjIde.shortLabel}`
                }
                className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md border text-xs font-medium transition ${
                  selectedProject.isPhpStormOpen
                    ? "bg-th-bg-panel border-th-bg-card text-[#484f58] cursor-not-allowed"
                    : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
                }`}
              >
                <Code2 className="w-3.5 h-3.5 shrink-0" />
                <span>IDE</span>
              </button>

              <button
                onClick={() => onOpenTerminal(selectedProject.name)}
                disabled={isAnyBusy}
                className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
              >
                <Terminal className="w-3.5 h-3.5 shrink-0" />
                <span>Host Terminal</span>
              </button>

              <button
                onClick={() => onOpenNotesModal(selectedProject)}
                disabled={isAnyBusy}
                title={
                  selectedProject.config.notes?.trim()
                    ? `Notes: ${selectedProject.config.notes}`
                    : "Add or view project notes"
                }
                className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
              >
                <StickyNote
                  className={`w-3.5 h-3.5 shrink-0 ${
                    selectedProject.config.notes?.trim()
                      ? "text-th-highlight"
                      : "text-th-text-muted"
                  }`}
                />
                <span>Notes</span>
              </button>

              {/* SSH Access: Single button if 1 session, Dropdown menu if 2+ sessions */}
              {(selectedProject.config.sshSessions || []).length === 1 && (
                <button
                  onClick={() =>
                    onOpenSsh(
                      selectedProject.name,
                      selectedProject.config.sshSessions![0]
                    )
                  }
                  disabled={isAnyBusy}
                  title={`Launch SSH: ${selectedProject.config.sshSessions![0].command}`}
                  className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                  <span>
                    {selectedProject.config.sshSessions![0].label
                      ? `SSH (${selectedProject.config.sshSessions![0].label})`
                      : "SSH Access"}
                  </span>
                </button>
              )}

              {(selectedProject.config.sshSessions || []).length > 1 && (
                <div ref={sshDropdownRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setSshDropdownOpen((prev) => !prev)}
                    disabled={isAnyBusy}
                    title="Choose an SSH session to launch"
                    className="h-8 whitespace-nowrap flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                    <span>
                      SSH Access ({(selectedProject.config.sshSessions || []).length})
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-th-text-muted transition-transform ${
                        sshDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {sshDropdownOpen && (
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-md bg-th-bg-panel border border-th-border shadow-2xl py-1 divide-y divide-th-bg-card">
                      {(selectedProject.config.sshSessions || []).map(
                        (ssh, idx) => (
                          <button
                            key={ssh.id}
                            type="button"
                            onClick={() => {
                              setSshDropdownOpen(false);
                              onOpenSsh(selectedProject.name, ssh);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-th-bg-card transition flex items-start gap-2.5 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5 text-th-highlight shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-semibold text-th-text-main truncate">
                                {ssh.label || `SSH Session #${idx + 1}`}
                              </div>
                              <div className="text-[11px] text-th-text-muted font-mono truncate">
                                {ssh.command}
                              </div>
                            </div>
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              )}

              {(selectedProject.config.sshSessions || []).length === 0 &&
                newSshCommand.trim().length > 0 && (
                  <button
                    onClick={() =>
                      onOpenSsh(selectedProject.name, {
                        label: newSshLabel.trim() || undefined,
                        command: newSshCommand.trim(),
                        password: newSshPassword,
                      })
                    }
                    disabled={isAnyBusy}
                    title={`Launch SSH: ${newSshCommand.trim()}`}
                    className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                    <span>SSH Access</span>
                  </button>
                )}
            </div>
          </div>
        </div>

        {/* AI Project Guide, Usage & 1-Click Recommendations */}
        <ProjectAiCard
          project={selectedProject}
          hasApiKey={hasGeminiApiKey}
          analyzing={analyzingProject === selectedProject.name}
          error={aiError}
          appliedBanner={aiAppliedProject === selectedProject.name}
          isAnyBusy={isAnyBusy}
          onAnalyze={() => onAnalyzeProject(selectedProject.name)}
          onClearAnalysis={() => onClearAiAnalysis(selectedProject.name)}
          onApplyRecommendations={(analysis) =>
            onApplyAiRecommendations(selectedProject, analysis)
          }
          onOpenAiSettings={onOpenAiSettings}
        />

        {/* Responsive Two-Column Layout for Startup Steps + IDE & Browser Profile */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Card 1: Startup Steps & Per-Project IDE */}
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
              1. Startup Steps & Project IDE
            </h2>

            <div className="space-y-3 text-xs">
              {selectedProject.hasDockerCompose && (
                <>
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedProject.config.stopOthersOnSwitch)}
                      onChange={(e) =>
                        onUpdateProjectConfig(selectedProject.name, {
                          stopOthersOnSwitch: e.target.checked,
                        })
                      }
                      className="mt-0.5 w-4 h-4 accent-th-accent"
                    />
                    <div>
                      <div className="font-medium text-th-text-main">
                        Stop other running Docker projects first
                      </div>
                      <div className="text-th-text-muted">
                        Frees ports 80, 3306, 8080, 8081 before starting this project
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedProject.config.startDockerOnSwitch)}
                      onChange={(e) =>
                        onUpdateProjectConfig(selectedProject.name, {
                          startDockerOnSwitch: e.target.checked,
                        })
                      }
                      className="mt-0.5 w-4 h-4 accent-th-accent"
                    />
                    <div>
                      <div className="font-medium text-th-text-main">
                        Start Docker Compose containers
                      </div>
                      <div className="text-th-text-muted">
                        Runs <code>docker compose up -d</code>
                      </div>
                    </div>
                  </label>
                </>
              )}

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(selectedProject.config.openPhpStormOnSwitch)}
                  onChange={(e) =>
                    onUpdateProjectConfig(selectedProject.name, {
                      openPhpStormOnSwitch: e.target.checked,
                    })
                  }
                  className="mt-0.5 w-4 h-4 accent-th-accent"
                />
                <div>
                  <div className="font-medium text-th-text-main">
                    Open project in {selectedProjIde.shortLabel} (skipped if already open)
                  </div>
                </div>
              </label>

              {selectedProject.config.browser !== "none" && (
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedProject.config.openChromeOnSwitch)}
                    onChange={(e) =>
                      onUpdateProjectConfig(selectedProject.name, {
                        openChromeOnSwitch: e.target.checked,
                      })
                    }
                    className="mt-0.5 w-4 h-4 accent-th-accent"
                  />
                  <div>
                    <div className="font-medium text-th-text-main">
                      {selectedProjBrowser.supportsProfiles
                        ? `Open ${selectedProjBrowser.label} with selected profile & URLs`
                        : `Open ${selectedProjBrowser.label} with project URLs`}
                    </div>
                  </div>
                </label>
              )}
            </div>

            {/* Per-Project IDE Override */}
            <div className="pt-3 border-t border-th-border space-y-1.5">
              <label className="text-xs text-th-text-muted flex items-center gap-1.5">
                <Code2 className="w-3.5 h-3.5 text-th-highlight" />
                <span>IDE / Code Editor for {selectedProject.name}</span>
              </label>
              <CustomSelect
                value={selectedProject.config.ide || "default"}
                onChange={(val) =>
                  onUpdateProjectConfig(selectedProject.name, {
                    ide: val as IdeChoice | "default",
                  })
                }
                options={[
                  {
                    value: "default",
                    label: `Use Global Default (${currentIdeInfo.label})`,
                  },
                  ...IDE_OPTIONS.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  })),
                ]}
              />
              {selectedProject.config.ide === "custom" && (
                <div className="pt-1 space-y-1">
                  <input
                    type="text"
                    value={selectedProject.config.ideCustomCommand || ""}
                    onChange={(e) =>
                      onUpdateProjectConfig(selectedProject.name, {
                        ideCustomCommand: e.target.value,
                      })
                    }
                    placeholder="e.g. /usr/local/bin/my-ide --new-window"
                    className={`w-full font-mono select-text ${INPUT_BASE}`}
                  />
                  <p className="text-[11px] text-th-text-muted">
                    The project path will be appended as the final argument.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Per-Project Browser, Profile & URLs */}
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-th-border pb-2">
              <h2 className="text-sm font-semibold text-white">
                2. Project Browser & URLs
              </h2>
              {selectedHasWeb && (
                <button
                  onClick={() => onOpenChrome(selectedProject)}
                  disabled={isAnyBusy}
                  className="text-xs text-th-highlight hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open All in {selectedProjBrowser.shortLabel}</span>
                </button>
              )}
            </div>

            {/* Per-Project Web Browser Selector */}
            <div className="space-y-1.5">
              <label className="text-xs text-th-text-muted flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-th-highlight" />
                <span>Web Browser for {selectedProject.name}</span>
              </label>
              <CustomSelect
                value={selectedProject.config.browser || "default"}
                onChange={(val) =>
                  onUpdateProjectConfig(selectedProject.name, {
                    browser: val as BrowserChoice | "default",
                  })
                }
                options={[
                  {
                    value: "default",
                    label: `Use Global Default (${currentBrowserInfo.label})`,
                  },
                  {
                    value: "none",
                    label: "No Browser (Desktop / CLI Project)",
                  },
                  ...BROWSER_OPTIONS.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  })),
                ]}
              />
              {selectedProject.config.browser === "custom" && (
                <div className="pt-1 space-y-1">
                  <input
                    type="text"
                    value={selectedProject.config.browserCustomCommand || ""}
                    onChange={(e) =>
                      onUpdateProjectConfig(selectedProject.name, {
                        browserCustomCommand: e.target.value,
                      })
                    }
                    placeholder="e.g. /usr/bin/firefox --new-window"
                    className={`w-full font-mono select-text ${INPUT_BASE}`}
                  />
                  <p className="text-[11px] text-th-text-muted">
                    Project URLs will be appended as arguments.
                  </p>
                </div>
              )}
            </div>

            {selectedProject.config.browser === "none" ? (
              <div className="p-3 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted">
                Browser is disabled for this project (desktop app, library, or CLI tool). The <strong className="text-th-text-main">Browser</strong> button in the project list is disabled and no browser will open on Activate.
              </div>
            ) : (
              <>
                {selectedProjBrowser.supportsProfiles && (
                  <div>
                    <label className="block text-xs text-th-text-muted mb-1">
                      {selectedProjBrowser.label} Profile
                    </label>
                    <CustomSelect
                      value={selectedProject.config.chromeProfile || "Default"}
                      onChange={(val) =>
                        onUpdateProjectConfig(selectedProject.name, {
                          chromeProfile: val,
                        })
                      }
                      options={chromeProfiles.map((prof) => ({
                        value: prof.directory,
                        label: `${prof.name} (${prof.userName || prof.directory})`,
                      }))}
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="block text-xs text-th-text-muted">
                    URLs to open
                  </label>
                  {(selectedProject.config.urls || []).map((u, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={u}
                        onChange={(e) => {
                          const next = [...(selectedProject.config.urls || [])];
                          next[i] = e.target.value;
                          onUpdateProjectConfig(selectedProject.name, { urls: next });
                        }}
                        className={`flex-1 min-w-0 font-mono !text-th-highlight ${INPUT_BASE}`}
                      />
                      <button
                        onClick={() => onOpenChrome(selectedProject, u)}
                        disabled={isAnyBusy}
                        title={`Open this URL in ${selectedProjBrowser.shortLabel}`}
                        className="h-8 px-2.5 rounded bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-main shrink-0 cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        onClick={() => {
                          const next = (selectedProject.config.urls || []).filter(
                            (_, idx) => idx !== i
                          );
                          onUpdateProjectConfig(selectedProject.name, { urls: next });
                        }}
                        disabled={isAnyBusy}
                        className="p-1.5 text-th-text-muted hover:text-th-danger-border shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newUrlInput}
                      onChange={(e) => setNewUrlInput(e.target.value)}
                      placeholder="http://localhost:8088"
                      className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                    />
                    <button
                      onClick={() => {
                        if (!newUrlInput.trim()) return;
                        const next = [
                          ...(selectedProject.config.urls || []),
                          newUrlInput.trim(),
                        ];
                        onUpdateProjectConfig(selectedProject.name, { urls: next });
                        setNewUrlInput("");
                      }}
                      disabled={isAnyBusy}
                      className={`h-8 px-3 rounded-md text-xs font-medium shrink-0 cursor-pointer ${BTN_GREEN}`}
                    >
                      + Add URL
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Card 3: Docker Containers & WP-CLI / One-off Container Runner */}
        {selectedProject.hasDockerCompose && (
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
              3. Docker Containers ({selectedProject.composeFile})
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {selectedProject.composeServices.map((svc) => {
                const runningContainer = selectedProject.runningContainers.find(
                  (c) =>
                    c.composeService === svc ||
                    c.name.endsWith(`_${svc}`) ||
                    c.name.includes(svc)
                );
                const isWpCli =
                  svc.toLowerCase().includes("wpcli") ||
                  svc.toLowerCase() === "wp";
                const cmdInputVal =
                  serviceCommands[svc] ?? (isWpCli ? "plugin list" : "");

                return (
                  <div
                    key={svc}
                    className="flex flex-col justify-between gap-2.5 p-3 rounded-md bg-th-bg-input border border-th-border"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              runningContainer
                                ? "bg-th-highlight"
                                : isWpCli
                                ? "bg-[#e3b341]"
                                : "bg-[#484f58]"
                            }`}
                          />
                          <span className="text-xs font-semibold text-th-text-main">
                            {svc}
                          </span>
                          <span className="text-[11px] text-th-text-muted">
                            {runningContainer
                              ? runningContainer.status
                              : isWpCli
                              ? "On-Demand CLI (docker compose run)"
                              : "Stopped"}
                          </span>
                        </div>
                        {runningContainer?.ports && (
                          <div className="text-[11px] text-th-text-muted font-mono mt-1 truncate">
                            {runningContainer.ports}
                          </div>
                        )}
                      </div>

                      {runningContainer && (
                        <button
                          onClick={() =>
                            onOpenTerminal(selectedProject.name, svc)
                          }
                          disabled={isAnyBusy}
                          title={`Open interactive bash/sh terminal inside running ${svc} container`}
                          className="h-8 px-2.5 rounded bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-main flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Terminal className="w-3.5 h-3.5" />
                          <span>Container Shell</span>
                        </button>
                      )}
                    </div>

                    {(!runningContainer || isWpCli) && (
                      <div className="flex items-center gap-2 pt-1 border-t border-th-bg-card">
                        {isWpCli && (
                          <span className="text-xs font-mono text-th-highlight shrink-0">
                            wp
                          </span>
                        )}
                        <input
                          type="text"
                          value={cmdInputVal}
                          onChange={(e) =>
                            setServiceCommands((prev) => ({
                              ...prev,
                              [svc]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (
                              e.key === "Enter" &&
                              cmdInputVal.trim() &&
                              !isAnyBusy
                            ) {
                              onRunCommand(selectedProject.name, {
                                id: `svc-${svc}-${Date.now()}`,
                                label: isWpCli
                                  ? `wp ${cmdInputVal.trim()}`
                                  : `${svc}: ${cmdInputVal.trim()}`,
                                target: "container",
                                service: svc,
                                workingDir: ".",
                                command: cmdInputVal.trim(),
                              });
                            }
                          }}
                          placeholder={
                            isWpCli
                              ? "e.g. cache flush, plugin list, search-replace..."
                              : `Run command in ${svc}...`
                          }
                          className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                        />
                        <button
                          onClick={() => {
                            if (!cmdInputVal.trim()) return;
                            onRunCommand(selectedProject.name, {
                              id: `svc-${svc}-${Date.now()}`,
                              label: isWpCli
                                ? `wp ${cmdInputVal.trim()}`
                                : `${svc}: ${cmdInputVal.trim()}`,
                              target: "container",
                              service: svc,
                              workingDir: ".",
                              command: cmdInputVal.trim(),
                            });
                          }}
                          disabled={isAnyBusy}
                          className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer ${BTN_GREEN}`}
                        >
                          <Play className="w-3 h-3" />
                          <span>{isWpCli ? "Run WP-CLI" : "Run"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Card 4: NPM / Build / Custom Commands with Working Directory support */}
        <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-th-border pb-2">
            <h2 className="text-sm font-semibold text-white">
              4. Container & Host Tasks (e.g. npm run dev / build)
            </h2>
            {selectedProject.packageJsonLocations.length > 0 && (
              <span className="text-xs text-th-highlight">
                Detected package.json in:{" "}
                {selectedProject.packageJsonLocations
                  .map((l) => (l.relDir === "." ? ". (root)" : l.relDir))
                  .join(", ")}
              </span>
            )}
          </div>

          {/* Existing Commands List */}
          <div className="space-y-2.5">
            {(selectedProject.config.commands || []).length === 0 && (
              <div className="text-xs text-th-text-muted">
                No commands configured yet. Add one below.
              </div>
            )}
            {(selectedProject.config.commands || []).map((cmd, idx) => {
              const dirDisplay =
                !cmd.workingDir || cmd.workingDir === "."
                  ? ". (Project Root)"
                  : cmd.workingDir;
              return (
                <div
                  key={cmd.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md bg-th-bg-input border border-th-border"
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-th-text-main">
                        {cmd.label}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-th-bg-card text-th-text-muted border border-th-border">
                        {cmd.target === "container"
                          ? `Container: ${cmd.service}`
                          : "Host"}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-th-accent/20 text-th-highlight border border-th-accent font-mono flex items-center gap-1">
                        <FolderOpen className="w-3 h-3" />
                        {dirDisplay}
                      </span>
                    </div>

                    {/* Editable Working Dir & Command inline */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-th-text-muted shrink-0">
                          Folder:
                        </span>
                        <input
                          type="text"
                          value={cmd.workingDir || "."}
                          onChange={(e) => {
                            const next = [
                              ...(selectedProject.config.commands || []),
                            ];
                            next[idx] = {
                              ...cmd,
                              workingDir: e.target.value,
                            };
                            onUpdateProjectConfig(selectedProject.name, {
                              commands: next,
                            });
                          }}
                          placeholder=". or wp-content/themes/my-theme"
                          className={`w-full font-mono ${INPUT_BASE}`}
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-th-text-muted shrink-0">
                          Cmd:
                        </span>
                        <input
                          type="text"
                          value={cmd.command}
                          onChange={(e) => {
                            const next = [
                              ...(selectedProject.config.commands || []),
                            ];
                            next[idx] = {
                              ...cmd,
                              command: e.target.value,
                            };
                            onUpdateProjectConfig(selectedProject.name, {
                              commands: next,
                            });
                          }}
                          className={`w-full font-mono ${INPUT_BASE}`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <label className="flex items-center gap-1.5 text-xs text-th-text-muted cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={Boolean(cmd.autoRunOnSwitch)}
                        onChange={(e) => {
                          const next = [
                            ...(selectedProject.config.commands || []),
                          ];
                          next[idx] = {
                            ...cmd,
                            autoRunOnSwitch: e.target.checked,
                          };
                          onUpdateProjectConfig(selectedProject.name, {
                            commands: next,
                          });
                        }}
                        className="accent-th-accent"
                      />
                      <span>Run on Activate</span>
                    </label>

                    <button
                      onClick={() => onRunCommand(selectedProject.name, cmd)}
                      disabled={isAnyBusy}
                      className={`h-8 px-3 rounded text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${BTN_GREEN}`}
                    >
                      <Play className="w-3 h-3" />
                      <span>Run Now</span>
                    </button>

                    <button
                      onClick={() => {
                        const next = (
                          selectedProject.config.commands || []
                        ).filter((_, i) => i !== idx);
                        onUpdateProjectConfig(selectedProject.name, {
                          commands: next,
                        });
                      }}
                      disabled={isAnyBusy}
                      className="p-1.5 text-th-text-muted hover:text-th-danger-border cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Add New Task Form with Working Directory Picker & Uniform Height CustomSelect */}
          <div className="pt-3 border-t border-th-border space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-th-text-main">
                Add New Task
              </span>

              {selectedProject.packageJsonLocations.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-th-text-muted">Quick select folder:</span>
                  {selectedProject.packageJsonLocations.map((loc) => (
                    <button
                      key={loc.relDir}
                      type="button"
                      onClick={() => setNewCmdWorkingDir(loc.relDir)}
                      disabled={isAnyBusy}
                      className={`px-2 py-0.5 rounded font-mono transition cursor-pointer ${
                        newCmdWorkingDir === loc.relDir
                          ? BTN_GREEN
                          : "bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
                      }`}
                    >
                      {loc.relDir === "." ? ". (root)" : loc.relDir}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end">
              <div className="lg:col-span-3">
                <label className="block text-[11px] text-th-text-muted mb-1">
                  Task Label
                </label>
                <input
                  type="text"
                  value={newCmdLabel}
                  onChange={(e) => setNewCmdLabel(e.target.value)}
                  placeholder="e.g. Theme Vite Dev"
                  className={`w-full ${INPUT_BASE}`}
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-[11px] text-th-text-muted mb-1">
                  Environment
                </label>
                <div className="flex gap-1.5">
                  <CustomSelect
                    className="flex-1 min-w-0"
                    value={newCmdTarget}
                    onChange={(val) =>
                      setNewCmdTarget(val as "container" | "host")
                    }
                    options={[
                      { value: "host", label: "Host Machine" },
                      ...(selectedProject.hasDockerCompose
                        ? [{ value: "container", label: "Docker Container" }]
                        : []),
                    ]}
                  />

                  {newCmdTarget === "container" && (
                    <CustomSelect
                      className="flex-1 min-w-0"
                      value={newCmdService}
                      onChange={(val) => setNewCmdService(val)}
                      options={selectedProject.composeServices.map((s) => ({
                        value: s,
                        label: s,
                      }))}
                    />
                  )}
                </div>
              </div>

              <div className="lg:col-span-3">
                <label className="block text-[11px] text-th-text-muted mb-1">
                  Working Directory (relative to project)
                </label>
                <input
                  type="text"
                  value={newCmdWorkingDir}
                  onChange={(e) => setNewCmdWorkingDir(e.target.value)}
                  placeholder=". or wp-content/themes/my-theme"
                  className={`w-full font-mono !text-th-highlight ${INPUT_BASE}`}
                />
              </div>

              <div className="lg:col-span-3">
                <label className="block text-[11px] text-th-text-muted mb-1">
                  Command
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCmdCommand}
                    onChange={(e) => setNewCmdCommand(e.target.value)}
                    placeholder="npm run dev"
                    className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                  />
                  <button
                    onClick={() => {
                      if (!newCmdCommand.trim()) return;
                      const cleanDir = newCmdWorkingDir.trim() || ".";
                      const dirTag = cleanDir === "." ? "root" : cleanDir;
                      const cmd: CustomCommand = {
                        id: `cmd-${Date.now()}`,
                        label:
                          newCmdLabel.trim() ||
                          `${newCmdCommand.trim()} (${dirTag})`,
                        target: newCmdTarget,
                        service:
                          newCmdTarget === "container"
                            ? newCmdService
                            : undefined,
                        workingDir: cleanDir,
                        command: newCmdCommand.trim(),
                        autoRunOnSwitch: false,
                      };
                      onUpdateProjectConfig(selectedProject.name, {
                        commands: [
                          ...(selectedProject.config.commands || []),
                          cmd,
                        ],
                      });
                      setNewCmdLabel("");
                    }}
                    disabled={isAnyBusy}
                    className={`h-8 px-3 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${BTN_GREEN}`}
                  >
                    + Add
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Card 5: SSH Sessions (Command & Optional Password) */}
        <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-th-border pb-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-th-highlight" />
              <h2 className="text-sm font-semibold text-white">
                5. SSH Sessions
              </h2>
            </div>
            <span className="text-xs text-th-text-muted">
              Opens an interactive terminal and auto-fills password if provided
            </span>
          </div>

          {/* Saved SSH Sessions List */}
          <div className="space-y-2.5">
            {(selectedProject.config.sshSessions || []).length === 0 && (
              <div className="text-xs text-th-text-muted">
                No saved SSH sessions for this project yet. Add one below.
              </div>
            )}

            {(selectedProject.config.sshSessions || []).map((ssh, idx) => {
              const isPassVisible = Boolean(visibleSshPasswords[ssh.id]);
              const testState = sshTestStatus[ssh.id];
              return (
                <div
                  key={ssh.id}
                  className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-2"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 min-w-0">
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] text-th-text-muted mb-0.5">
                          Label (Optional)
                        </label>
                        <input
                          type="text"
                          value={ssh.label || ""}
                          onChange={(e) => {
                            const next = [
                              ...(selectedProject.config.sshSessions || []),
                            ];
                            next[idx] = { ...ssh, label: e.target.value };
                            onUpdateProjectConfig(selectedProject.name, {
                              sshSessions: next,
                            });
                          }}
                          placeholder="e.g. Production / Staging"
                          className={`w-full ${INPUT_BASE}`}
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[10px] text-th-text-muted mb-0.5">
                          SSH Command
                        </label>
                        <input
                          type="text"
                          value={ssh.command}
                          onChange={(e) => {
                            const next = [
                              ...(selectedProject.config.sshSessions || []),
                            ];
                            next[idx] = { ...ssh, command: e.target.value };
                            onUpdateProjectConfig(selectedProject.name, {
                              sshSessions: next,
                            });
                          }}
                          placeholder="ssh user@server.com -p 22"
                          className={`w-full font-mono !text-th-highlight ${INPUT_BASE}`}
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[10px] text-th-text-muted mb-0.5">
                          Password (Optional — can be empty)
                        </label>
                        <div className="relative flex items-center">
                          <input
                            type={isPassVisible ? "text" : "password"}
                            value={ssh.password || ""}
                            onChange={(e) => {
                              const next = [
                                ...(selectedProject.config.sshSessions || []),
                              ];
                              next[idx] = { ...ssh, password: e.target.value };
                              onUpdateProjectConfig(selectedProject.name, {
                                sshSessions: next,
                              });
                            }}
                            placeholder="Leave empty for SSH key / prompt"
                            className={`w-full pr-8 font-mono ${INPUT_BASE}`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleSshPasswords((prev) => ({
                                ...prev,
                                [ssh.id]: !prev[ssh.id],
                              }))
                            }
                            title={isPassVisible ? "Hide password" : "Show password"}
                            className="absolute right-2 text-th-text-muted hover:text-th-text-main cursor-pointer"
                          >
                            {isPassVisible ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 lg:pt-4">
                      <button
                        type="button"
                        disabled={testState?.testing || isAnyBusy}
                        onClick={() =>
                          onTestSsh(ssh.id, selectedProject.name, ssh)
                        }
                        className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 text-th-highlight ${
                            testState?.testing ? "animate-spin" : ""
                          }`}
                        />
                        <span>
                          {testState?.testing ? "Testing..." : "Test"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isAnyBusy}
                        onClick={() => onOpenSsh(selectedProject.name, ssh)}
                        className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${BTN_GREEN}`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>SSH Access</span>
                      </button>

                      <button
                        type="button"
                        disabled={isAnyBusy}
                        onClick={() => {
                          const next = (
                            selectedProject.config.sshSessions || []
                          ).filter((_, i) => i !== idx);
                          onUpdateProjectConfig(selectedProject.name, {
                            sshSessions: next,
                          });
                        }}
                        title="Delete SSH session"
                        className="p-1.5 text-th-text-muted hover:text-th-danger-border cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {testState?.message && (
                    <div
                      className={`text-xs font-mono px-2.5 py-1.5 rounded border ${
                        testState.ok
                          ? "bg-th-accent/15 border-th-accent text-th-highlight"
                          : "bg-th-danger-border/15 border-th-danger-border text-th-danger"
                      }`}
                    >
                      {testState.ok ? "✓ " : "✗ "}
                      {testState.message}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Add / Test New SSH Session */}
          <div className="pt-3 border-t border-th-border space-y-2.5">
            <span className="block text-xs font-semibold text-th-text-main">
              Add SSH Session
            </span>

            <div className="flex flex-col lg:flex-row lg:items-end gap-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 min-w-0">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-th-text-muted mb-1">
                    Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={newSshLabel}
                    onChange={(e) => setNewSshLabel(e.target.value)}
                    placeholder="e.g. Production"
                    className={`w-full ${INPUT_BASE}`}
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block text-[11px] text-th-text-muted mb-1">
                    SSH Command
                  </label>
                  <input
                    type="text"
                    value={newSshCommand}
                    onChange={(e) => {
                      setNewSshCommand(e.target.value);
                      if (sshTestStatus["new"]) {
                        setSshTestStatus((prev) => {
                          const copy = { ...prev };
                          delete copy["new"];
                          return copy;
                        });
                      }
                    }}
                    placeholder="ssh user@example.com -p 22"
                    className={`w-full font-mono !text-th-highlight ${INPUT_BASE}`}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-th-text-muted mb-1">
                    Password (Optional — can be empty)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showNewSshPass ? "text" : "password"}
                      value={newSshPassword}
                      onChange={(e) => {
                        setNewSshPassword(e.target.value);
                        if (sshTestStatus["new"]) {
                          setSshTestStatus((prev) => {
                            const copy = { ...prev };
                            delete copy["new"];
                            return copy;
                          });
                        }
                      }}
                      placeholder="Optional password"
                      className={`w-full pr-8 font-mono ${INPUT_BASE}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewSshPass(!showNewSshPass)}
                      title={showNewSshPass ? "Hide password" : "Show password"}
                      className="absolute right-2 text-th-text-muted hover:text-th-text-main cursor-pointer"
                    >
                      {showNewSshPass ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={sshTestStatus["new"]?.testing || isAnyBusy}
                  onClick={() =>
                    onTestSsh("new", selectedProject.name, {
                      label: newSshLabel.trim() || undefined,
                      command: newSshCommand.trim(),
                      password: newSshPassword,
                    })
                  }
                  title="Test if this SSH command and password can connect"
                  className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-th-highlight ${
                      sshTestStatus["new"]?.testing ? "animate-spin" : ""
                    }`}
                  />
                  <span>
                    {sshTestStatus["new"]?.testing ? "Testing..." : "Test"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isAnyBusy}
                  onClick={() => {
                    if (!newSshCommand.trim()) return;
                    const item: SshSessionConfig = {
                      id: `ssh-${Date.now()}`,
                      label: newSshLabel.trim() || undefined,
                      command: newSshCommand.trim(),
                      password: newSshPassword,
                    };
                    onUpdateProjectConfig(selectedProject.name, {
                      sshSessions: [
                        ...(selectedProject.config.sshSessions || []),
                        item,
                      ],
                    });
                    setNewSshLabel("");
                    setNewSshCommand("");
                    setNewSshPassword("");
                    setSshTestStatus((prev) => {
                      const copy = { ...prev };
                      delete copy["new"];
                      return copy;
                    });
                  }}
                  className={`h-8 px-3.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${BTN_GREEN}`}
                >
                  + Add SSH
                </button>
              </div>
            </div>

            {sshTestStatus["new"]?.message && (
              <div
                className={`text-xs font-mono px-2.5 py-1.5 rounded border ${
                  sshTestStatus["new"].ok
                    ? "bg-th-accent/15 border-th-accent text-th-highlight"
                    : "bg-th-danger-border/15 border-th-danger-border text-th-danger"
                }`}
              >
                {sshTestStatus["new"].ok ? "✓ " : "✗ "}
                {sshTestStatus["new"].message}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
