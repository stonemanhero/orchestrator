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
  AiSettings,
  BrowserChoice,
  BrowserOptionInfo,
  ChromeProfile,
  ConfirmAction,
  CustomCommand,
  DefaultStartupSettings,
  IdeChoice,
  IdeOptionInfo,
  LogEntry,
  ProjectAiAnalysis,
  ProjectConfig,
  ProjectInfo,
  SavedTheme,
  TerminalChoice,
  ThemeColors,
} from "./types";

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
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [busyProject, setBusyProject] = useState<string | null>(null);
  const [stoppingAll, setStoppingAll] = useState(false);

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
  const [aiSettings, setAiSettings] = useState<AiSettings>({
    geminiApiKey: "",
    geminiModel: "gemini-2.5-flash",
  });
  const [analyzingProject, setAnalyzingProject] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiAppliedProject, setAiAppliedProject] = useState<string | null>(null);

  // About modal & Logs drawer state
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showLogsDrawer, setShowLogsDrawer] = useState(false);

  // SSH test status state
  const [sshTestStatus, setSshTestStatus] = useState<
    Record<string, { testing: boolean; ok?: boolean; message?: string }>
  >({});

  const searchInputRef = useRef<HTMLInputElement>(null);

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

  const handleResetTheme = () => {
    setThemeColors(DEFAULT_THEME);
    applyThemeToDocument(DEFAULT_THEME);
    saveThemeToServer(DEFAULT_THEME);
  };

  const handleSaveNewCustomTheme = async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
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
    ai?: AiSettings;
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
    if (patch.ai !== undefined) {
      setAiSettings((prev) => ({ ...prev, ...patch.ai }));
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
      if (data.settings?.ai) {
        setAiSettings((prev) => ({
          ...prev,
          geminiApiKey: data.settings.ai.geminiApiKey ?? prev.geminiApiKey,
          geminiModel: data.settings.ai.geminiModel || "gemini-2.5-flash",
        }));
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
  };

  const runningProjects = useMemo(
    () => projects.filter((p) => p.isRunning),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (filterMode === "docker" && !p.hasDockerCompose) return false;
      if (filterMode === "running" && !p.isRunning) return false;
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
    patch: Partial<ProjectConfig>
  ) => {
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

  const handleSwitchProject = async (projectName: string) => {
    setBusyProject(projectName);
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
  };

  const executeToggleDocker = async (proj: ProjectInfo) => {
    setBusyProject(proj.name);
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
      if (data.projects) setProjects(data.projects);
    } finally {
      setBusyProject(null);
    }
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
    try {
      const res = await fetch(`${API_BASE}/api/docker/stop-all`, { method: "POST" });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
    } finally {
      setStoppingAll(false);
    }
  };

  const handleRequestStopAllDocker = () => {
    if (runningProjects.length === 0) return;
    setConfirmAction({
      type: "stop-all",
      projectNames: runningProjects.map((p) => p.name),
    });
  };

  const handleOpenPhpStorm = async (projectName: string) => {
    await fetch(`${API_BASE}/api/open/phpstorm`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName }),
    });
    setTimeout(fetchBootstrap, 1500);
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

    await fetch(`${API_BASE}/api/open/chrome`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectName: proj.name,
        chromeProfile: proj.config.chromeProfile || "Default",
        urls,
      }),
    });
  };

  const handleOpenTerminal = async (
    projectName: string,
    service?: string,
    workingDir?: string
  ) => {
    await fetch(`${API_BASE}/api/open/terminal`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, service, workingDir }),
    });
  };

  const handleOpenSsh = async (
    projectName: string,
    ssh: { command: string; password?: string; label?: string }
  ) => {
    if (!ssh.command || !ssh.command.trim()) return;
    await fetch(`${API_BASE}/api/open/ssh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, ssh }),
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

  const handleRunCommand = async (projectName: string, command: CustomCommand) => {
    await fetch(`${API_BASE}/api/command/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectName, command }),
    });
    setShowLogsDrawer(true);
  };

  const handleKillProcess = async (processId: string) => {
    await fetch(`${API_BASE}/api/command/kill`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ processId }),
    });
  };

  const projectCanActivate = (proj: ProjectInfo): boolean => {
    const hasWeb = projectHasWeb(proj);
    const autoCmds = (proj.config.commands || []).filter((c) => c.autoRunOnSwitch);
    if (proj.hasDockerCompose && proj.config.startDockerOnSwitch && !proj.isRunning) {
      return true;
    }
    if (proj.config.openPhpStormOnSwitch && !proj.isPhpStormOpen) {
      return true;
    }
    if (hasWeb && proj.config.openChromeOnSwitch) {
      return true;
    }
    if (autoCmds.length > 0) {
      return true;
    }
    return false;
  };

  const getSwitchSummary = (proj: ProjectInfo): string => {
    const projIde = getProjectIdeInfo(proj);
    const projBrowser = getProjectBrowserInfo(proj);
    const hasWeb = projectHasWeb(proj);
    const steps: string[] = [];
    const otherRunning = runningProjects
      .filter((r) => r.name !== proj.name)
      .map((r) => r.name);

    if (
      proj.hasDockerCompose &&
      proj.config.stopOthersOnSwitch &&
      otherRunning.length > 0
    ) {
      steps.push(`Stop ${otherRunning.join(", ")}`);
    }
    if (proj.hasDockerCompose && proj.config.startDockerOnSwitch && !proj.isRunning) {
      steps.push("Start Docker");
    }
    if (proj.config.openPhpStormOnSwitch && !proj.isPhpStormOpen) {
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
    const autoCmds = (proj.config.commands || []).filter((c) => c.autoRunOnSwitch);
    if (autoCmds.length > 0) {
      steps.push(`Run ${autoCmds.length} task(s)`);
    }
    if (steps.length > 0) {
      return steps.join(" → ");
    }
    return proj.isPhpStormOpen
      ? `Already open in ${projIde.shortLabel} (no Docker or Browser configured)`
      : "No startup actions configured";
  };

  const handleOpenNotesModal = (proj: ProjectInfo) => {
    setNotesModalProject(proj.name);
    setNotesDraft(proj.config.notes || "");
  };

  const handleSaveNotes = async () => {
    if (!notesModalProject) return;
    await updateProjectConfig(notesModalProject, { notes: notesDraft });
    setNotesModalProject(null);
  };

  const handleAnalyzeProject = async (projectName: string) => {
    setAnalyzingProject(projectName);
    setAiError(null);
    setAiAppliedProject(null);
    try {
      const res = await fetch(`${API_BASE}/api/ai/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setAiError(data.error || "Failed to analyze project with Gemini.");
        return;
      }
      if (data.projects) setProjects(data.projects);
    } catch (e: any) {
      setAiError(e?.message || "Failed to reach server for AI analysis.");
    } finally {
      setAnalyzingProject(null);
    }
  };

  const handleClearAiAnalysis = async (projectName: string) => {
    setAiError(null);
    setAiAppliedProject(null);
    try {
      const res = await fetch(`${API_BASE}/api/ai/clear`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectName }),
      });
      const data = await res.json();
      if (data.projects) setProjects(data.projects);
    } catch (e) {
      console.error("Failed to clear AI analysis:", e);
    }
  };

  const handleApplyAiRecommendations = async (
    project: ProjectInfo,
    analysis: ProjectAiAnalysis
  ) => {
    const rec = analysis.recommendedConfig;
    const existingCommands = project.config.commands || [];
    const mergedCommands: CustomCommand[] = [...existingCommands];

    for (const recCmd of rec.commands || []) {
      const matchIdx = mergedCommands.findIndex(
        (c) =>
          c.command.trim() === recCmd.command.trim() &&
          (c.workingDir || ".") === (recCmd.workingDir || ".")
      );
      if (matchIdx >= 0) {
        mergedCommands[matchIdx] = {
          ...mergedCommands[matchIdx],
          autoRunOnSwitch: recCmd.autoRunOnSwitch,
        };
      } else {
        mergedCommands.push({
          id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          label: recCmd.label,
          target: recCmd.target,
          service: recCmd.service,
          workingDir: recCmd.workingDir || ".",
          command: recCmd.command,
          autoRunOnSwitch: recCmd.autoRunOnSwitch,
        });
      }
    }

    const patch: Partial<ProjectConfig> = {
      ide: rec.ide || project.config.ide,
      browser: rec.needsBrowser ? rec.browser || "default" : "none",
      urls: rec.needsBrowser
        ? rec.urls && rec.urls.length > 0
          ? rec.urls
          : project.config.urls
        : [],
      startDockerOnSwitch: project.hasDockerCompose
        ? Boolean(rec.startDockerOnSwitch)
        : false,
      stopOthersOnSwitch: project.hasDockerCompose
        ? Boolean(rec.stopOthersOnSwitch)
        : false,
      openPhpStormOnSwitch: Boolean(rec.openPhpStormOnSwitch ?? true),
      openChromeOnSwitch: rec.needsBrowser
        ? Boolean(rec.openChromeOnSwitch ?? true)
        : false,
      commands: mergedCommands,
    };

    await updateProjectConfig(project.name, patch);
    setAiAppliedProject(project.name);
    setTimeout(() => {
      setAiAppliedProject((prev) => (prev === project.name ? null : prev));
    }, 3000);
  };

  const activeProcessCount = processes.filter((p) => p.running).length;
  const isAnyBusy = Boolean(busyProject) || stoppingAll;
  const hasGeminiApiKey = Boolean(aiSettings.geminiApiKey?.trim());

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
          aiSettings={aiSettings}
          setAiSettings={setAiSettings}
          onSaveGlobalSettings={handleSaveGlobalSettings}
          projectsRoot={projectsRoot}
          rootInput={rootInput}
          setRootInput={setRootInput}
          rootError={rootError}
          onSaveProjectsRoot={handleSaveProjectsRoot}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {/* PROJECT NOTES MODAL */}
      {notesModalProject && (
        <NotesModal
          projectName={notesModalProject}
          notesDraft={notesDraft}
          setNotesDraft={setNotesDraft}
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
        onClearSelection={() => {
          setSelectedName(null);
          setAiError(null);
        }}
        isAnyBusy={isAnyBusy}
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
        onRefresh={() => fetchBootstrap(true)}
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
            busyProject={busyProject}
            isAnyBusy={isAnyBusy}
            chromeProfiles={chromeProfiles}
            getProjectIdeInfo={getProjectIdeInfo}
            getProjectBrowserInfo={getProjectBrowserInfo}
            projectHasWeb={projectHasWeb}
            projectCanActivate={projectCanActivate}
            getSwitchSummary={getSwitchSummary}
            onSelectProject={(name) => {
              setSelectedName(name);
              setAiError(null);
            }}
            onUpdateProjectConfig={updateProjectConfig}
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
            currentIdeInfo={currentIdeInfo}
            currentBrowserInfo={currentBrowserInfo}
            selectedProjIde={getProjectIdeInfo(selectedProject)}
            selectedProjBrowser={getProjectBrowserInfo(selectedProject)}
            selectedHasWeb={projectHasWeb(selectedProject)}
            selectedCanActivate={projectCanActivate(selectedProject)}
            chromeProfiles={chromeProfiles}
            hasGeminiApiKey={hasGeminiApiKey}
            analyzingProject={analyzingProject}
            aiError={aiError}
            aiAppliedProject={aiAppliedProject}
            getSwitchSummary={getSwitchSummary}
            onUpdateProjectConfig={updateProjectConfig}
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
            onRunCommand={handleRunCommand}
            onAnalyzeProject={handleAnalyzeProject}
            onClearAiAnalysis={handleClearAiAnalysis}
            onApplyAiRecommendations={handleApplyAiRecommendations}
            onOpenAiSettings={() => {
              setSettingsTab("ai");
              setShowSettingsModal(true);
            }}
          />
        )}

        {/* COLLAPSIBLE BOTTOM TASK OUTPUT DRAWER */}
        {showLogsDrawer && (
          <LogsDrawer
            logs={logs}
            processes={processes}
            onKillProcess={handleKillProcess}
            onClearLogs={async () => {
              await fetch(`${API_BASE}/api/logs/clear`, { method: "POST" });
              setLogs([]);
            }}
            onHide={() => setShowLogsDrawer(false)}
          />
        )}
      </div>
    </div>
  );
}
