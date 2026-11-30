import { useEffect, useMemo, useRef, useState } from "react";
import { HeaderBar, type FilterMode } from "./components/layout/HeaderBar";
import { LogsDrawer } from "./components/layout/LogsDrawer";
import { Titlebar } from "./components/layout/Titlebar";
import { AboutModal } from "./components/modals/AboutModal";
import { ConfirmStopModal } from "./components/modals/ConfirmStopModal";
import { NotesModal } from "./components/modals/NotesModal";
import {
  SettingsModal,
  type SettingsTab,
} from "./components/modals/SettingsModal";
import { ProjectListView } from "./components/projects/ProjectListView";
import { ProjectManageView } from "./components/projects/ProjectManageView";
import { API_BASE, BROWSER_OPTIONS, IDE_OPTIONS } from "./constants/options";
import { applyThemeToDocument, DEFAULT_THEME } from "./constants/themes";
import type {
  ActiveProcessInfo,
  BrowserChoice,
  BrowserOptionInfo,
  ChromeProfile,
  ConfirmAction,
  DefaultStartupSettings,
  IdeChoice,
  IdeOptionInfo,
  LogEntry,
  ProjectConfig,
  ProjectInfo,
  SavedTheme,
  TerminalChoice,
  ThemeColors,
} from "./types";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function App() {
  const [projectsRoot, setProjectsRoot] = useState<string>("");
  const [editingRoot, setEditingRoot] = useState(false);
  const [rootInput, setRootInput] = useState("");
  const [rootError, setRootError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [chromeProfiles, setChromeProfiles] = useState<ChromeProfile[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [processes, setProcesses] = useState<ActiveProcessInfo[]>([]);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<FilterMode>("favorites");
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [busyProject, setBusyProject] = useState<string | null>(null);
  const [stoppingAll, setStoppingAll] = useState(false);
  const [pendingActions, setPendingActions] = useState<Record<string, boolean>>({});

  // Confirmation modal state for Stop & Stop All
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  // Project Notes modal state
  const [notesModalProject, setNotesModalProject] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState("");

  // Settings & Theme modal state
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("appearance");
  const [themeColors, setThemeColors] = useState<ThemeColors>(DEFAULT_THEME);
  const [savedThemes, setSavedThemes] = useState<SavedTheme[]>([]);
  const [ideChoice, setIdeChoice] = useState<IdeChoice>("phpstorm");
  const [ideCustomCommand, setIdeCustomCommand] = useState("");
  const [browserChoice, setBrowserChoice] = useState<BrowserChoice>("chrome");
  const [browserCustomCommand, setBrowserCustomCommand] = useState("");
  const [terminalChoice, setTerminalChoice] = useState<TerminalChoice>("auto");
  const [terminalCustomCommand, setTerminalCustomCommand] = useState("");
  const [defaultStartup, setDefaultStartup] = useState<DefaultStartupSettings>({
    stopOthersOnSwitch: true,
    startDockerOnSwitch: true,
    openIdeOnSwitch: true,
    openBrowserOnSwitch: true,
  });

  // About modal & Logs drawer state
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);

  // SSH test status state
  const [sshTestStatus, setSshTestStatus] = useState<
    Record<string, { testing: boolean; ok?: boolean; message?: string }>
  >({});

  const searchInputRef = useRef<HTMLInputElement>(null);

  const isActionPending = (key: string) => Boolean(pendingActions[key]);

  const runAction = async (
    key: string,
    fn: () => Promise<void> | void,
    minMs = 350
  ) => {
    setPendingActions((prev) => ({ ...prev, [key]: true }));
    const started = Date.now();
    try {
      await fn();
    } finally {
      const elapsed = Date.now() - started;
      if (elapsed < minMs) {
        await delay(minMs - elapsed);
      }
      setPendingActions((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  useEffect(() => {
    applyThemeToDocument(themeColors);
  }, [themeColors]);

  const saveThemeToServer = async (nextTheme: ThemeColors) => {
    try {
      await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: nextTheme }),
      });
    } catch (e) {
      console.error("Failed to save theme:", e);
    }
  };

  const handleUpdateTheme = (patch: Partial<ThemeColors>) => {
    setThemeColors((prev) => {
      const next = { ...prev, ...patch };
      applyThemeToDocument(next);
      saveThemeToServer(next);
      return next;
    });
  };

  const handleApplyFullTheme = (colors: ThemeColors) => {
    setThemeColors(colors);
    applyThemeToDocument(colors);
    saveThemeToServer(colors);
  };

  const handleResetTheme = async () => {
    await runAction("reset-theme", async () => {
      setThemeColors(DEFAULT_THEME);
      applyThemeToDocument(DEFAULT_THEME);
      await saveThemeToServer(DEFAULT_THEME);
    });
  };

  const handleSaveNewCustomTheme = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await runAction("save-theme", async () => {
      const item: SavedTheme = {
        id: `theme-${Date.now()}`,
        name: trimmed,
        colors: { ...themeColors },
      };
      const nextList = [...savedThemes, item];
      setSavedThemes(nextList);
      try {
        await fetch(`${API_BASE}/api/settings`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ savedThemes: nextList }),
        });
      } catch (e) {
        console.error("Failed to save custom theme:", e);
      }
    });
  };

  const handleDeleteSavedTheme = async (id: string) => {
    const nextList = savedThemes.filter((t) => t.id !== id);
    setSavedThemes(nextList);
    try {
      await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ savedThemes: nextList }),
      });
    } catch (e) {
      console.error("Failed to delete custom theme:", e);
    }
  };

  const handleSaveGlobalSettings = async (patch: {
    ide?: IdeChoice;
    ideCustomCommand?: string;
    browser?: BrowserChoice;
    browserCustomCommand?: string;
    terminal?: TerminalChoice;
    terminalCustomCommand?: string;
    defaultStartup?: DefaultStartupSettings;
  }) => {
    if (patch.ide !== undefined) setIdeChoice(patch.ide);
    if (patch.ideCustomCommand !== undefined) {
      setIdeCustomCommand(patch.ideCustomCommand);
    }
    if (patch.browser !== undefined) setBrowserChoice(patch.browser);
    if (patch.browserCustomCommand !== undefined) {
      setBrowserCustomCommand(patch.browserCustomCommand);
    }
    if (patch.terminal !== undefined) setTerminalChoice(patch.terminal);
    if (patch.terminalCustomCommand !== undefined) {
      setTerminalCustomCommand(patch.terminalCustomCommand);
    }
    if (patch.defaultStartup !== undefined) {
      setDefaultStartup((prev) => ({ ...prev, ...patch.defaultStartup }));
    }
    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
      if (data.chromeProfiles) setChromeProfiles(data.chromeProfiles);
    } catch (e) {
      console.error("Failed to save settings:", e);
    }
  };

  const currentIdeInfo = useMemo<IdeOptionInfo>(
    () => IDE_OPTIONS.find((o) => o.value === ideChoice) || IDE_OPTIONS[0],
    [ideChoice]
  );

  const currentBrowserInfo = useMemo<BrowserOptionInfo>(
    () => BROWSER_OPTIONS.find((o) => o.value === browserChoice) || BROWSER_OPTIONS[0],
    [browserChoice]
  );

  const getProjectIdeInfo = (proj: ProjectInfo): IdeOptionInfo => {
    const effective = proj.config.ide || ideChoice;
    return IDE_OPTIONS.find((o) => o.value === effective) || currentIdeInfo;
  };

  const getProjectBrowserInfo = (proj: ProjectInfo): BrowserOptionInfo => {
    if (proj.config.browser === "none") {
      return {
        value: "none",
        label: "No Browser (Desktop / CLI Project)",
        shortLabel: "None",
        supportsProfiles: false,
      };
    }
    const effective =
      proj.config.browser && proj.config.browser !== "default"
        ? proj.config.browser
        : browserChoice;
    return BROWSER_OPTIONS.find((o) => o.value === effective) || currentBrowserInfo;
  };

  const projectHasWeb = (proj: ProjectInfo): boolean => {
    if (proj.config.browser === "none") return false;
    const urls =
      proj.config.urls && proj.config.urls.length > 0
        ? proj.config.urls
        : proj.detectedUrls || [];
    return urls.some((u) => Boolean(u && u.trim().length > 0));
  };

  const fetchBootstrap = async (force = false) => {
    try {
      const res = await fetch(`${API_BASE}/api/bootstrap${force ? "?force=1" : ""}`);
      const data = await res.json();
      if (data.settings?.projectsRoot) {
        setProjectsRoot(data.settings.projectsRoot);
        if (!editingRoot) setRootInput(data.settings.projectsRoot);
      }
      if (data.settings?.ide) {
        setIdeChoice(data.settings.ide);
      }
      if (data.settings?.ideCustomCommand !== undefined) {
        setIdeCustomCommand(data.settings.ideCustomCommand);
      }
      if (data.settings?.browser) {
        setBrowserChoice(data.settings.browser);
      }
      if (data.settings?.browserCustomCommand !== undefined) {
        setBrowserCustomCommand(data.settings.browserCustomCommand);
      }
      if (data.settings?.terminal) {
        setTerminalChoice(data.settings.terminal);
      }
      if (data.settings?.terminalCustomCommand !== undefined) {
        setTerminalCustomCommand(data.settings.terminalCustomCommand);
      }
      if (data.settings?.defaultStartup) {
        setDefaultStartup((prev) => ({ ...prev, ...data.settings.defaultStartup }));
      }
      if (Array.isArray(data.settings?.savedThemes)) {
        setSavedThemes(data.settings.savedThemes);
      }
      if (data.settings?.theme) {
        const mergedTheme: ThemeColors = { ...DEFAULT_THEME, ...data.settings.theme };
        setThemeColors(mergedTheme);
        applyThemeToDocument(mergedTheme);
      }
      setProjects(data.projects || []);
      setChromeProfiles(data.chromeProfiles || []);
      setLogs(data.logs || []);
      setProcesses(data.processes || []);
    } catch (e) {
      console.error("Bootstrap error:", e);
    }
  };

  const handleRefresh = async () => {
    await runAction("refresh", () => fetchBootstrap(true), 400);
  };

  const fetchLogsOnly = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/logs`);
      const data = await res.json();
      setLogs(data.logs || []);
      setProcesses(data.processes || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchBootstrap();
    searchInputRef.current?.focus();

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        fetchBootstrap(false);
      }
    };
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);

    const projPoll = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchBootstrap(false);
      }
    }, 15000);

    return () => {
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      clearInterval(projPoll);
    };
  }, []);

  const hasRunningProcesses = useMemo(
    () => processes.some((p) => p.running),
    [processes]
  );

  useEffect(() => {
    if (!showLogsDrawer && !hasRunningProcesses && !busyProject && !stoppingAll) {
      return;
    }
    fetchLogsOnly();
    const logPoll = setInterval(fetchLogsOnly, 1500);
    return () => clearInterval(logPoll);
  }, [showLogsDrawer, hasRunningProcesses, busyProject, stoppingAll]);

  const handleSaveProjectsRoot = async () => {
    setRootError(null);
    await runAction("save-root", async () => {
      try {
        const res = await fetch(`${API_BASE}/api/settings`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectsRoot: rootInput.trim() }),
        });
        const data = await res.json();
        if (!res.ok) {
          setRootError(data.error || "Invalid folder path");
          return;
        }
        setProjectsRoot(data.settings.projectsRoot);
        setRootInput(data.settings.projectsRoot);
        setProjects(data.projects || []);
        setEditingRoot(false);
      } catch (e: any) {
        setRootError(e.message || "Failed to update folder");
      }
    });
  };

  const runningProjects = useMemo(
    () => projects.filter((p) => p.isRunning && !p.isSelfApp),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filterMode === "docker" && !p.hasDockerCompose) return false;
      if (filterMode === "running" && (!p.isRunning || p.isSelfApp)) return false;
      if (filterMode === "favorites" && !p.config.favorite) return false;

      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        (p.gitRemote && p.gitRemote.toLowerCase().includes(q)) ||
        p.detectedUrls.some((u) => u.toLowerCase().includes(q)) ||
        (p.config.urls || []).some((u) => u.toLowerCase().includes(q)) ||
        p.composeServices.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [projects, search, filterMode]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.name === selectedName) || null,
    [projects, selectedName]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (confirmAction) {
          setConfirmAction(null);
        } else if (editingRoot) {
          setEditingRoot(false);
          setRootError(null);
        } else if (selectedName) {
          setSelectedName(null);
        } else if (search) {
          setSearch("");
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedName, search, editingRoot, confirmAction]);

  const updateProjectConfig = async (
    projectName: string,
    patch: Partial<ProjectConfig>,
    actionKey?: string
  ) => {
    const doUpdate = async () => {
      const proj = projects.find((p) => p.name === projectName);
      if (!proj) return;
      const updatedConfig = { ...proj.config, ...patch };
      const res = await fetch(`${API_BASE}/api/project/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, config: updatedConfig }),
      });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
    };

    if (actionKey) {
      await runAction(actionKey, doUpdate);
    } else {
      await doUpdate();
    }
  };

  const handleToggleFavorite = async (
    proj: ProjectInfo,
    patch: Partial<ProjectConfig>
  ) => {
    await updateProjectConfig(proj.name, patch, `favorite:${proj.name}`);
  };

  const handleSwitchProject = async (projectName: string) => {
    setBusyProject(projectName);
    await runAction(
      `activate:${projectName}`,
      async () => {
        try {
          const res = await fetch(`${API_BASE}/api/project/switch`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ projectName }),
          });
          const data = await res.json();
          if (data.projects) setProjects(data.projects);
        } finally {
          setBusyProject(null);
        }
      },
      300
    );
  };

  const executeToggleDocker = async (proj: ProjectInfo) => {
    setBusyProject(proj.name);
    const key = proj.isRunning ? `stop:${proj.name}` : `activate:${proj.name}`;
    await runAction(
      key,
      async () => {
        try {
          const endpoint = proj.isRunning
            ? `${API_BASE}/api/docker/stop`
            : `${API_BASE}/api/docker/start`;
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              projectName: proj.name,
              stopOthers: !proj.isRunning && proj.config.stopOthersOnSwitch,
            }),
          });
          const data = await res.json();
          if (data.selfStopping) {
            setTimeout(() => {
              try {
                window.close();
              } catch {
                // ignore
              }
            }, 150);
            return;
          }
          if (data.projects) setProjects(data.projects);
        } finally {
          setBusyProject(null);
        }
      },
      300
    );
  };

  const handleRequestStopDocker = (proj: ProjectInfo) => {
    if (proj.isRunning) {
      setConfirmAction({ type: "stop-one", project: proj });
    } else {
      executeToggleDocker(proj);
    }
  };

  const executeStopAllDocker = async () => {
    setStoppingAll(true);
    await runAction(
      "stop-all",
      async () => {
        try {
          const res = await fetch(`${API_BASE}/api/docker/stop-all`, {
            method: "POST",
          });
          const data = await res.json();
          if (data.projects) setProjects(data.projects);
        } finally {
          setStoppingAll(false);
        }
      },
      300
    );
  };

  const handleRequestStopAllDocker = () => {
    if (runningProjects.length === 0) return;
    setConfirmAction({
      type: "stop-all",
      projectNames: runningProjects.map((p) => p.name),
    });
  };

  const handleOpenPhpStorm = async (projectName: string) => {
    await runAction(`ide:${projectName}`, async () => {
      await fetch(`${API_BASE}/api/open/phpstorm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName }),
      });
    });
  };

  const handleOpenChrome = async (proj: ProjectInfo, specificUrl?: string) => {
    if (proj.config.browser === "none" && !specificUrl) return;
    const urls = (
      specificUrl
        ? [specificUrl]
        : proj.config.urls && proj.config.urls.length > 0
        ? proj.config.urls
        : proj.detectedUrls || []
    ).filter((u) => Boolean(u && u.trim().length > 0));
    if (urls.length === 0) return;

    const key = specificUrl
      ? `browser:${proj.name}:${specificUrl}`
      : `browser:${proj.name}`;

    await runAction(key, async () => {
      await fetch(`${API_BASE}/api/open/chrome`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName: proj.name,
          chromeProfile: proj.config.chromeProfile || "Default",
          urls,
        }),
      });
    });
  };

  const handleOpenTerminal = async (
    projectName: string,
    service?: string,
    workingDir?: string
  ) => {
    const key = service
      ? `terminal:${projectName}:${service}`
      : `terminal:${projectName}`;
    await runAction(key, async () => {
      await fetch(`${API_BASE}/api/open/terminal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, service, workingDir }),
      });
    });
  };

  const handleOpenSsh = async (
    projectName: string,
    ssh: { command: string; password?: string; label?: string },
    actionKey?: string
  ) => {
    if (!ssh.command || !ssh.command.trim()) return;
    await runAction(actionKey || `ssh-open:${projectName}`, async () => {
      await fetch(`${API_BASE}/api/open/ssh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, ssh }),
      });
    });
  };

  const handleTestSsh = async (
    key: string,
    projectName: string,
    ssh: { command: string; password?: string; label?: string }
  ) => {
    if (!ssh.command || !ssh.command.trim()) {
      setSshTestStatus((prev) => ({
        ...prev,
        [key]: { testing: false, ok: false, message: "Please enter an SSH command first." },
      }));
      return;
    }
    setSshTestStatus((prev) => ({
      ...prev,
      [key]: { testing: true },
    }));
    try {
      const res = await fetch(`${API_BASE}/api/ssh/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, ssh }),
      });
      const data = await res.json();
      setSshTestStatus((prev) => ({
        ...prev,
        [key]: {
          testing: false,
          ok: Boolean(data.ok),
          message:
            data.message ||
            (data.ok ? "SSH connection verified." : "SSH connection failed."),
        },
      }));
    } catch (e: any) {
      setSshTestStatus((prev) => ({
        ...prev,
        [key]: {
          testing: false,
          ok: false,
          message: e?.message || "Failed to test SSH connection.",
        },
      }));
    }
  };

  const handleRunDockerCommand = async (
    projectName: string,
    service: string,
    command: string
  ) => {
    await runAction(`docker-cmd:${projectName}:${service}`, async () => {
      await fetch(`${API_BASE}/api/docker/run-command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName, service, command }),
      });
      setShowLogsDrawer(true);
    });
  };

  const handleKillProcess = async (processId: string) => {
    await runAction(`kill:${processId}`, async () => {
      const res = await fetch(`${API_BASE}/api/command/kill`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ processId }),
      });
      const data = await res.json();
      if (data.processes) setProcesses(data.processes);
      if (data.projects) setProjects(data.projects);
    });
  };

  /**
   * Activate / Stop strictly represents whether Docker or a project server/app can be started / stopped.
   */
  const projectCanActivate = (proj: ProjectInfo): boolean => {
    const canStartDocker =
      proj.hasDockerCompose && Boolean(proj.config.startDockerOnSwitch);
    const hasServerCmd = Boolean(
      (proj.config.serverCommand || proj.detectedServerCommand || "").trim()
    );
    return canStartDocker || hasServerCmd;
  };

  const getSwitchSummary = (proj: ProjectInfo): string => {
    const projIde = getProjectIdeInfo(proj);
    const projBrowser = getProjectBrowserInfo(proj);
    const hasWeb = projectHasWeb(proj);
    const effectiveServerCmd = (
      proj.config.serverCommand ||
      proj.detectedServerCommand ||
      ""
    ).trim();
    const hasServerCmd = Boolean(effectiveServerCmd);
    const canStartDocker =
      proj.hasDockerCompose && Boolean(proj.config.startDockerOnSwitch);

    if (!canStartDocker && !hasServerCmd) {
      return "No Docker or server configured (configure in Startup & Server)";
    }

    const steps: string[] = [];
    const otherRunning = runningProjects
      .filter((r) => r.name !== proj.name && r.runningContainers.length > 0)
      .map((r) => r.name);

    if (
      proj.hasDockerCompose &&
      proj.config.stopOthersOnSwitch &&
      otherRunning.length > 0
    ) {
      steps.push(`Stop ${otherRunning.join(", ")}`);
    }
    if (canStartDocker) {
      steps.push("Start Docker");
    }
    if (hasServerCmd) {
      steps.push(
        proj.isSelfApp
          ? `Start App (${effectiveServerCmd})`
          : `Start Server (${effectiveServerCmd})`
      );
    }
    if (proj.config.openPhpStormOnSwitch) {
      steps.push(`Open ${projIde.shortLabel}`);
    }
    if (hasWeb && proj.config.openChromeOnSwitch) {
      const prof = chromeProfiles.find(
        (c) => c.directory === (proj.config.chromeProfile || "Default")
      );
      steps.push(
        projBrowser.supportsProfiles
          ? `Open ${projBrowser.shortLabel} (${prof?.name || "Default"})`
          : `Open ${projBrowser.shortLabel}`
      );
    }
    return steps.join(" → ");
  };

  const handleOpenNotesModal = (proj: ProjectInfo) => {
    setNotesModalProject(proj.name);
    setNotesDraft(proj.config.notes || "");
  };

  const handleSaveNotes = async () => {
    if (!notesModalProject) return;
    await updateProjectConfig(
      notesModalProject,
      { notes: notesDraft },
      "notes-save"
    );
    setNotesModalProject(null);
  };

  const activeProcessCount = processes.filter((p) => p.running).length;
  const isAnyBusy = Boolean(busyProject) || stoppingAll;

  return (
    <div className="h-screen w-screen flex flex-col bg-th-bg-app text-th-text-main select-none overflow-hidden relative">
      {/* UNIFIED MULTI-TAB SETTINGS MODAL */}
      {showSettingsModal && (
        <SettingsModal
          settingsTab={settingsTab}
          setSettingsTab={setSettingsTab}
          themeColors={themeColors}
          onUpdateTheme={handleUpdateTheme}
          onApplyFullTheme={handleApplyFullTheme}
          onResetTheme={handleResetTheme}
          savedThemes={savedThemes}
          onSaveNewCustomTheme={handleSaveNewCustomTheme}
          onDeleteSavedTheme={handleDeleteSavedTheme}
          ideChoice={ideChoice}
          ideCustomCommand={ideCustomCommand}
          setIdeCustomCommand={setIdeCustomCommand}
          currentIdeInfo={currentIdeInfo}
          browserChoice={browserChoice}
          browserCustomCommand={browserCustomCommand}
          setBrowserCustomCommand={setBrowserCustomCommand}
          currentBrowserInfo={currentBrowserInfo}
          terminalChoice={terminalChoice}
          terminalCustomCommand={terminalCustomCommand}
          setTerminalCustomCommand={setTerminalCustomCommand}
          defaultStartup={defaultStartup}
          onSaveGlobalSettings={handleSaveGlobalSettings}
          projectsRoot={projectsRoot}
          rootInput={rootInput}
          setRootInput={setRootInput}
          rootError={rootError}
          onSaveProjectsRoot={handleSaveProjectsRoot}
          isActionPending={isActionPending}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {/* PROJECT NOTES MODAL */}
      {notesModalProject && (
        <NotesModal
          projectName={notesModalProject}
          notesDraft={notesDraft}
          setNotesDraft={setNotesDraft}
          saving={isActionPending("notes-save")}
          onSave={handleSaveNotes}
          onClose={() => setNotesModalProject(null)}
        />
      )}

      {/* "ARE YOU SURE?" CONFIRMATION MODAL FOR STOP & STOP ALL */}
      {confirmAction && (
        <ConfirmStopModal
          confirmAction={confirmAction}
          onCancel={() => setConfirmAction(null)}
          onConfirm={async () => {
            const action = confirmAction;
            setConfirmAction(null);
            if (action.type === "stop-one") {
              await executeToggleDocker(action.project);
            } else {
              await executeStopAllDocker();
            }
          }}
        />
      )}

      {/* ABOUT ORCHESTRATOR MODAL */}
      {showAboutModal && (
        <AboutModal
          projectsRoot={projectsRoot}
          projectsCount={projects.length}
          onClose={() => setShowAboutModal(false)}
        />
      )}

      {/* CUSTOM FRAMELESS WINDOW TITLEBAR */}
      <Titlebar
        selectedProject={selectedProject}
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenAbout={() => setShowAboutModal(true)}
      />

      {/* TOP BAR: Active Environment Banner + Search + Filters */}
      <HeaderBar
        selectedProject={selectedProject}
        onClearSelection={() => setSelectedName(null)}
        isAnyBusy={isAnyBusy}
        isActionPending={isActionPending}
        editingRoot={editingRoot}
        setEditingRoot={setEditingRoot}
        projectsRoot={projectsRoot}
        projectsCount={projects.length}
        rootInput={rootInput}
        setRootInput={setRootInput}
        rootError={rootError}
        setRootError={setRootError}
        onSaveProjectsRoot={handleSaveProjectsRoot}
        runningProjects={runningProjects}
        stoppingAll={stoppingAll}
        onRequestStopAllDocker={handleRequestStopAllDocker}
        showLogsDrawer={showLogsDrawer}
        onToggleLogsDrawer={() => setShowLogsDrawer((prev) => !prev)}
        activeProcessCount={activeProcessCount}
        onRefresh={handleRefresh}
        search={search}
        setSearch={setSearch}
        searchInputRef={searchInputRef}
        filterMode={filterMode}
        setFilterMode={setFilterMode}
      />

      {/* MAIN BODY */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {!selectedProject ? (
          <ProjectListView
            filteredProjects={filteredProjects}
            search={search}
            filterMode={filterMode}
            onSetFilterMode={setFilterMode}
            busyProject={busyProject}
            isAnyBusy={isAnyBusy}
            isActionPending={isActionPending}
            chromeProfiles={chromeProfiles}
            getProjectIdeInfo={getProjectIdeInfo}
            getProjectBrowserInfo={getProjectBrowserInfo}
            projectHasWeb={projectHasWeb}
            projectCanActivate={projectCanActivate}
            getSwitchSummary={getSwitchSummary}
            onSelectProject={(name) => setSelectedName(name)}
            onToggleFavorite={handleToggleFavorite}
            onSwitchProject={handleSwitchProject}
            onRequestStopDocker={handleRequestStopDocker}
            onOpenPhpStorm={handleOpenPhpStorm}
            onOpenChrome={handleOpenChrome}
            onOpenNotesModal={handleOpenNotesModal}
          />
        ) : (
          <ProjectManageView
            selectedProject={selectedProject}
            busyProject={busyProject}
            isAnyBusy={isAnyBusy}
            isActionPending={isActionPending}
            currentIdeInfo={currentIdeInfo}
            currentBrowserInfo={currentBrowserInfo}
            selectedProjIde={getProjectIdeInfo(selectedProject)}
            selectedProjBrowser={getProjectBrowserInfo(selectedProject)}
            selectedHasWeb={projectHasWeb(selectedProject)}
            selectedCanActivate={projectCanActivate(selectedProject)}
            chromeProfiles={chromeProfiles}
            getSwitchSummary={getSwitchSummary}
            onUpdateProjectConfig={updateProjectConfig}
            onToggleFavorite={handleToggleFavorite}
            onSwitchProject={handleSwitchProject}
            onRequestStopDocker={handleRequestStopDocker}
            onOpenPhpStorm={handleOpenPhpStorm}
            onOpenChrome={handleOpenChrome}
            onOpenTerminal={handleOpenTerminal}
            onOpenNotesModal={handleOpenNotesModal}
            onOpenSsh={handleOpenSsh}
            onTestSsh={handleTestSsh}
            sshTestStatus={sshTestStatus}
            setSshTestStatus={setSshTestStatus}
            onRunDockerCommand={handleRunDockerCommand}
          />
        )}

        {/* COLLAPSIBLE BOTTOM LOG DRAWER */}
        {showLogsDrawer && (
          <LogsDrawer
            logs={logs}
            processes={processes}
            isActionPending={isActionPending}
            onKillProcess={handleKillProcess}
            onClearLogs={() =>
              runAction("clear-logs", async () => {
                await fetch(`${API_BASE}/api/logs/clear`, { method: "POST" });
                setLogs([]);
              })
            }
            onHide={() => setShowLogsDrawer(false)}
          />
        )}
      </div>
    </div>
  );
}
