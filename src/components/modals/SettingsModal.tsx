import {
  Code2,
  FolderOpen,
  Globe,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  BROWSER_OPTIONS,
  BTN_GREEN,
  IDE_OPTIONS,
  INPUT_BASE,
  TERMINAL_OPTIONS,
} from "../../constants/options";
import {
  BUILTIN_FULL_THEMES,
  DEFAULT_THEME,
  HIGHLIGHT_PRESETS,
  THEME_COLOR_FIELDS,
} from "../../constants/themes";
import type {
  BrowserChoice,
  BrowserOptionInfo,
  DefaultStartupSettings,
  IdeChoice,
  IdeOptionInfo,
  SavedTheme,
  TerminalChoice,
  ThemeColors,
} from "../../types";
import { CustomSelect } from "../ui/CustomSelect";

export type SettingsTab = "appearance" | "defaults" | "workspace";

export function SettingsModal({
  settingsTab,
  setSettingsTab,
  themeColors,
  onUpdateTheme,
  onApplyFullTheme,
  onResetTheme,
  savedThemes,
  onSaveNewCustomTheme,
  onDeleteSavedTheme,
  ideChoice,
  ideCustomCommand,
  setIdeCustomCommand,
  currentIdeInfo,
  browserChoice,
  browserCustomCommand,
  setBrowserCustomCommand,
  currentBrowserInfo,
  terminalChoice,
  terminalCustomCommand,
  setTerminalCustomCommand,
  defaultStartup,
  onSaveGlobalSettings,
  projectsRoot,
  rootInput,
  setRootInput,
  rootError,
  onSaveProjectsRoot,
  isActionPending,
  onClose,
}: {
  settingsTab: SettingsTab;
  setSettingsTab: (tab: SettingsTab) => void;
  themeColors: ThemeColors;
  onUpdateTheme: (patch: Partial<ThemeColors>) => void;
  onApplyFullTheme: (colors: ThemeColors) => void;
  onResetTheme: () => void;
  savedThemes: SavedTheme[];
  onSaveNewCustomTheme: (name: string) => void;
  onDeleteSavedTheme: (id: string) => void;
  ideChoice: IdeChoice;
  ideCustomCommand: string;
  setIdeCustomCommand: (val: string) => void;
  currentIdeInfo: IdeOptionInfo;
  browserChoice: BrowserChoice;
  browserCustomCommand: string;
  setBrowserCustomCommand: (val: string) => void;
  currentBrowserInfo: BrowserOptionInfo;
  terminalChoice: TerminalChoice;
  terminalCustomCommand: string;
  setTerminalCustomCommand: (val: string) => void;
  defaultStartup: DefaultStartupSettings;
  onSaveGlobalSettings: (patch: {
    ide?: IdeChoice;
    ideCustomCommand?: string;
    browser?: BrowserChoice;
    browserCustomCommand?: string;
    terminal?: TerminalChoice;
    terminalCustomCommand?: string;
    defaultStartup?: DefaultStartupSettings;
  }) => void;
  projectsRoot: string;
  rootInput: string;
  setRootInput: (val: string) => void;
  rootError: string | null;
  onSaveProjectsRoot: () => void;
  isActionPending: (key: string) => boolean;
  onClose: () => void;
}) {
  const [newThemeName, setNewThemeName] = useState("");

  const handleCreateTheme = () => {
    const trimmed = newThemeName.trim();
    if (!trimmed) return;
    onSaveNewCustomTheme(trimmed);
    setNewThemeName("");
  };

  const savingTheme = isActionPending("save-theme");
  const savingRoot = isActionPending("save-root");
  const resettingTheme = isActionPending("reset-theme");

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-th-bg-panel border border-th-border rounded-lg shadow-2xl p-5 flex flex-col max-h-[88vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-th-border pb-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-md bg-th-accent/20 border border-th-accent text-th-highlight shrink-0">
              <Settings className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-th-text-main truncate">
                Settings
              </h3>
              <p className="text-[11px] text-th-text-muted">
                Appearance & themes, default tools, and workspace behavior (saved in ~/.config/orchestrator/settings.json)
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

        {/* Settings Tabs Bar */}
        <div className="flex items-center gap-1.5 pt-3 pb-2 border-b border-th-border shrink-0 overflow-x-auto">
          <button
            type="button"
            onClick={() => setSettingsTab("appearance")}
            className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
              settingsTab === "appearance"
                ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                : "bg-th-bg-input hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
            }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Appearance & Themes</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsTab("defaults")}
            className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
              settingsTab === "defaults"
                ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                : "bg-th-bg-input hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Default Tools & Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRootInput(projectsRoot);
              setSettingsTab("workspace");
            }}
            className={`h-8 px-3 rounded-md text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
              settingsTab === "workspace"
                ? "bg-th-accent/25 border border-th-accent text-th-highlight"
                : "bg-th-bg-input hover:bg-th-bg-card border border-th-border text-th-text-muted hover:text-th-text-main"
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Workspace & Startup</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-5 pr-1">
          {settingsTab === "appearance" && (
            <>
              {/* Built-in & Saved Custom Themes */}
              <div className="space-y-3 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-th-text-main">
                      Themes & Saved Presets
                    </div>
                    <div className="text-[11px] text-th-text-muted">
                      Switch between built-in full themes or save your current color palette as a reusable theme
                    </div>
                  </div>

                  {/* Save Current Colors as New Theme */}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newThemeName}
                      onChange={(e) => setNewThemeName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleCreateTheme();
                      }}
                      placeholder="New theme name..."
                      className={`w-44 select-text ${INPUT_BASE}`}
                    />
                    <button
                      type="button"
                      onClick={handleCreateTheme}
                      disabled={!newThemeName.trim() || savingTheme}
                      className={`h-8 px-3 rounded-md text-xs font-semibold whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer ${BTN_GREEN}`}
                    >
                      {savingTheme && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                      <span>{savingTheme ? "Saving..." : "Save Theme"}</span>
                    </button>
                  </div>
                </div>

                {/* Built-in Full Themes */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-th-text-muted">
                    Built-in Themes
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {BUILTIN_FULL_THEMES.map((preset) => {
                      const isCurrent =
                        themeColors.bgApp.toLowerCase() === preset.colors.bgApp.toLowerCase() &&
                        themeColors.bgPanel.toLowerCase() === preset.colors.bgPanel.toLowerCase() &&
                        themeColors.highlight.toLowerCase() === preset.colors.highlight.toLowerCase();
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => onApplyFullTheme(preset.colors)}
                          className={`h-8 px-3 rounded-md border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                            isCurrent
                              ? "bg-th-accent/25 border-th-accent text-th-highlight"
                              : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main"
                          }`}
                        >
                          <span className="flex items-center -space-x-1">
                            <span
                              className="w-3 h-3 rounded-full border border-white/20"
                              style={{ backgroundColor: preset.colors.bgApp }}
                            />
                            <span
                              className="w-3 h-3 rounded-full border border-white/20"
                              style={{ backgroundColor: preset.colors.highlight }}
                            />
                          </span>
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* User's Saved Custom Themes */}
                {savedThemes.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-th-border">
                    <div className="text-[11px] font-medium text-th-text-muted">
                      Your Saved Themes ({savedThemes.length})
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {savedThemes.map((saved) => {
                        const isCurrent =
                          themeColors.bgApp.toLowerCase() === saved.colors.bgApp.toLowerCase() &&
                          themeColors.bgPanel.toLowerCase() === saved.colors.bgPanel.toLowerCase() &&
                          themeColors.highlight.toLowerCase() === saved.colors.highlight.toLowerCase() &&
                          themeColors.accent.toLowerCase() === saved.colors.accent.toLowerCase();
                        return (
                          <div
                            key={saved.id}
                            className={`h-8 pl-2.5 pr-1.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition ${
                              isCurrent
                                ? "bg-th-accent/25 border-th-accent text-th-highlight"
                                : "bg-th-bg-card border-th-border text-th-text-main"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => onApplyFullTheme(saved.colors)}
                              className="flex items-center gap-2 cursor-pointer"
                            >
                              <span className="flex items-center -space-x-1">
                                <span
                                  className="w-3 h-3 rounded-full border border-white/20"
                                  style={{ backgroundColor: saved.colors.bgApp }}
                                />
                                <span
                                  className="w-3 h-3 rounded-full border border-white/20"
                                  style={{ backgroundColor: saved.colors.highlight }}
                                />
                              </span>
                              <span>{saved.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSavedTheme(saved.id)}
                              title={`Delete saved theme "${saved.name}"`}
                              className="p-1 text-th-text-muted hover:text-th-danger transition cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Highlight Color Presets */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-th-text-main">
                  Highlight Color Presets
                </div>
                <div className="flex flex-wrap gap-2">
                  {HIGHLIGHT_PRESETS.map((preset) => {
                    const isActive =
                      themeColors.highlight.toLowerCase() === preset.highlight.toLowerCase() &&
                      themeColors.accent.toLowerCase() === preset.accent.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() =>
                          onUpdateTheme({
                            highlight: preset.highlight,
                            accent: preset.accent,
                          })
                        }
                        className={`h-8 px-3 rounded-md border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${
                          isActive
                            ? "bg-th-accent/25 border-th-accent text-th-highlight"
                            : "bg-th-bg-card hover:bg-th-border border-th-border text-th-text-main"
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                          style={{ backgroundColor: preset.highlight }}
                        />
                        <span>{preset.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* All Customizable Theme Colors Grid */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-th-text-main">
                  Individual UI Colors
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {THEME_COLOR_FIELDS.map((field) => {
                    const val = themeColors[field.key] || DEFAULT_THEME[field.key];
                    const isModified =
                      val.toLowerCase() !== DEFAULT_THEME[field.key].toLowerCase();
                    return (
                      <div
                        key={field.key}
                        className="p-2.5 rounded-md bg-th-bg-input border border-th-border flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-th-text-main flex items-center gap-1.5">
                            <span className="truncate">{field.label}</span>
                            {isModified && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateTheme({
                                    [field.key]: DEFAULT_THEME[field.key],
                                  })
                                }
                                title={`Reset to default (${DEFAULT_THEME[field.key]})`}
                                className="text-[10px] text-th-highlight hover:underline cursor-pointer shrink-0"
                              >
                                Reset
                              </button>
                            )}
                          </div>
                          <div className="text-[11px] text-th-text-muted truncate">
                            {field.desc}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="color"
                            value={
                              /^#[0-9a-fA-F]{6}$/.test(val)
                                ? val
                                : DEFAULT_THEME[field.key]
                            }
                            onChange={(e) =>
                              onUpdateTheme({ [field.key]: e.target.value })
                            }
                            className="w-7 h-7 rounded border border-th-border bg-transparent cursor-pointer p-0"
                          />
                          <input
                            type="text"
                            value={val}
                            onChange={(e) =>
                              onUpdateTheme({ [field.key]: e.target.value })
                            }
                            className="w-20 h-7 px-2 rounded bg-th-bg-panel border border-th-border text-xs font-mono text-th-text-main focus:outline-none focus:border-th-accent select-text"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {settingsTab === "defaults" && (
            <div className="space-y-4">
              <div className="p-3 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted">
                These are your <strong className="text-th-text-main">global fallback tools</strong>. You can override the IDE and Web Browser for any individual project inside that project's <strong className="text-th-highlight">Manage</strong> page.
              </div>

              {/* Global Default IDE Selection */}
              <div className="space-y-1.5 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-th-highlight" />
                  <span>Global Default IDE / Code Editor</span>
                </label>
                <CustomSelect
                  value={ideChoice}
                  onChange={(val) =>
                    onSaveGlobalSettings({ ide: val as IdeChoice })
                  }
                  options={IDE_OPTIONS.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  }))}
                />
                {ideChoice === "custom" ? (
                  <div className="pt-1 space-y-1">
                    <input
                      type="text"
                      value={ideCustomCommand}
                      onChange={(e) => setIdeCustomCommand(e.target.value)}
                      onBlur={() =>
                        onSaveGlobalSettings({
                          ideCustomCommand: ideCustomCommand.trim(),
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          onSaveGlobalSettings({
                            ideCustomCommand: ideCustomCommand.trim(),
                          });
                        }
                      }}
                      placeholder="e.g. /usr/local/bin/my-ide --new-window"
                      className={`w-full font-mono select-text ${INPUT_BASE}`}
                    />
                    <p className="text-[11px] text-th-text-muted">
                      The project path will be appended as the final argument.
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-th-text-muted">
                    Launches projects with{" "}
                    <code className="text-th-highlight font-mono">
                      {currentIdeInfo.cmdHint} &lt;project-path&gt;
                    </code>{" "}
                    unless overridden in Manage Project.
                  </p>
                )}
              </div>

              {/* Global Default Browser Selection */}
              <div className="space-y-1.5 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-th-highlight" />
                  <span>Global Default Web Browser</span>
                </label>
                <CustomSelect
                  value={browserChoice}
                  onChange={(val) =>
                    onSaveGlobalSettings({ browser: val as BrowserChoice })
                  }
                  options={BROWSER_OPTIONS.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  }))}
                />
                {browserChoice === "custom" ? (
                  <div className="pt-1 space-y-1">
                    <input
                      type="text"
                      value={browserCustomCommand}
                      onChange={(e) => setBrowserCustomCommand(e.target.value)}
                      onBlur={() =>
                        onSaveGlobalSettings({
                          browserCustomCommand: browserCustomCommand.trim(),
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          onSaveGlobalSettings({
                            browserCustomCommand: browserCustomCommand.trim(),
                          });
                        }
                      }}
                      placeholder="e.g. /usr/bin/firefox --new-window"
                      className={`w-full font-mono select-text ${INPUT_BASE}`}
                    />
                    <p className="text-[11px] text-th-text-muted">
                      Project URLs will be appended as arguments.
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-th-text-muted">
                    {currentBrowserInfo.supportsProfiles
                      ? `Supports multi-account ${currentBrowserInfo.shortLabel} profiles.`
                      : `Opens configured project URLs in ${currentBrowserInfo.label}.`}
                  </p>
                )}
              </div>

              {/* Default Terminal Emulator Selection */}
              <div className="space-y-1.5 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-th-highlight" />
                  <span>Terminal Emulator (Host Shell, Container Shell & SSH)</span>
                </label>
                <CustomSelect
                  value={terminalChoice}
                  onChange={(val) =>
                    onSaveGlobalSettings({ terminal: val as TerminalChoice })
                  }
                  options={TERMINAL_OPTIONS.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                  }))}
                />
                {terminalChoice === "custom" ? (
                  <div className="pt-1 space-y-1">
                    <input
                      type="text"
                      value={terminalCustomCommand}
                      onChange={(e) => setTerminalCustomCommand(e.target.value)}
                      onBlur={() =>
                        onSaveGlobalSettings({
                          terminalCustomCommand: terminalCustomCommand.trim(),
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          onSaveGlobalSettings({
                            terminalCustomCommand: terminalCustomCommand.trim(),
                          });
                        }
                      }}
                      placeholder="e.g. /usr/bin/alacritty -e"
                      className={`w-full font-mono select-text ${INPUT_BASE}`}
                    />
                    <p className="text-[11px] text-th-text-muted">
                      Executed with <code>bash -c "&lt;command&gt;"</code>.
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] text-th-text-muted">
                    Used when opening Host Terminal, Docker Container interactive shells, and SSH sessions.
                  </p>
                )}
              </div>
            </div>
          )}

          {settingsTab === "workspace" && (
            <div className="space-y-4">
              {/* Projects Root Directory */}
              <div className="space-y-2 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                <label className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                  <FolderOpen className="w-3.5 h-3.5 text-th-highlight" />
                  <span>Root Projects Directory</span>
                </label>
                <p className="text-[11px] text-th-text-muted">
                  All subdirectories inside this folder are scanned automatically for Docker Compose stacks, Git repositories, and project URLs.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={rootInput || projectsRoot}
                    onChange={(e) => setRootInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") onSaveProjectsRoot();
                    }}
                    placeholder="~/Projects"
                    className={`flex-1 font-mono select-text ${INPUT_BASE}`}
                  />
                  <button
                    type="button"
                    onClick={onSaveProjectsRoot}
                    disabled={savingRoot}
                    className={`h-8 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${BTN_GREEN}`}
                  >
                    {savingRoot && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                    <span>{savingRoot ? "Updating..." : "Update Folder"}</span>
                  </button>
                </div>
                {rootError && (
                  <p className="text-xs text-th-danger">{rootError}</p>
                )}
              </div>

              {/* Default Startup Behavior for New Projects */}
              <div className="space-y-3 p-3.5 rounded-md bg-th-bg-input border border-th-border">
                <div>
                  <div className="text-xs font-semibold text-th-text-main">
                    Default Activation Steps for Newly Discovered Projects
                  </div>
                  <div className="text-[11px] text-th-text-muted">
                    Initial startup checkboxes assigned to new projects found in your Projects directory
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={defaultStartup.stopOthersOnSwitch}
                      onChange={(e) =>
                        onSaveGlobalSettings({
                          defaultStartup: {
                            ...defaultStartup,
                            stopOthersOnSwitch: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 w-4 h-4 accent-th-accent"
                    />
                    <div>
                      <div className="font-medium text-th-text-main">
                        Stop other running Docker projects first
                      </div>
                      <div className="text-th-text-muted text-[11px]">
                        Prevents port conflicts (80, 3306, 8080) when switching projects
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={defaultStartup.startDockerOnSwitch}
                      onChange={(e) =>
                        onSaveGlobalSettings({
                          defaultStartup: {
                            ...defaultStartup,
                            startDockerOnSwitch: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 w-4 h-4 accent-th-accent"
                    />
                    <div>
                      <div className="font-medium text-th-text-main">
                        Start Docker Compose containers automatically
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(defaultStartup.openIdeOnSwitch)}
                      onChange={(e) =>
                        onSaveGlobalSettings({
                          defaultStartup: {
                            ...defaultStartup,
                            openIdeOnSwitch: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 w-4 h-4 accent-th-accent"
                    />
                    <div>
                      <div className="font-medium text-th-text-main">
                        Open project in configured IDE on Activate
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(defaultStartup.openBrowserOnSwitch)}
                      onChange={(e) =>
                        onSaveGlobalSettings({
                          defaultStartup: {
                            ...defaultStartup,
                            openBrowserOnSwitch: e.target.checked,
                          },
                        })
                      }
                      className="mt-0.5 w-4 h-4 accent-th-accent"
                    />
                    <div>
                      <div className="font-medium text-th-text-main">
                        Open configured Web Browser with project URLs on Activate
                      </div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-th-border shrink-0">
          {settingsTab === "appearance" ? (
            <button
              type="button"
              onClick={onResetTheme}
              disabled={resettingTheme}
              className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main flex items-center gap-1.5 transition cursor-pointer"
            >
              {resettingTheme ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-th-highlight" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5 text-th-text-muted" />
              )}
              <span>{resettingTheme ? "Resetting..." : "Reset Colors to Default"}</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className={`h-8 px-4 rounded-md text-xs font-semibold transition cursor-pointer ${BTN_GREEN}`}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
