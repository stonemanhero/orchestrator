import {
  CheckCircle2,
  PlayCircle,
  RefreshCw,
  Settings,
  Sparkles,
  StopCircle,
  Terminal,
  Trash2,
  Wand2,
} from "lucide-react";
import { BTN_GREEN } from "../../constants/options";
import type { ProjectAiAnalysis, ProjectInfo } from "../../types";

export function ProjectAiCard({
  project,
  hasApiKey,
  analyzing,
  error,
  appliedBanner,
  isAnyBusy,
  onAnalyze,
  onClearAnalysis,
  onApplyRecommendations,
  onOpenAiSettings,
}: {
  project: ProjectInfo;
  hasApiKey: boolean;
  analyzing: boolean;
  error: string | null;
  appliedBanner: boolean;
  isAnyBusy: boolean;
  onAnalyze: () => void;
  onClearAnalysis: () => void;
  onApplyRecommendations: (analysis: ProjectAiAnalysis) => void;
  onOpenAiSettings: () => void;
}) {
  const analysis = project.aiAnalysis;

  return (
    <div className="bg-th-bg-panel border border-th-border rounded-lg p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-th-border pb-2.5">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-th-highlight shrink-0" />
          <h2 className="text-sm font-semibold text-white">
            AI Project Guide & Recommendations
          </h2>
          {analysis && (
            <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-th-accent/20 text-th-highlight border border-th-accent">
              {analysis.projectType}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {analysis && (
            <span className="text-[11px] text-th-text-muted">
              {analysis.model} • {new Date(analysis.analyzedAt).toLocaleString()}
            </span>
          )}

          {hasApiKey ? (
            <>
              <button
                type="button"
                onClick={onAnalyze}
                disabled={analyzing || isAnyBusy}
                className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${BTN_GREEN}`}
              >
                {analyzing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {analyzing
                    ? "Analyzing..."
                    : analysis
                    ? "Re-analyze"
                    : "Analyze with Gemini"}
                </span>
              </button>

              {analysis && (
                <button
                  type="button"
                  onClick={onClearAnalysis}
                  disabled={analyzing || isAnyBusy}
                  title="Clear cached AI analysis"
                  className="h-7 px-2 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-th-text-muted hover:text-th-danger text-xs transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenAiSettings}
              className={`h-7 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${BTN_GREEN}`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Configure Gemini API Key</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-md bg-th-danger-border/15 border border-th-danger-border text-xs text-th-danger">
          {error}
        </div>
      )}

      {!hasApiKey && !analysis && (
        <div className="p-3.5 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            Add your <strong className="text-th-text-main">Google Gemini API Key</strong> in{" "}
            <strong className="text-th-highlight">Settings → AI (Gemini)</strong> to let AI inspect this project's stack, explain how to run/use it, and recommend what to open or close.
          </div>
          <button
            type="button"
            onClick={onOpenAiSettings}
            className="h-8 px-3 rounded-md bg-th-bg-card hover:bg-th-border border border-th-border text-xs font-medium text-th-text-main shrink-0 cursor-pointer"
          >
            Open AI Settings
          </button>
        </div>
      )}

      {hasApiKey && !analysis && !analyzing && (
        <div className="p-3.5 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted">
          Click <strong className="text-th-highlight">Analyze with Gemini</strong> to automatically inspect{" "}
          <code className="text-th-text-main">{project.name}</code> (README, Docker Compose,{" "}
          <code className="text-th-text-main">package.json</code>, <code className="text-th-text-main">composer.json</code>, structure — with{" "}
          <code className="text-th-text-main">.env</code> secrets redacted) and generate usage instructions plus a 1-click recommended setup.
        </div>
      )}

      {analyzing && !analysis && (
        <div className="p-4 rounded-md bg-th-bg-input border border-th-border text-xs text-th-text-muted flex items-center gap-2.5">
          <RefreshCw className="w-4 h-4 text-th-highlight animate-spin shrink-0" />
          <span>Reading project files and asking Gemini to analyze {project.name}...</span>
        </div>
      )}

      {analysis && (
        <div className="space-y-4">
          {/* Summary + Tech Stack */}
          <div className="space-y-2">
            <p className="text-xs text-th-text-main leading-relaxed">
              {analysis.summary}
            </p>
            {analysis.techStack.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {analysis.techStack.map((tech) => (
                  <span
                    key={tech}
                    className="px-2 py-0.5 rounded bg-th-bg-input border border-th-border text-[11px] font-mono text-th-text-muted"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Open vs Close Recommendations */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-2">
              <div className="text-xs font-semibold text-th-highlight flex items-center gap-1.5">
                <PlayCircle className="w-3.5 h-3.5 shrink-0" />
                <span>What to Open / Start</span>
              </div>
              <ul className="space-y-1.5 text-xs text-th-text-main list-disc list-inside">
                {analysis.openRecommendations.map((item, i) => (
                  <li key={i} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-2">
              <div className="text-xs font-semibold text-th-danger flex items-center gap-1.5">
                <StopCircle className="w-3.5 h-3.5 shrink-0" />
                <span>What to Close / Watch Out For</span>
              </div>
              <ul className="space-y-1.5 text-xs text-th-text-main list-disc list-inside">
                {analysis.closeRecommendations.map((item, i) => (
                  <li key={i} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Usage & How to Run */}
          {analysis.usageSteps.length > 0 && (
            <div className="p-3 rounded-md bg-th-bg-input border border-th-border space-y-2">
              <div className="text-xs font-semibold text-th-text-main flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-th-highlight shrink-0" />
                <span>Usage & Development Workflow</span>
              </div>
              <ol className="space-y-1.5 text-xs text-th-text-muted list-decimal list-inside">
                {analysis.usageSteps.map((step, i) => (
                  <li key={i} className="leading-relaxed text-th-text-main">
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* Recommended Config + 1-Click Apply */}
          <div className="p-3.5 rounded-md bg-th-accent/10 border border-th-accent/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1.5 text-xs min-w-0 flex-1">
              <div className="font-semibold text-th-highlight flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 shrink-0" />
                <span>Recommended Orchestrator Setup</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-th-text-main">
                <span>
                  <strong className="text-th-text-muted">Browser:</strong>{" "}
                  {analysis.recommendedConfig.needsBrowser
                    ? analysis.recommendedConfig.browser === "default"
                      ? "Enabled (Global Default)"
                      : analysis.recommendedConfig.browser || "Enabled"
                    : "No Browser (Disabled)"}
                </span>
                {analysis.recommendedConfig.urls &&
                  analysis.recommendedConfig.urls.length > 0 && (
                    <span>
                      <strong className="text-th-text-muted">URLs:</strong>{" "}
                      <span className="font-mono text-th-highlight">
                        {analysis.recommendedConfig.urls.join(", ")}
                      </span>
                    </span>
                  )}
                <span>
                  <strong className="text-th-text-muted">Docker on Activate:</strong>{" "}
                  {analysis.recommendedConfig.startDockerOnSwitch ? "Yes" : "No"}
                </span>
                {analysis.recommendedConfig.commands &&
                  analysis.recommendedConfig.commands.length > 0 && (
                    <span>
                      <strong className="text-th-text-muted">Tasks:</strong>{" "}
                      {analysis.recommendedConfig.commands
                        .map((c) => `${c.command}${c.autoRunOnSwitch ? " (auto)" : ""}`)
                        .join(", ")}
                    </span>
                  )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {appliedBanner && (
                <span className="text-xs text-th-highlight flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Applied!
                </span>
              )}
              <button
                type="button"
                onClick={() => onApplyRecommendations(analysis)}
                disabled={isAnyBusy}
                className={`h-8 px-3.5 rounded-md text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${BTN_GREEN}`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Apply AI Recommendations</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
