import {
  Box,
  ChevronDown,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Globe,
  KeyRound,
  Play,
  RefreshCw,
  Server,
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
  IdeChoice,
  IdeOptionInfo,
  ProjectConfig,
  ProjectInfo,
  SshSessionConfig,
} from "../../types";
import { CustomSelect } from "../ui/CustomSelect";

type ManageTab = "startup" | "ide" | "browser" | "docker" | "ssh";

export function ProjectManageView({
  selectedProject,
  busyProject,
  isAnyBusy,
  isActionPending,
  currentIdeInfo,
  currentBrowserInfo,
  selectedProjIde,
  selectedProjBrowser,
  selectedHasWeb,
  selectedCanActivate,
  chromeProfiles,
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
  onRunDockerCommand,
}: {
  selectedProject: ProjectInfo;
  busyProject: string | null;
  isAnyBusy: boolean;
  isActionPending: (key: string) => boolean;
  currentIdeInfo: IdeOptionInfo;
  currentBrowserInfo: BrowserOptionInfo;
  selectedProjIde: IdeOptionInfo;
  selectedProjBrowser: BrowserOptionInfo;
  selectedHasWeb: boolean;
  selectedCanActivate: boolean;
  chromeProfiles: ChromeProfile[];
  getSwitchSummary: (proj: ProjectInfo) => string;
  onUpdateProjectConfig: (
    name: string,
    patch: Partial<ProjectConfig>,
    actionKey?: string
  ) => Promise<void> | void;
  onSwitchProject: (name: string) => void;
  onRequestStopDocker: (proj: ProjectInfo) => void;
  onOpenPhpStorm: (name: string) => void;
  onOpenChrome: (proj: ProjectInfo, specificUrl?: string) => void;
  onOpenTerminal: (name: string, service?: string, workingDir?: string) => void;
  onOpenNotesModal: (proj: ProjectInfo) => void;
  onOpenSsh: (
    projectName: string,
    ssh: { command: string; password?: string; label?: string },
    actionKey?: string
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
  onRunDockerCommand: (projectName: string, service: string, command: string) => void;
}) {
  const [activeTab, setActiveTab] = useState<ManageTab>("startup");
  const [serverCmdDraft, setServerCmdDraft] = useState(
    selectedProject.config.serverCommand || ""
  );
  const [newUrlInput, setNewUrlInput] = useState("");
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
    setServerCmdDraft(selectedProject.config.serverCommand || "");
    if (!selectedProject.hasDockerCompose && activeTab === "docker") {
      setActiveTab("startup");
    }
  }, [selectedProject.name, selectedProject.hasDockerCompose]);

  useEffect(() => {
    setServerCmdDraft(selectedProject.config.serverCommand || "");
  }, [selectedProject.config.serverCommand]);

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

  const isActivating =
    busyProject === selectedProject.name ||
    isActionPending(`activate:${selectedProject.name}`);
  const isStopping =
    busyProject === selectedProject.name ||
    isActionPending(`stop:${selectedProject.name}`);
  const isOpeningIde = isActionPending(`ide:${selectedProject.name}`);
  const isOpeningBrowser = isActionPending(`browser:${selectedProject.name}`);
  const isOpeningHostTerminal = isActionPending(`terminal:${selectedProject.name}`);
  const isSavingServerCmd = isActionPending(`server-cmd:${selectedProject.name}`);
  const isAddingUrl = isActionPending(`url-add:${selectedProject.name}`);
  const isAddingSsh = isActionPending(`ssh-add:${selectedProject.name}`);

  const runningContainersCount = selectedProject.runningContainers.length;
  const runningServersCount = selectedProject.runningServers?.length || 0;
  const totalRunningCount = runningContainersCount + runningServersCount;
  const sshCount = (selectedProject.config.sshSessions || []).length;

  const tabs: { id: ManageTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "startup", label: "Startup & Server", icon: <Play className="w-3.5 h-3.5" /> },
    { id: "ide", label: "IDE", icon: <Code2 className="w-3.5 h-3.5" /> },
    { id: "browser", label: "Browser & URLs", icon: <Globe className="w-3.5 h-3.5" /> },
    ...(selectedProject.hasDockerCompose
      ? [
          {
            id: "docker" as ManageTab,
            label: "Docker",
            icon: <Box className="w-3.5 h-3.5" />,
            badge: selectedProject.composeServices.length,
          },
        ]
      : []),
    {
      id: "ssh",
      label: "SSH",
      icon: <KeyRound className="w-3.5 h-3.5" />,
      badge: sshCount > 0 ? sshCount : undefined,
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <div className="w-full space-y-4">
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
                    ACTIVE ({totalRunningCount} running)
                  </span>
                ) : selectedProject.hasDockerCompose ||
                  selectedProject.config.serverCommand?.trim() ? (
                  <span className="px-2.5 py-0.5 rounded text-xs bg-th-bg-card text-th-text-muted border border-th-border shrink-0">
                    Stopped
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded text-xs bg-th-bg-card text-th-text-muted border border-th-border shrink-0">
                    No Docker / Server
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
                <button
                  onClick={() => onRequestStopDocker(selectedProject)}
                  disabled={isAnyBusy || isStopping}
                  className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3.5 rounded-md text-xs font-medium transition cursor-pointer ${BTN_RED}`}
                >
                  {isStopping ? (
                    <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Square className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{isStopping ? "Stopping..." : "Stop"}</span>
                </button>
              ) : (
                <button
                  onClick={() => onSwitchProject(selectedProject.name)}
                  disabled={!selectedCanActivate || isAnyBusy || isActivating}
                  title={getSwitchSummary(selectedProject)}
                  className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-4 rounded-md text-xs font-semibold transition ${
                    !selectedCanActivate
                      ? "bg-th-bg-panel border border-th-bg-card text-[#484f58] cursor-not-allowed"
                      : `cursor-pointer ${BTN_GREEN}`
                  }`}
                >
                  {isActivating ? (
                    <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{isActivating ? "Activating..." : "Activate"}</span>
                </button>
              )}

              <button
                onClick={() => onOpenPhpStorm(selectedProject.name)}
                disabled={isOpeningIde}
                title={`Open in ${selectedProjIde.shortLabel}`}
                className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md border text-xs font-medium transition bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
              >
                {isOpeningIde ? (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-th-highlight" />
                ) : (
                  <Code2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>IDE</span>
              </button>

              <button
                onClick={() => onOpenChrome(selectedProject)}
                disabled={!selectedHasWeb || isOpeningBrowser}
                title={
                  selectedHasWeb
                    ? `Open in ${selectedProjBrowser.shortLabel}`
                    : "No browser URL configured"
                }
                className={`h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md border text-xs font-medium transition ${
                  !selectedHasWeb
                    ? "bg-th-bg-panel border-th-bg-card text-[#484f58] cursor-not-allowed"
                    : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main cursor-pointer"
                }`}
              >
                {isOpeningBrowser ? (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-th-highlight" />
                ) : (
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Browser</span>
              </button>

              <button
                onClick={() => onOpenTerminal(selectedProject.name)}
                disabled={isOpeningHostTerminal}
                className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
              >
                {isOpeningHostTerminal ? (
                  <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-th-highlight" />
                ) : (
                  <Terminal className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Host Terminal</span>
              </button>

              <button
                onClick={() => onOpenNotesModal(selectedProject)}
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

              {/* SSH Quick Access Button / Dropdown */}
              {sshCount === 1 && (
                <button
                  onClick={() =>
                    onOpenSsh(
                      selectedProject.name,
                      selectedProject.config.sshSessions![0],
                      `ssh-header:${selectedProject.name}`
                    )
                  }
                  disabled={isActionPending(`ssh-header:${selectedProject.name}`)}
                  title={`Launch SSH: ${selectedProject.config.sshSessions![0].command}`}
                  className="h-8 whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                >
                  {isActionPending(`ssh-header:${selectedProject.name}`) ? (
                    <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-th-highlight" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                  )}
                  <span>
                    {selectedProject.config.sshSessions![0].label
                      ? `SSH (${selectedProject.config.sshSessions![0].label})`
                      : "SSH Access"}
                  </span>
                </button>
              )}

              {sshCount > 1 && (
                <div ref={sshDropdownRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setSshDropdownOpen((prev) => !prev)}
                    title="Choose an SSH session to launch"
                    className="h-8 whitespace-nowrap flex items-center gap-1.5 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-main text-xs font-medium transition cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 shrink-0 text-th-highlight" />
                    <span>SSH Access ({sshCount})</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-th-text-muted transition-transform ${
                        sshDropdownOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {sshDropdownOpen && (
                    <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-md bg-th-bg-panel border border-th-border shadow-2xl py-1 divide-y divide-th-bg-card">
                      {(selectedProject.config.sshSessions || []).map((ssh, idx) => (
                        <button
                          key={ssh.id}
                          type="button"
                          onClick={() => {
                            setSshDropdownOpen(false);
                            onOpenSsh(selectedProject.name, ssh, `ssh-open:${ssh.id}`);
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
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Section Tabs Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-th-border">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`h-8 px-3.5 rounded-md text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  isActive
                    ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                    : "bg-th-bg-panel hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-th-bg-input border border-th-border text-th-text-muted">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Startup & Server */}
        {activeTab === "startup" && (
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-5">
            <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
              Startup & Server Settings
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
                    Open project in {selectedProjIde.shortLabel} on Activate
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
                        ? `Open ${selectedProjBrowser.label} with selected profile & URLs on Activate`
                        : `Open ${selectedProjBrowser.label} with project URLs on Activate`}
                    </div>
                  </div>
                </label>
              )}
            </div>

            {/* Optional Local Server Command (for non-Docker or hybrid projects) */}
            <div className="pt-4 border-t border-th-border space-y-2">
              <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-th-highlight" />
                <span>Local Server Start Command (Optional)</span>
              </label>
              <p className="text-[11px] text-th-text-muted">
                For non-Docker projects (e.g. Vite, Next.js, Laravel, Python), set the command to start the dev server on{" "}
                <strong className="text-th-text-main">Activate</strong> and stop it on{" "}
                <strong className="text-th-text-main">Stop</strong>. Any externally running server listening in this project folder is also detected automatically.
              </p>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={serverCmdDraft}
                  onChange={(e) => setServerCmdDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      onUpdateProjectConfig(
                        selectedProject.name,
                        { serverCommand: serverCmdDraft.trim() },
                        `server-cmd:${selectedProject.name}`
                      );
                    }
                  }}
                  placeholder="e.g. npm run dev, php artisan serve, python3 -m http.server 8000"
                  className={`flex-1 font-mono select-text ${INPUT_BASE}`}
                />
                <button
                  type="button"
                  disabled={isSavingServerCmd}
                  onClick={() =>
                    onUpdateProjectConfig(
                      selectedProject.name,
                      { serverCommand: serverCmdDraft.trim() },
                      `server-cmd:${selectedProject.name}`
                    )
                  }
                  className={`h-8 px-3.5 rounded-md text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer ${BTN_GREEN}`}
                >
                  {isSavingServerCmd && (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  )}
                  <span>{isSavingServerCmd ? "Saving..." : "Save"}</span>
                </button>
              </div>

              {(selectedProject.runningServers || []).length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-[11px] font-medium text-th-highlight">
                    Detected Running Server Processes:
                  </div>
                  {(selectedProject.runningServers || []).map((srv) => (
                    <div
                      key={`${srv.pid}-${srv.port || "noport"}`}
                      className="px-3 py-2 rounded-md bg-th-bg-input border border-th-accent/40 text-xs flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-th-highlight shrink-0" />
                        <span className="font-semibold text-th-text-main">
                          {srv.name}
                        </span>
                        {srv.port && (
                          <span className="px-1.5 py-0.5 rounded bg-th-accent/20 text-th-highlight font-mono text-[11px]">
                            :{srv.port}
                          </span>
                        )}
                        <span className="text-[11px] text-th-text-muted font-mono truncate">
                          PID {srv.pid} • {srv.command}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: IDE */}
        {activeTab === "ide" && (
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
              Project IDE Settings
            </h2>

            <div className="space-y-2 max-w-xl">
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
        )}

        {/* TAB 3: Browser & URLs */}
        {activeTab === "browser" && (
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-th-border pb-2">
              <h2 className="text-sm font-semibold text-white">
                Project Browser & URLs
              </h2>
              {selectedHasWeb && (
                <button
                  onClick={() => onOpenChrome(selectedProject)}
                  disabled={isOpeningBrowser}
                  className="text-xs text-th-highlight hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {isOpeningBrowser ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <ExternalLink className="w-3 h-3" />
                  )}
                  <span>Open All in {selectedProjBrowser.shortLabel}</span>
                </button>
              )}
            </div>

            <div className="space-y-4 max-w-2xl">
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
                  Browser is disabled for this project (desktop app, library, or CLI tool). The{" "}
                  <strong className="text-th-text-main">Browser</strong> button is disabled and no browser will open on Activate.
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
                    {(selectedProject.config.urls || []).map((u, i) => {
                      const openingThisUrl = isActionPending(
                        `browser:${selectedProject.name}:${u}`
                      );
                      const deletingThisUrl = isActionPending(
                        `url-del:${selectedProject.name}:${i}`
                      );
                      return (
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
                            disabled={openingThisUrl}
                            title={`Open this URL in ${selectedProjBrowser.shortLabel}`}
                            className="h-8 px-2.5 rounded bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-main flex items-center gap-1 shrink-0 cursor-pointer"
                          >
                            {openingThisUrl && (
                              <RefreshCw className="w-3 h-3 animate-spin text-th-highlight" />
                            )}
                            <span>Open</span>
                          </button>
                          <button
                            onClick={() => {
                              const next = (selectedProject.config.urls || []).filter(
                                (_, idx) => idx !== i
                              );
                              onUpdateProjectConfig(
                                selectedProject.name,
                                { urls: next },
                                `url-del:${selectedProject.name}:${i}`
                              );
                            }}
                            disabled={deletingThisUrl}
                            className="p-1.5 text-th-text-muted hover:text-th-danger-border shrink-0 cursor-pointer"
                          >
                            {deletingThisUrl ? (
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={newUrlInput}
                        onChange={(e) => setNewUrlInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && newUrlInput.trim()) {
                            const next = [
                              ...(selectedProject.config.urls || []),
                              newUrlInput.trim(),
                            ];
                            onUpdateProjectConfig(
                              selectedProject.name,
                              { urls: next },
                              `url-add:${selectedProject.name}`
                            );
                            setNewUrlInput("");
                          }
                        }}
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
                          onUpdateProjectConfig(
                            selectedProject.name,
                            { urls: next },
                            `url-add:${selectedProject.name}`
                          );
                          setNewUrlInput("");
                        }}
                        disabled={isAddingUrl}
                        className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 shrink-0 cursor-pointer ${BTN_GREEN}`}
                      >
                        {isAddingUrl && <RefreshCw className="w-3 h-3 animate-spin" />}
                        <span>{isAddingUrl ? "Adding..." : "+ Add URL"}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: Docker Containers */}
        {activeTab === "docker" && selectedProject.hasDockerCompose && (
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white border-b border-th-border pb-2">
              Docker Containers ({selectedProject.composeFile})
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
                const openingShell = isActionPending(
                  `terminal:${selectedProject.name}:${svc}`
                );
                const runningSvcCmd = isActionPending(
                  `docker-cmd:${selectedProject.name}:${svc}`
                );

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
                          disabled={openingShell}
                          title={`Open interactive bash/sh terminal inside running ${svc} container`}
                          className="h-8 px-2.5 rounded bg-th-bg-card hover:bg-th-border border border-th-border text-xs text-th-text-main flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          {openingShell ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin text-th-highlight" />
                          ) : (
                            <Terminal className="w-3.5 h-3.5" />
                          )}
                          <span>Container Shell</span>
                        </button>
                      )}
                    </div>

                    {isWpCli && (
                      <div className="flex items-center gap-2 pt-1 border-t border-th-bg-card">
                        <span className="text-xs font-mono text-th-highlight shrink-0">
                          wp
                        </span>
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
                              !runningSvcCmd
                            ) {
                              onRunDockerCommand(
                                selectedProject.name,
                                svc,
                                cmdInputVal.trim()
                              );
                            }
                          }}
                          placeholder="e.g. cache flush, plugin list..."
                          className={`flex-1 min-w-0 font-mono ${INPUT_BASE}`}
                        />
                        <button
                          onClick={() => {
                            if (!cmdInputVal.trim()) return;
                            onRunDockerCommand(
                              selectedProject.name,
                              svc,
                              cmdInputVal.trim()
                            );
                          }}
                          disabled={runningSvcCmd}
                          className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer ${BTN_GREEN}`}
                        >
                          {runningSvcCmd ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Play className="w-3 h-3" />
                          )}
                          <span>Run WP-CLI</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: SSH Sessions */}
        {activeTab === "ssh" && (
          <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-th-border pb-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-th-highlight" />
                <h2 className="text-sm font-semibold text-white">SSH Sessions</h2>
              </div>
              <span className="text-xs text-th-text-muted">
                Opens an interactive terminal and auto-fills password if provided
              </span>
            </div>

            {/* Saved SSH Sessions List */}
            <div className="space-y-2.5">
              {sshCount === 0 && (
                <div className="text-xs text-th-text-muted">
                  No saved SSH sessions for this project yet. Add one below.
                </div>
              )}

              {(selectedProject.config.sshSessions || []).map((ssh, idx) => {
                const isPassVisible = Boolean(visibleSshPasswords[ssh.id]);
                const testState = sshTestStatus[ssh.id];
                const openingSsh = isActionPending(`ssh-open:${ssh.id}`);
                const deletingSsh = isActionPending(`ssh-del:${ssh.id}`);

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
                          disabled={testState?.testing}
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
                          <span>{testState?.testing ? "Testing..." : "Test"}</span>
                        </button>

                        <button
                          type="button"
                          disabled={openingSsh}
                          onClick={() =>
                            onOpenSsh(
                              selectedProject.name,
                              ssh,
                              `ssh-open:${ssh.id}`
                            )
                          }
                          className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${BTN_GREEN}`}
                        >
                          {openingSsh ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="w-3.5 h-3.5" />
                          )}
                          <span>SSH Access</span>
                        </button>

                        <button
                          type="button"
                          disabled={deletingSsh}
                          onClick={() => {
                            const next = (
                              selectedProject.config.sshSessions || []
                            ).filter((_, i) => i !== idx);
                            onUpdateProjectConfig(
                              selectedProject.name,
                              { sshSessions: next },
                              `ssh-del:${ssh.id}`
                            );
                          }}
                          title="Delete SSH session"
                          className="p-1.5 text-th-text-muted hover:text-th-danger-border cursor-pointer"
                        >
                          {deletingSsh ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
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
                    disabled={sshTestStatus["new"]?.testing}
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
                    disabled={isAddingSsh}
                    onClick={() => {
                      if (!newSshCommand.trim()) return;
                      const item: SshSessionConfig = {
                        id: `ssh-${Date.now()}`,
                        label: newSshLabel.trim() || undefined,
                        command: newSshCommand.trim(),
                        password: newSshPassword,
                      };
                      onUpdateProjectConfig(
                        selectedProject.name,
                        {
                          sshSessions: [
                            ...(selectedProject.config.sshSessions || []),
                            item,
                          ],
                        },
                        `ssh-add:${selectedProject.name}`
                      );
                      setNewSshLabel("");
                      setNewSshCommand("");
                      setNewSshPassword("");
                      setSshTestStatus((prev) => {
                        const copy = { ...prev };
                        delete copy["new"];
                        return copy;
                      });
                    }}
                    className={`h-8 px-3.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${BTN_GREEN}`}
                  >
                    {isAddingSsh && <RefreshCw className="w-3 h-3 animate-spin" />}
                    <span>{isAddingSsh ? "Adding..." : "+ Add SSH"}</span>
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
        )}
      </div>
    </div>
  );
}
