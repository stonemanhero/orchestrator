use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultStartupSettings {
    #[serde(default = "default_true")]
    pub stop_others_on_switch: bool,
    #[serde(default = "default_true")]
    pub start_docker_on_switch: bool,
    #[serde(default = "default_true")]
    pub open_ide_on_switch: bool,
    #[serde(default = "default_true")]
    pub open_browser_on_switch: bool,
}

fn default_true() -> bool {
    true
}

impl Default for DefaultStartupSettings {
    fn default() -> Self {
        Self {
            stop_others_on_switch: true,
            start_docker_on_switch: true,
            open_ide_on_switch: true,
            open_browser_on_switch: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub projects_root: String,
    #[serde(default = "default_ide")]
    pub ide: String,
    #[serde(default)]
    pub ide_custom_command: String,
    #[serde(default = "default_browser")]
    pub browser: String,
    #[serde(default)]
    pub browser_custom_command: String,
    #[serde(default = "default_terminal")]
    pub terminal: String,
    #[serde(default)]
    pub terminal_custom_command: String,
    #[serde(default)]
    pub nordlayer_gateway: String,
    #[serde(default)]
    pub default_startup: DefaultStartupSettings,
    /// Preserves extra keys (like legacy theme fields) so switching branches never loses config.
    #[serde(flatten)]
    pub extra: HashMap<String, Value>,
}

fn default_ide() -> String {
    "phpstorm".to_string()
}

fn default_browser() -> String {
    "chrome".to_string()
}

fn default_terminal() -> String {
    "auto".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SshSessionConfig {
    pub id: String,
    #[serde(default)]
    pub label: Option<String>,
    pub command: String,
    #[serde(default)]
    pub password: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProjectConfig {
    #[serde(default)]
    pub favorite: Option<bool>,
    #[serde(default)]
    pub notes: Option<String>,
    #[serde(default)]
    pub ide: Option<String>,
    #[serde(default)]
    pub ide_custom_command: Option<String>,
    #[serde(default)]
    pub browser: Option<String>,
    #[serde(default)]
    pub browser_custom_command: Option<String>,
    #[serde(default)]
    pub server_command: Option<String>,
    #[serde(default)]
    pub stop_others_on_switch: Option<bool>,
    #[serde(default)]
    pub start_docker_on_switch: Option<bool>,
    #[serde(default)]
    pub open_php_storm_on_switch: Option<bool>,
    #[serde(default)]
    pub open_chrome_on_switch: Option<bool>,
    #[serde(default)]
    pub chrome_profile: Option<String>,
    #[serde(default)]
    pub urls: Option<Vec<String>>,
    #[serde(default)]
    pub ssh_sessions: Option<Vec<SshSessionConfig>>,
    #[serde(default)]
    pub last_opened_at: Option<u64>,
    #[serde(flatten)]
    pub extra: HashMap<String, Value>,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct RunningContainer {
    pub id: String,
    pub name: String,
    pub image: String,
    pub status: String,
    pub ports: String,
    pub compose_project: String,
    pub compose_service: String,
    pub working_dir: String,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct RunningServer {
    pub pid: u32,
    pub name: String,
    pub port: Option<u16>,
    pub command: String,
    pub managed: bool,
    pub process_id: Option<String>,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct ProjectInfo {
    pub name: String,
    pub path: String,
    pub git_remote: Option<String>,
    pub has_docker_compose: bool,
    pub compose_file: Option<String>,
    pub compose_services: Vec<String>,
    pub detected_urls: Vec<String>,
    pub detected_server_command: String,
    pub is_self_app: bool,
    pub running_containers: Vec<RunningContainer>,
    pub running_servers: Vec<RunningServer>,
    pub is_running: bool,
    pub config: ProjectConfig,
}

#[derive(Debug, Clone)]
pub struct ChromeProfile {
    pub directory: String,
    pub name: String,
    pub user_name: String,
}

#[derive(Debug, Clone)]
#[allow(dead_code)]
pub struct LogEntry {
    pub id: u64,
    pub timestamp: String,
    pub project: String,
    pub stream: LogStream,
    pub line: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogStream {
    Stdout,
    Stderr,
    System,
}

#[derive(Debug, Clone)]
pub struct ActiveProcessInfo {
    pub id: String,
    pub project: String,
    pub label: String,
    pub command: String,
    pub pid: Option<u32>,
    pub running: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FilterMode {
    Favorites,
    All,
    Running,
    Docker,
}

#[derive(Debug, Clone, Copy)]
pub struct IdeOptionInfo {
    pub value: &'static str,
    pub label: &'static str,
    pub short_label: &'static str,
}

pub const IDE_OPTIONS: &[IdeOptionInfo] = &[
    IdeOptionInfo { value: "phpstorm", label: "PhpStorm", short_label: "PhpStorm" },
    IdeOptionInfo { value: "webstorm", label: "WebStorm", short_label: "WebStorm" },
    IdeOptionInfo { value: "idea", label: "IntelliJ IDEA", short_label: "IntelliJ" },
    IdeOptionInfo { value: "pycharm", label: "PyCharm", short_label: "PyCharm" },
    IdeOptionInfo { value: "goland", label: "GoLand", short_label: "GoLand" },
    IdeOptionInfo { value: "clion", label: "CLion", short_label: "CLion" },
    IdeOptionInfo { value: "rubymine", label: "RubyMine", short_label: "RubyMine" },
    IdeOptionInfo { value: "rider", label: "Rider", short_label: "Rider" },
    IdeOptionInfo { value: "rustrover", label: "RustRover", short_label: "RustRover" },
    IdeOptionInfo { value: "vscode", label: "VS Code", short_label: "VS Code" },
    IdeOptionInfo { value: "cursor", label: "Cursor", short_label: "Cursor" },
    IdeOptionInfo { value: "windsurf", label: "Windsurf", short_label: "Windsurf" },
    IdeOptionInfo { value: "zed", label: "Zed", short_label: "Zed" },
    IdeOptionInfo { value: "sublime", label: "Sublime Text", short_label: "Sublime" },
    IdeOptionInfo { value: "antigravity", label: "Antigravity", short_label: "Antigravity" },
    IdeOptionInfo { value: "custom", label: "Custom Command...", short_label: "Custom IDE" },
];

#[derive(Debug, Clone, Copy)]
#[allow(dead_code)]
pub struct BrowserOptionInfo {
    pub value: &'static str,
    pub label: &'static str,
    pub short_label: &'static str,
    pub supports_profiles: bool,
}

pub const BROWSER_OPTIONS: &[BrowserOptionInfo] = &[
    BrowserOptionInfo { value: "chrome", label: "Google Chrome", short_label: "Chrome", supports_profiles: true },
    BrowserOptionInfo { value: "brave", label: "Brave Browser", short_label: "Brave", supports_profiles: true },
    BrowserOptionInfo { value: "chromium", label: "Chromium", short_label: "Chromium", supports_profiles: true },
    BrowserOptionInfo { value: "firefox", label: "Firefox", short_label: "Firefox", supports_profiles: false },
    BrowserOptionInfo { value: "edge", label: "Microsoft Edge", short_label: "Edge", supports_profiles: true },
    BrowserOptionInfo { value: "vivaldi", label: "Vivaldi", short_label: "Vivaldi", supports_profiles: true },
    BrowserOptionInfo { value: "opera", label: "Opera", short_label: "Opera", supports_profiles: false },
    BrowserOptionInfo { value: "zen", label: "Zen Browser", short_label: "Zen", supports_profiles: false },
    BrowserOptionInfo { value: "default", label: "System Default Browser", short_label: "Browser", supports_profiles: false },
    BrowserOptionInfo { value: "custom", label: "Custom Browser Command...", short_label: "Browser", supports_profiles: false },
];

#[derive(Debug, Clone, Copy)]
pub struct TerminalOptionInfo {
    pub value: &'static str,
    pub label: &'static str,
}

pub const TERMINAL_OPTIONS: &[TerminalOptionInfo] = &[
    TerminalOptionInfo { value: "auto", label: "Auto-detect (Ubuntu Default)" },
    TerminalOptionInfo { value: "ptyxis", label: "Ptyxis (Ubuntu 25+)" },
    TerminalOptionInfo { value: "gnome-terminal", label: "GNOME Terminal" },
    TerminalOptionInfo { value: "konsole", label: "Konsole (KDE)" },
    TerminalOptionInfo { value: "kitty", label: "Kitty" },
    TerminalOptionInfo { value: "alacritty", label: "Alacritty" },
    TerminalOptionInfo { value: "wezterm", label: "WezTerm" },
    TerminalOptionInfo { value: "tilix", label: "Tilix" },
    TerminalOptionInfo { value: "xfce4-terminal", label: "XFCE Terminal" },
    TerminalOptionInfo { value: "xterm", label: "XTerm" },
    TerminalOptionInfo { value: "custom", label: "Custom Command..." },
];

pub fn find_ide_option(value: &str) -> IdeOptionInfo {
    IDE_OPTIONS
        .iter()
        .copied()
        .find(|o| o.value == value)
        .unwrap_or(IDE_OPTIONS[0])
}

pub fn find_browser_option(value: &str) -> BrowserOptionInfo {
    if value == "none" {
        return BrowserOptionInfo {
            value: "none",
            label: "No Browser (Desktop / CLI Project)",
            short_label: "None",
            supports_profiles: false,
        };
    }
    BROWSER_OPTIONS
        .iter()
        .copied()
        .find(|o| o.value == value)
        .unwrap_or(BROWSER_OPTIONS[0])
}
