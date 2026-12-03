use crate::models::{AppSettings, DefaultStartupSettings, ProjectConfig};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

pub fn config_dir() -> PathBuf {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join(".config")
        .join("orchestrator")
}

pub fn settings_path() -> PathBuf {
    config_dir().join("settings.json")
}

pub fn projects_config_path() -> PathBuf {
    config_dir().join("projects.json")
}

pub fn default_projects_root() -> String {
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Projects")
        .to_string_lossy()
        .to_string()
}

pub fn expand_tilde(raw: &str) -> PathBuf {
    let trimmed = raw.trim();
    if let Some(rest) = trimmed.strip_prefix("~/") {
        return dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join(rest);
    }
    if trimmed == "~" {
        return dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
    }
    PathBuf::from(trimmed)
}

fn ensure_config_dir() {
    let dir = config_dir();
    if !dir.exists() {
        let _ = fs::create_dir_all(&dir);
    }
}

pub fn load_settings() -> AppSettings {
    ensure_config_dir();
    let path = settings_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<AppSettings>(&content) {
            if parsed.projects_root.trim().is_empty() {
                parsed.projects_root = default_projects_root();
            } else {
                parsed.projects_root = expand_tilde(&parsed.projects_root)
                    .to_string_lossy()
                    .to_string();
            }
            if parsed.ide.trim().is_empty() {
                parsed.ide = "phpstorm".to_string();
            }
            if parsed.browser.trim().is_empty() {
                parsed.browser = "chrome".to_string();
            }
            if parsed.terminal.trim().is_empty() {
                parsed.terminal = "auto".to_string();
            }
            return parsed;
        }
    }

    AppSettings {
        projects_root: default_projects_root(),
        ide: "phpstorm".to_string(),
        ide_custom_command: String::new(),
        browser: "chrome".to_string(),
        browser_custom_command: String::new(),
        terminal: "auto".to_string(),
        terminal_custom_command: String::new(),
        nordlayer_gateway: String::new(),
        default_startup: DefaultStartupSettings::default(),
        extra: HashMap::new(),
    }
}

pub fn save_settings(settings: &AppSettings) -> Result<AppSettings, String> {
    ensure_config_dir();
    let resolved = expand_tilde(&settings.projects_root);
    if !resolved.exists() || !resolved.is_dir() {
        return Err(format!("Directory does not exist: {}", resolved.display()));
    }

    let mut next = settings.clone();
    next.projects_root = resolved
        .canonicalize()
        .unwrap_or(resolved)
        .to_string_lossy()
        .to_string();

    let json = serde_json::to_string_pretty(&next).map_err(|e| e.to_string())?;
    fs::write(settings_path(), json).map_err(|e| e.to_string())?;
    Ok(next)
}

pub fn get_projects_root() -> String {
    load_settings().projects_root
}

pub fn load_saved_configs() -> HashMap<String, ProjectConfig> {
    ensure_config_dir();
    let path = projects_config_path();
    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<HashMap<String, ProjectConfig>>(&content) {
            return parsed;
        }
    }
    HashMap::new()
}

pub fn save_project_config(project_name: &str, config: &ProjectConfig) -> Result<(), String> {
    ensure_config_dir();
    let mut all = load_saved_configs();
    all.insert(project_name.to_string(), config.clone());
    let json = serde_json::to_string_pretty(&all).map_err(|e| e.to_string())?;
    fs::write(projects_config_path(), json).map_err(|e| e.to_string())?;
    Ok(())
}
