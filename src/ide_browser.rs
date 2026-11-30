use crate::config::{load_saved_configs, load_settings};
use crate::models::ChromeProfile;
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

fn home_dir() -> PathBuf {
    dirs::home_dir().unwrap_or_else(|| PathBuf::from("."))
}

pub fn get_chrome_profiles() -> Vec<ChromeProfile> {
    let settings = load_settings();
    let browser = settings.browser.as_str();
    let home = home_dir();

    let chrome_state = home.join(".config/google-chrome/Local State");
    let mut candidates: Vec<PathBuf> = match browser {
        "chrome" => vec![
            chrome_state.clone(),
            home.join(".config/google-chrome-beta/Local State"),
        ],
        "chromium" => vec![
            home.join(".config/chromium/Local State"),
            home.join("snap/chromium/common/chromium/Local State"),
        ],
        "brave" => vec![
            home.join(".config/BraveSoftware/Brave-Browser/Local State"),
            home.join("snap/brave/current/.config/BraveSoftware/Brave-Browser/Local State"),
        ],
        "vivaldi" => vec![home.join(".config/vivaldi/Local State")],
        "edge" => vec![home.join(".config/microsoft-edge/Local State")],
        _ => Vec::new(),
    };

    candidates.extend([
        chrome_state,
        home.join(".config/google-chrome-beta/Local State"),
        home.join(".config/chromium/Local State"),
        home.join("snap/chromium/common/chromium/Local State"),
        home.join(".config/BraveSoftware/Brave-Browser/Local State"),
    ]);

    let mut profiles = Vec::new();
    if let Some(state_file) = candidates.into_iter().find(|p| p.exists()) {
        if let Ok(content) = fs::read_to_string(&state_file) {
            if let Ok(raw) = serde_json::from_str::<Value>(&content) {
                if let Some(cache) = raw
                    .get("profile")
                    .and_then(|p| p.get("info_cache"))
                    .and_then(|c| c.as_object())
                {
                    for (dir, info) in cache {
                        let name = info
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or(dir)
                            .to_string();
                        let user_name = info
                            .get("user_name")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        profiles.push(ChromeProfile {
                            directory: dir.clone(),
                            name,
                            user_name,
                        });
                    }
                }
            }
        }
    }

    profiles.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    if profiles.is_empty() {
        profiles.push(ChromeProfile {
            directory: "Default".to_string(),
            name: "Default".to_string(),
            user_name: String::new(),
        });
    }
    profiles
}

pub fn find_executable(candidates: &[String]) -> String {
    for c in candidates {
        if c.starts_with('/') && Path::new(c).exists() {
            return c.clone();
        }
    }
    candidates.last().cloned().unwrap_or_default()
}

pub fn resolve_jetbrains_bin(bin_name: &str, folder_match: &str) -> String {
    let home = home_dir();
    let mut candidates = vec![
        format!("/snap/bin/{bin_name}"),
        home.join(".local/share/JetBrains/Toolbox/scripts")
            .join(bin_name)
            .to_string_lossy()
            .to_string(),
        format!("/usr/local/bin/{bin_name}"),
        format!("/usr/bin/{bin_name}"),
    ];

    let toolbox_apps = home.join(".local/share/JetBrains/Toolbox/apps");
    if let Ok(entries) = fs::read_dir(&toolbox_apps) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_lowercase();
            if name.contains(&folder_match.to_lowercase()) {
                let sh = entry.path().join("bin").join(format!("{bin_name}.sh"));
                let direct = entry.path().join("bin").join(bin_name);
                if sh.exists() {
                    candidates.insert(0, sh.to_string_lossy().to_string());
                }
                if direct.exists() {
                    candidates.insert(0, direct.to_string_lossy().to_string());
                }
            }
        }
    }

    candidates.push(bin_name.to_string());
    find_executable(&candidates)
}

pub struct ResolvedIde {
    pub bin: String,
    pub extra_args: Vec<String>,
    pub label: String,
}

pub fn resolve_ide_bin(
    override_ide: Option<&str>,
    override_custom_cmd: Option<&str>,
) -> ResolvedIde {
    let settings = load_settings();
    let ide = match override_ide {
        Some(v) if !v.is_empty() && v != "default" => v,
        _ => settings.ide.as_str(),
    };
    let custom_cmd = if override_ide == Some("custom") {
        override_custom_cmd
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(settings.ide_custom_command.trim())
    } else {
        settings.ide_custom_command.trim()
    };
    let home = home_dir();

    match ide {
        "phpstorm" => {
            let bin = if Path::new("/snap/bin/phpstorm").exists() {
                "/snap/bin/phpstorm".to_string()
            } else {
                resolve_jetbrains_bin("phpstorm", "phpstorm")
            };
            ResolvedIde { bin, extra_args: vec![], label: "PhpStorm".into() }
        }
        "webstorm" => ResolvedIde {
            bin: resolve_jetbrains_bin("webstorm", "webstorm"),
            extra_args: vec![],
            label: "WebStorm".into(),
        },
        "idea" => ResolvedIde {
            bin: resolve_jetbrains_bin("idea", "idea"),
            extra_args: vec![],
            label: "IntelliJ IDEA".into(),
        },
        "pycharm" => ResolvedIde {
            bin: resolve_jetbrains_bin("pycharm", "pycharm"),
            extra_args: vec![],
            label: "PyCharm".into(),
        },
        "goland" => ResolvedIde {
            bin: resolve_jetbrains_bin("goland", "goland"),
            extra_args: vec![],
            label: "GoLand".into(),
        },
        "clion" => ResolvedIde {
            bin: resolve_jetbrains_bin("clion", "clion"),
            extra_args: vec![],
            label: "CLion".into(),
        },
        "rubymine" => ResolvedIde {
            bin: resolve_jetbrains_bin("rubymine", "rubymine"),
            extra_args: vec![],
            label: "RubyMine".into(),
        },
        "rider" => ResolvedIde {
            bin: resolve_jetbrains_bin("rider", "rider"),
            extra_args: vec![],
            label: "Rider".into(),
        },
        "rustrover" => ResolvedIde {
            bin: resolve_jetbrains_bin("rustrover", "rustrover"),
            extra_args: vec![],
            label: "RustRover".into(),
        },
        "vscode" => ResolvedIde {
            bin: find_executable(&[
                "/usr/bin/code".into(),
                "/snap/bin/code".into(),
                "/usr/local/bin/code".into(),
                "code".into(),
            ]),
            extra_args: vec![],
            label: "VS Code".into(),
        },
        "cursor" => ResolvedIde {
            bin: find_executable(&[
                "/usr/bin/cursor".into(),
                "/usr/local/bin/cursor".into(),
                home.join(".local/bin/cursor").to_string_lossy().to_string(),
                "cursor".into(),
            ]),
            extra_args: vec![],
            label: "Cursor".into(),
        },
        "windsurf" => ResolvedIde {
            bin: find_executable(&[
                "/usr/bin/windsurf".into(),
                "/usr/local/bin/windsurf".into(),
                home.join(".local/bin/windsurf").to_string_lossy().to_string(),
                "windsurf".into(),
            ]),
            extra_args: vec![],
            label: "Windsurf".into(),
        },
        "zed" => ResolvedIde {
            bin: find_executable(&[
                home.join(".local/bin/zed").to_string_lossy().to_string(),
                "/usr/bin/zed".into(),
                "/usr/bin/zed-editor".into(),
                "zed".into(),
            ]),
            extra_args: vec![],
            label: "Zed".into(),
        },
        "sublime" => ResolvedIde {
            bin: find_executable(&[
                "/usr/bin/subl".into(),
                "/snap/bin/subl".into(),
                "/opt/sublime_text/sublime_text".into(),
                "subl".into(),
            ]),
            extra_args: vec![],
            label: "Sublime Text".into(),
        },
        "antigravity" => ResolvedIde {
            bin: find_executable(&[
                home.join(".local/bin/antigravity").to_string_lossy().to_string(),
                "/usr/local/bin/antigravity".into(),
                "/usr/bin/antigravity".into(),
                "antigravity".into(),
            ]),
            extra_args: vec![],
            label: "Antigravity".into(),
        },
        "custom" => {
            let parts: Vec<String> = custom_cmd.split_whitespace().map(String::from).collect();
            let bin = parts.first().cloned().unwrap_or_else(|| "phpstorm".into());
            let label = Path::new(&bin)
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("Custom IDE")
                .to_string();
            ResolvedIde {
                bin,
                extra_args: parts.into_iter().skip(1).collect(),
                label,
            }
        }
        _ => ResolvedIde {
            bin: resolve_jetbrains_bin("phpstorm", "phpstorm"),
            extra_args: vec![],
            label: "PhpStorm".into(),
        },
    }
}

pub struct ResolvedBrowser {
    pub bin: String,
    pub extra_args: Vec<String>,
    pub supports_profiles: bool,
    pub label: String,
    pub disabled: bool,
}

pub fn resolve_browser_config(project_name: Option<&str>) -> ResolvedBrowser {
    let settings = load_settings();
    let saved = load_saved_configs();
    let proj_cfg = project_name.and_then(|n| saved.get(n));

    if proj_cfg.and_then(|c| c.browser.as_deref()) == Some("none") {
        return ResolvedBrowser {
            bin: String::new(),
            extra_args: vec![],
            supports_profiles: false,
            label: "No Browser".into(),
            disabled: true,
        };
    }

    let browser = match proj_cfg.and_then(|c| c.browser.as_deref()) {
        Some(v) if !v.is_empty() && v != "default" => v,
        _ => settings.browser.as_str(),
    };

    let custom_cmd = if proj_cfg.and_then(|c| c.browser.as_deref()) == Some("custom") {
        proj_cfg
            .and_then(|c| c.browser_custom_command.as_deref())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(settings.browser_custom_command.trim())
    } else {
        settings.browser_custom_command.trim()
    };

    let home = home_dir();

    match browser {
        "none" => ResolvedBrowser {
            bin: String::new(),
            extra_args: vec![],
            supports_profiles: false,
            label: "No Browser".into(),
            disabled: true,
        },
        "chrome" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/google-chrome".into(),
                "/usr/bin/google-chrome-stable".into(),
                "google-chrome".into(),
            ]),
            extra_args: vec![],
            supports_profiles: true,
            label: "Google Chrome".into(),
            disabled: false,
        },
        "brave" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/brave-browser".into(),
                "/usr/bin/brave-browser-stable".into(),
                "/snap/bin/brave".into(),
                "brave-browser".into(),
            ]),
            extra_args: vec![],
            supports_profiles: true,
            label: "Brave".into(),
            disabled: false,
        },
        "chromium" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/chromium-browser".into(),
                "/usr/bin/chromium".into(),
                "/snap/bin/chromium".into(),
                "chromium".into(),
            ]),
            extra_args: vec![],
            supports_profiles: true,
            label: "Chromium".into(),
            disabled: false,
        },
        "vivaldi" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/vivaldi".into(),
                "/usr/bin/vivaldi-stable".into(),
                "vivaldi".into(),
            ]),
            extra_args: vec![],
            supports_profiles: true,
            label: "Vivaldi".into(),
            disabled: false,
        },
        "edge" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/microsoft-edge".into(),
                "/usr/bin/microsoft-edge-stable".into(),
                "microsoft-edge".into(),
            ]),
            extra_args: vec![],
            supports_profiles: true,
            label: "Microsoft Edge".into(),
            disabled: false,
        },
        "firefox" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/firefox".into(),
                "/snap/bin/firefox".into(),
                "firefox".into(),
            ]),
            extra_args: vec![],
            supports_profiles: false,
            label: "Firefox".into(),
            disabled: false,
        },
        "opera" => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/opera".into(),
                "/snap/bin/opera".into(),
                "opera".into(),
            ]),
            extra_args: vec![],
            supports_profiles: false,
            label: "Opera".into(),
            disabled: false,
        },
        "zen" => ResolvedBrowser {
            bin: find_executable(&[
                home.join(".local/bin/zen").to_string_lossy().to_string(),
                "/usr/bin/zen".into(),
                "zen".into(),
            ]),
            extra_args: vec![],
            supports_profiles: false,
            label: "Zen Browser".into(),
            disabled: false,
        },
        "default" => ResolvedBrowser {
            bin: "/usr/bin/xdg-open".into(),
            extra_args: vec![],
            supports_profiles: false,
            label: "System Default Browser".into(),
            disabled: false,
        },
        "custom" => {
            let parts: Vec<String> = custom_cmd.split_whitespace().map(String::from).collect();
            let bin = parts.first().cloned().unwrap_or_else(|| "xdg-open".into());
            let label = Path::new(&bin)
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("Custom Browser")
                .to_string();
            ResolvedBrowser {
                bin,
                extra_args: parts.into_iter().skip(1).collect(),
                supports_profiles: false,
                label,
                disabled: false,
            }
        }
        _ => ResolvedBrowser {
            bin: find_executable(&[
                "/usr/bin/google-chrome".into(),
                "google-chrome".into(),
            ]),
            extra_args: vec![],
            supports_profiles: true,
            label: "Google Chrome".into(),
            disabled: false,
        },
    }
}
